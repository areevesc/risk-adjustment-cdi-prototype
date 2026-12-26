import assert from 'node:assert/strict'
import { DB, sql, origin, worker } from './worker-harness.mjs'
const get = (path, headers = {}) => worker.fetch(new Request(origin + path, { headers }), { DB })
const home = await get('/')
assert.equal(home.status, 200)
assert.ok(home.headers.get('Content-Security-Policy').includes("connect-src 'self'"))
const html = await home.text()
assert.ok(html.includes('Aster CDI'))
const paths = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1])
assert.ok(paths.length >= 3)
for (const p of paths) {
  const result = await get(p)
  assert.equal(result.status, 200)
  assert.ok((await result.arrayBuffer()).byteLength > 0)
}
assert.equal((await get('/.openai/hosting.json')).status, 404)
assert.equal((await get('/api/session')).status, 200)
assert.equal((await get('/api/workspace?id=' + crypto.randomUUID())).status, 401)
const auth = {
  'oai-authenticated-user-id': 'owner01',
  'oai-authenticated-user-full-name': 'Test%20Name',
  'oai-authenticated-user-full-name-encoding': 'percent-encoded-utf-8',
}
const created = await worker.fetch(
  new Request(origin + '/api/create', {
    method: 'POST',
    headers: { ...auth, origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: 'Test team', name: 'Workspace User' }),
  }),
  { DB },
)
assert.equal(created.status, 201)
const { id } = await created.json()
const list = await (await get('/api/session', auth)).json()
assert.equal(list.teams[0].id, id)
assert.equal(list.name, 'Test Name')
const team = await (await get('/api/workspace?id=' + id, auth)).json()
assert.equal(Object.keys(team.state.reviews).length, 83)
assert.equal(JSON.stringify(team).includes('owner01'), false)
assert.equal((await get('/api/workspace?id=' + id, { 'oai-authenticated-user-id': 'other' })).status, 403)
sql.close()
console.log(
  'Packaged Worker verified. Assets, origin policy, migrations, anonymous boundary, member access and tenant separation passed.',
)
