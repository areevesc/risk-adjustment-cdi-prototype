import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import worker from '../dist/server/index.js'

// Invoke the packaged module in-process only. These test identities never
// leave this test and must never be supplied by the application itself.
const origin = 'https://unit.test'
const sql = new DatabaseSync(':memory:')
for (const file of readdirSync('dist/drizzle')
  .filter((f) => f.endsWith('.sql'))
  .sort()) {
  sql.exec(readFileSync('dist/drizzle/' + file, 'utf8'))
}
const DB = {
  prepare(text) {
    const stmt = sql.prepare(text.replaceAll('?1', ':member'))
    let args = []
    return {
      bind(...values) {
        args = text.includes('?1') ? [{ member: values[0] }] : values
        return this
      },
      async first() {
        return stmt.get(...args) || null
      },
      async all() {
        return { results: stmt.all(...args) }
      },
      async run() {
        return { meta: stmt.run(...args) }
      },
    }
  },
}
export { DB, sql, origin, worker }
