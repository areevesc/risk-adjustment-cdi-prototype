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
