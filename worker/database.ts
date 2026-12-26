// Narrow D1 interface also exercised against SQLite by the test suite.
import { upgrade } from '../src/domain/seed'
import type { State, Staff, Role } from '../src/domain/types'

export interface Prepared {
  bind(...values: (string | number)[]): Prepared
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results: T[] }>
  run(): Promise<{ meta: { changes: number } }>
}
export interface Database {
  prepare: (sql: string) => Prepared
}
type RecordData = {
  id: string
  owner_id: string
  label: string
  revision: number
  roster: string
  invites: string
  payload: string
}
export type Member = { principal: string; id: string }
export type Invite = { hash: string; role: Role; expires: number }
export type Team = {
  id: string
  owner: string
  label: string
  revision: number
  members: Member[]
  invites: Invite[]
  state: State
}
export type TeamInfo = { id: string; label: string; actorId: string; isOwner: boolean; ownerActorId: string }
export class Failure extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export function requireMember(team: Team, principal: string) {
  const member = team.members.find((m) => m.principal === principal)
  const actor = team.state.users.find((u) => u.id === member?.id && !u.demo && !u.disabled)
  if (!actor) throw new Failure('You do not have access to this workspace.', 403)
  return actor
}
export async function listTeams(db: Database, uid: string) {
  const { results } = await db
    .prepare(
      `SELECT w.id AS id, w.label AS label, json_extract(m.value,'$.id') AS actorId,
  (w.owner_id=?1) AS isOwner, json_extract(w.roster,'$[0].id') AS ownerActorId
  FROM aster_workspaces w, json_each(w.roster) m
  WHERE json_extract(m.value,'$.principal')=?1 AND NOT EXISTS
  (SELECT 1 FROM json_each(w.payload,'$.users') u WHERE json_extract(u.value,'$.id')=json_extract(m.value,'$.id')
    AND json_extract(u.value,'$.disabled')=1) ORDER BY label`,
    )
    .bind(uid)
    .all<TeamInfo>()
  return results.map((t) => ({ ...t, isOwner: !!t.isOwner }))
}
export async function getTeam(db: Database, id: string): Promise<Team> {
  const row = await db.prepare('SELECT * FROM aster_workspaces WHERE id = ?').bind(id).first<RecordData>()
  if (!row) throw new Failure('Workspace unavailable.', 404)
  return {
    id: row.id,
    owner: row.owner_id,
    label: row.label,
    revision: row.revision,
    members: JSON.parse(row.roster),
    invites: JSON.parse(row.invites),
    state: upgrade(JSON.parse(row.payload)),
  }
}
export async function addTeam(db: Database, t: Team) {
  const result = await db
    .prepare(
      'INSERT OR IGNORE INTO aster_workspaces (id,owner_id,label,revision,roster,invites,payload) VALUES (?,?,?,?,?,?,?)',
    )
    .bind(
      t.id,
      t.owner,
      t.label,
      t.revision,
      JSON.stringify(t.members),
      JSON.stringify(t.invites),
      JSON.stringify(t.state),
    )
    .run()
  if (result.meta.changes !== 1)
    throw new Failure('You already own a team workspace. Select it from your available teams.', 409)
}
export async function saveTeam(db: Database, t: Team) {
  // Commit state, locks, membership and audit entries under one revision.
  // A simultaneous write can never overwrite an already accepted claim.
  const result = await db
    .prepare('UPDATE aster_workspaces SET revision=?, roster=?, invites=?, payload=? WHERE id=? AND revision=?')
    .bind(
      t.revision + 1,
      JSON.stringify(t.members),
      JSON.stringify(t.invites),
      JSON.stringify(t.state),
      t.id,
      t.revision,
    )
    .run()
  return result.meta.changes === 1
}
export function publicState(s: State, actor: Staff, token: string) {
  const view = structuredClone(s)
  for (const r of Object.values(view.reviews)) {
    if (r.lock && (r.lock.by !== actor.id || r.lock.token !== token)) r.lock.token = ''
    if (r.bookmarks) r.bookmarks = r.bookmarks.filter((id) => id === actor.id)
  }
  return view
}
