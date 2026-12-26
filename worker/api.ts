import { z } from '../src/domain/schema'
import { roles, shortId, type Staff } from '../src/domain/types'
import { initial } from '../src/domain/seed'
import { command } from '../src/domain/validation'
import { apply, maxBytes } from '../src/domain/workflow'
import {
  addTeam,
  getTeam,
  saveTeam,
  requireMember,
  publicState,
  listTeams,
  Failure,
  type Database,
  type Team,
} from './database'

type Account = { principal: string; name: string }
const label = z
  .string()
  .trim()
  .min(2)
  .max(60)
  .regex(/^[^<>\x00-\x1f\x7f]+$/u)
const uid = z.uuid()
const create = z.object({ label, name: label })
const invitation = z.object({ workspace: uid, role: z.enum(roles) })
const revoke = z.object({ workspace: uid })
const join = z.object({ code: z.string().trim().length(73), name: label })
const change = z.object({ workspace: uid, token: uid, action: command })
const maximumBody = 1_150_000
function identity(r: Request): Account | undefined {
  const principal = r.headers.get('oai-authenticated-user-id')
  if (!principal) return
  let name = r.headers.get('oai-authenticated-user-full-name') || ''
  if (r.headers.get('oai-authenticated-user-full-name-encoding') === 'percent-encoded-utf-8') {
    try {
      name = decodeURIComponent(name)
    } catch {
      name = ''
    }
  }
  return { principal, name: name.trim().slice(0, 60) }
}
function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  })
}
async function read(r: Request) {
  if (r.headers.get('origin') !== new URL(r.url).origin || r.headers.get('sec-fetch-site') === 'cross-site')
    throw new Failure('Use this site to submit changes.', 403)
  if (r.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    throw new Failure('Expected JSON.', 415)
  if (Number(r.headers.get('content-length')) > maximumBody) throw new Failure('The file is too large.', 413)
  const reader = r.body?.getReader()
  if (!reader) throw new Failure('Request is empty.')
  let size = 0,
    raw = ''
  const decoder = new TextDecoder()
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.length
    if (size > maximumBody) {
      await reader.cancel()
      throw new Failure('The file is too large.', 413)
    }
    raw += decoder.decode(value, { stream: true })
  }
  try {
    return JSON.parse(raw + decoder.decode()) as unknown
  } catch {
    throw new Failure('Use a valid JSON request.')
  }
}
async function digest(value: string) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(raw), (b) => b.toString(16).padStart(2, '0')).join('')
}
function record(t: Team, u: Staff, title: string, detail: string) {
  t.state.events.unshift({ at: new Date().toISOString(), by: u.id, title, detail })
  t.state.revision++
}
async function update<T>(db: Database, id: string, edit: (t: Team) => T) {
  for (let i = 0; i < 5; i++) {
    const team = await getTeam(db, id)
    team.invites = team.invites.filter((inv) => inv.expires > Date.now())
    const result = edit(team)
    if (new TextEncoder().encode(JSON.stringify(team.state)).length > maxBytes + 12000)
      throw new Failure('Workspace size limit reached. Reset the demo before continuing.')
    if (await saveTeam(db, team)) return json(result)
  }
  throw new Failure('Your team is making changes. Please try again.', 409)
}
async function route(r: Request, db: Database) {
  const url = new URL(r.url),
    path = url.pathname.slice(5),
    account = identity(r)
  if (r.method === 'GET' && path === 'session') {
    if (!account) return json({ loggedIn: false, teams: [] })
    return json({ loggedIn: true, name: account.name, teams: await listTeams(db, account.principal) })
  }
  if (!account) throw new Failure('Sign in with ChatGPT to access a team workspace.', 401)
  const { principal } = account
  if (r.method === 'GET' && path === 'workspace') {
    const t = await getTeam(db, uid.parse(url.searchParams.get('id')))
    const actor = requireMember(t, principal)
    return json({ state: publicState(t.state, actor, r.headers.get('x-aster-lease') || '') })
  }
  if (r.method !== 'POST') throw new Failure('Unsupported request method.', 405)
  const input = await read(r)
  switch (path) {
    case 'create': {
      const fields = create.parse(input),
        id = shortId()
      const owner: Staff = { id: shortId(), name: fields.name, role: 'Administrator' }
      const state = initial()
      if (state.users.some((u) => u.name.toLowerCase() === owner.name.toLowerCase()))
        throw new Failure('Choose a name different from the training profiles.')
      state.users.push(owner)
      state.events.unshift({
        by: owner.id,
        at: new Date().toISOString(),
        title: 'Team workspace created',
        detail: fields.label,
      })
      const t: Team = {
        id,
        owner: principal,
        label: fields.label,
        revision: 0,
        state,
        members: [{ principal, id: owner.id }],
        invites: [],
      }
      await addTeam(db, t)
      return json({ id }, 201)
    }
    case 'invite': {
      const { workspace, role } = invitation.parse(input)
      const code = workspace + '.' + shortId(),
        hash = await digest(code)
      return update(db, workspace, (t) => {
        const actor = requireMember(t, principal)
        if (actor.role !== 'Administrator') throw new Failure('Administrator access required.', 403)
        if (t.invites.length >= 20) throw new Failure('Revoke outstanding invites before creating more.')
        const expires = Date.now() + 86400000
        t.invites.push({ hash, role, expires })
        record(t, actor, 'Invitation created', role + ' · One-time code, valid for 24 hours')
        return { code, expires }
      })
    }
    case 'revoke': {
      const { workspace } = revoke.parse(input)
      return update(db, workspace, (t) => {
        const actor = requireMember(t, principal)
        if (actor.role !== 'Administrator') throw new Failure('Administrator access required.', 403)
        const count = t.invites.length
        t.invites = []
        record(t, actor, 'Outstanding invitations revoked', count + ' withdrawn')
        return { count }
      })
    }
    case 'join': {
      const { name, code } = join.parse(input)
      const [id, nonce] = code.split('.')
      uid.parse(id)
      uid.parse(nonce)
      const hash = await digest(code)
      return update(db, id, (t) => {
        const invite = t.invites.find((i) => i.hash === hash)
        if (!invite) throw new Failure('This code has expired, was revoked or has already been used.', 403)
        if (t.members.some((m) => m.principal === principal))
          throw new Failure(
            'This account has already joined. Contact the administrator if access is disabled.',
            409,
          )
        if (t.members.length >= 40) throw new Failure('The 40-member demo limit has been reached.')
        const actor: Staff = { id: shortId(), name, role: invite.role }
        if (t.state.users.some((u) => u.name.toLowerCase() === name.toLowerCase()))
          throw new Failure('Choose a different display name for this team.')
        t.members.push({ id: actor.id, principal })
        t.state.users.push(actor)
        t.invites = t.invites.filter((i) => i !== invite)
        record(t, actor, 'Team member joined', name + ' · ' + actor.role)
        return { id }
      })
    }
    case 'command': {
      const { workspace, token, action } = change.parse(input)
      return update(db, workspace, (t) => {
        const actor = requireMember(t, principal)
        if (action.type === 'member' && action.user === t.members[0].id)
          throw new Failure('The owner account is protected.', 403)
        if (
          (action.type === 'assign' && t.state.users.find((u) => u.id === action.owner)?.demo) ||
          (action.type === 'sample' && t.state.users.find((u) => u.id === action.auditor)?.demo)
        )
          throw new Failure('Choose a signed-in member.')
        try {
          t.state = apply(t.state, action, { actor, token, now: Date.now(), random: Math.random })
        } catch (e) {
          throw new Failure(e instanceof Error ? e.message : 'Could not save changes.', 409)
        }
        if (action.type === 'reset') t.invites = []
        return { state: publicState(t.state, actor, token) }
      })
    }
    default:
      throw new Failure('Unknown operation.', 404)
  }
}
export async function handleApi(request: Request, db: Database): Promise<Response> {
  try {
    return await route(request, db)
  } catch (e) {
    if (e instanceof Failure) return json({ error: e.message }, e.status)
    if (e instanceof z.ZodError)
      return json(
        { error: 'Invalid ' + (e.issues[0].path.join('.') || 'request') + '. Check the fields and try again.' },
        400,
      )
    // Database errors must not expose query text, user identifiers or uploaded content.
    return json({ error: 'Team storage is unavailable. Please try again.' }, 503)
  }
}
