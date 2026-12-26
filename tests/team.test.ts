import { test, expect, beforeEach, afterEach, describe } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { handleApi } from '../worker/api'
import type { Database, Prepared } from '../worker/database'
import { baseCharts } from '../src/fixtures/charts'
import type { State } from '../src/domain/types'

let sqlite: DatabaseSync
let db: Database
const me = 'opaque-owner',
  coder = 'opaque-coder',
  auditor = 'opaque-auditor',
  other = 'unrelated-owner'
const token = crypto.randomUUID(),
  token2 = crypto.randomUUID()
const chart = baseCharts[0].id
const origin = 'https://demo.example'
beforeEach(() => {
  sqlite = new DatabaseSync(':memory:')
  sqlite.exec(readFileSync('drizzle/0000_workspace.sql', 'utf8'))
  db = {
    prepare(sql) {
      // D1 uses SQLite parameter numbering. The adapter normalizes the single
      // parameter re-used by the membership query for Node's named parameters.
      const stmt = sqlite.prepare(sql.replaceAll('?1', ':member'))
      let args: any[] = []
      const obj: Prepared = {
        bind(...values) {
          args = sql.includes('?1') ? [{ member: values[0] }] : values
          return obj
        },
        async first<T>() {
          return (stmt.get(...args) as T) || null
        },
        async all<T>() {
          return { results: stmt.all(...args) as T[] }
        },
        async run() {
          return { meta: { changes: Number(stmt.run(...args).changes) } }
        },
      }
      return obj
    },
  }
})
afterEach(() => sqlite.close())
async function call(
  uid: string,
  path: string,
  data?: unknown,
  status = 200,
  override: Record<string, string> = {},
) {
  const r = await handleApi(
    new Request(origin + '/api/' + path, {
      headers: {
        origin,
        'Content-Type': 'application/json',
        ...(uid ? { 'oai-authenticated-user-id': uid } : {}),
        ...override,
      },
      method: data ? 'POST' : 'GET',
      body: data ? JSON.stringify(data) : undefined,
    }),
    db,
  )
  const body = await r.json()
  expect(r.status, JSON.stringify(body).slice(0, 160)).toEqual(status)
  expect(r.headers.get('cache-control')).toContain('no-store')
  return body
}
const create = async () =>
  (await call(me, 'create', { label: 'Team north', name: 'Owner Name' }, 201)).id as string
async function enroll(id: string, uid: string, role = 'CDI Coder') {
  const { code } = await call(me, 'invite', { workspace: id, role })
  await call(uid, 'join', { code, name: uid })
  return code
}
const get = async (uid: string, id: string, t = token) =>
  (await call(uid, 'workspace?id=' + id, undefined, 200, { 'X-Aster-Lease': t })).state as State
const send = async (uid: string, id: string, action: unknown, status = 200, t = token) =>
  call(uid, 'command', { workspace: id, token: t, action }, status)
describe('Workspace boundary', () => {
  test('anonymous callers cannot access patient state or create teams', async () => {
    expect((await call('', 'session')).loggedIn).toBe(false)
    await call('', 'workspace?id=' + crypto.randomUUID(), undefined, 401)
    await call('', 'create', { name: 'forged' }, 401)
    await call(me, 'create', { name: 'forged' }, 403, { origin: 'https://unrelated.example' })
    await call(me, 'create', { name: 'forged' }, 415, { 'content-type': 'text/plain' })
  })
  test('signed-in users only see their own workspaces, one per owner', async () => {
    const id = await create()
    await call(me, 'create', { label: 'Team 2', name: 'User 2' }, 409)
    const session = await call(me, 'session')
    expect(session.teams).toHaveLength(1)
    expect(session.teams[0].id).toBe(id)
    expect(session.teams[0].isOwner).toBe(true)
    expect((await call(other, 'session')).teams).toEqual([])
    await call(other, 'workspace?id=' + id, undefined, 403)
    await send(other, id, { type: 'reset' }, 403)
    await call(other, 'create', { label: 'Other', name: 'Someone else' }, 201)
    expect((await call(me, 'session')).teams).toHaveLength(1)
  })
  test('one-time codes, revocation, role assignment and disabled accounts', async () => {
    const id = await create(),
      code = await enroll(id, coder)
    await call(other, 'join', { code, name: 'Someone else' }, 403)
    await call(coder, 'invite', { workspace: id, role: 'Administrator' }, 403)
    const next = await call(me, 'invite', { workspace: id, role: 'Administrator' })
    await call(me, 'revoke', { workspace: id })
    await call(other, 'join', { code: next.code, name: 'Someone else' }, 403)
    const s = await get(coder, id)
    expect(JSON.stringify(s)).not.toContain(code)
    expect(JSON.stringify(s)).not.toContain(me)
    const u = s.users.find((u) => u.name === coder)!
    expect(u.role).toBe('CDI Coder')
    await send(coder, id, { type: 'reset', actor: 'ava' }, 409)
    await send(me, id, { type: 'assign', charts: [chart], owner: u.id })
    await send(coder, id, { type: 'acquire', chart })
    await send(me, id, { type: 'member', user: u.id, role: 'CDI Coder', disabled: true })
    expect((await get(me, id)).reviews[chart].lock).toBeUndefined()
    await call(coder, 'workspace?id=' + id, undefined, 403)
    expect((await call(coder, 'session')).teams).toHaveLength(0)
  })
  test('concurrent reviewers cannot both acquire the same chart, including another tab', async () => {
    const id = await create()
    await enroll(id, coder, 'Manager')
    const competing = await Promise.all(
      [me, coder].map((user, i) =>
        handleApi(
          new Request(origin + '/api/command', {
            method: 'POST',
            headers: { origin, 'content-type': 'application/json', 'oai-authenticated-user-id': user },
            body: JSON.stringify({
              workspace: id,
              token: i ? token2 : token,
              action: { type: 'acquire', chart },
            }),
          }),
          db,
        ),
      ),
    )
    expect(competing.map((r) => r.status).sort()).toEqual([200, 409])
    const first = competing[0].status === 200,
      owner = first ? me : coder,
      other = first ? coder : me,
      winner = first ? token : token2,
      loser = first ? token2 : token
    expect((await get(owner, id, winner)).reviews[chart].lock?.token).toBe(winner)
    expect((await get(other, id, loser)).reviews[chart].lock?.token).toBe('')
    expect((await get(owner, id, loser)).reviews[chart].lock?.token).toBe('')
    await send(other, id, { type: 'pend', chart, reason: 'No' }, 409, loser)
    await send(owner, id, { type: 'pend', chart, reason: 'Held for review' }, 200, winner)
    expect((await get(other, id, loser)).reviews[chart].status).toBe('Pended')
  })
  test('simultaneous edits to independent records are retained', async () => {
    const id = await create()
    await enroll(id, auditor, 'Auditor')
    await Promise.all([
      send(me, id, { type: 'bookmark', chart }),
      send(auditor, id, { type: 'bookmark', chart }),
    ])
    expect((await get(me, id)).reviews[chart].bookmarks).toHaveLength(1)
    expect((await get(auditor, id)).reviews[chart].bookmarks).toHaveLength(1)
    expect((await get(me, id)).reviews[chart].bookmarks).not.toEqual(
      (await get(auditor, id)).reviews[chart].bookmarks,
    )
  })
})

describe('Team role permissions and chart handoff', () => {
  test('every role is checked by the service and an active editor loses the lease after a role change', async () => {
    const id = await create(),
      manager = 'test-manager',
      backup = 'test-backup',
      admin = 'test-admin'
    await enroll(id, manager, 'Manager')
    await enroll(id, admin, 'Administrator')
    await enroll(id, auditor, 'Auditor')
    await enroll(id, coder)
    await enroll(id, backup)
    const members = (await get(me, id)).users
    const actor = (name: string) => members.find((u) => u.name === name)!
    for (const who of [manager, auditor, coder]) {
      await call(who, 'invite', { workspace: id, role: 'Manager' }, 403)
      await send(who, id, { type: 'settings', ai: false, sampleRate: 65 }, 409)
      await send(who, id, { type: 'reset' }, 409)
      await send(who, id, { type: 'member', user: actor(backup).id, role: 'Manager', disabled: false }, 409)
    }
    for (const who of [coder, auditor]) {
      await send(who, id, { type: 'assign', owner: actor(coder).id, charts: [chart] }, 409)
      await send(
        who,
        id,
        { type: 'batch', kind: 'Additions', payer: 'Humana Gold Plus', year: 2026, keys: ['example'] },
        409,
      )
      await send(who, id, { type: 'override', chart, reason: 'No lock override permission' }, 409)
    }
    await send(admin, id, { type: 'settings', ai: false, sampleRate: 65 })
    expect((await get(coder, id)).settings).toMatchObject({ ai: false, sampleRate: 65 })
    await send(manager, id, { type: 'assign', owner: actor(coder).id, charts: [chart] })
    await send(coder, id, { type: 'acquire', chart })
    await send(backup, id, { type: 'acquire', chart }, 409, token2)
    await send(auditor, id, { type: 'acquire', chart }, 409, token2)
    await send(manager, id, { type: 'assign', owner: actor(backup).id, charts: [chart] }, 409)
    await send(manager, id, { type: 'override', chart, reason: 'Night team is taking over.' })
    await send(coder, id, { type: 'decide', chart, finding: 'f0', action: 'Validate', aiShown: true }, 409)
    await send(manager, id, { type: 'assign', owner: actor(backup).id, charts: [chart] })
    await send(backup, id, { type: 'acquire', chart }, 200, token2)
    await send(
      backup,
      id,
      { type: 'decide', chart, finding: 'f0', action: 'Validate', aiShown: true },
      200,
      token2,
    )
    expect((await get(me, id)).reviews[chart].decisions.f0.aiShown).toBe(false)
    await send(admin, id, { type: 'member', user: actor(backup).id, role: 'Auditor', disabled: false })
    const review = (await get(backup, id)).reviews[chart]
    expect(review.lock).toBeUndefined()
    expect(review.decisions.f0.by).toBe(actor(backup).id)
    await send(backup, id, { type: 'acquire', chart }, 409, token2)
    await send(backup, id, { type: 'renew', chart }, 409, token2)
    await send(manager, id, { type: 'assign', owner: actor(coder).id, charts: [chart] })
    await send(coder, id, { type: 'acquire', chart })
    await send(coder, id, { type: 'escalate', chart, reason: 'Check the service date.', to: 'Auditor' })
    await send(auditor, id, { type: 'acquire', chart })
    const audit = (await get(auditor, id)).audits.find((a) => a.chart === chart && !a.result)!
    expect(audit.assigned).toBe(actor(auditor).id)
    await send(auditor, id, {
      type: 'audit',
      chart,
      audit: audit.id,
      result: 'Resolved',
      feedback: 'Date matches.',
      findings: [],
    })
    await send(coder, id, { type: 'acquire', chart })
    expect((await get(coder, id)).reviews[chart].decisions.f0.by).toBe(actor(backup).id)
  })
})
