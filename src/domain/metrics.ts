import {
  assignee,
  dayOffset,
  snapshotDay,
  formatRate,
  fullName,
  type Chart,
  type State,
  type Staff,
} from './types'
import { suggested } from './review'
import { scoreReview } from './risk'
import { ongoing } from './workflow'

export function summarize(state: State, charts: Chart[], user?: Staff) {
  const auditing = user?.role === 'Auditor'
  const members = new Set(charts.map((c) => c.id))
  const relevant = state.audits.filter(
    (a) => members.has(a.chart) && (!auditing || (a.by || a.assigned) === user?.id),
  )
  const audited = new Set(relevant.map((a) => a.chart))
  const rows = charts
    .filter((c) => {
      const r = state.reviews[c.id]
      if (!user) return true
      return auditing
        ? audited.has(c.id)
        : user.id === (r.completedBy || assignee(r)) || Object.values(r.decisions).some((d) => d.by === user.id)
    })
    .map((c) => {
      const r = state.reviews[c.id]
      const audits = relevant.filter((a) => a.chart === c.id)
      const tasks = state.tasks.filter((t) => t.chart === c.id)
      return {
        c,
        r,
        risk: scoreReview(c, r, tasks),
        audits,
        tasks,
        reviewed: auditing
          ? audits.find((a) => a.closed)?.closed
          : r.completed && (!user || r.completedBy === user.id)
            ? r.completed
            : undefined,
        assigned: r.completedBy || assignee(r),
        active: auditing
          ? audits.some((a) => !a.result)
          : ['In progress', 'Returned', 'Pended'].includes(r.status) && (!user || assignee(r) === user.id),
      }
    })
  const finished = rows.filter((m) => m.reviewed)
  const active = rows.filter((m) => m.active)
  const decisions = rows.flatMap(({ c, r }) =>
    c.findings.flatMap((f) => {
      const d = r.decisions[f.id]
      if (!d || (user && !auditing && d.by !== user.id)) return []
      const rec = d.aiShown ? suggested(f, c) : undefined
      return [{ c, f, d, rec, match: rec ? d.action === rec : undefined }]
    }),
  )
  const seen = decisions.filter((m) => m.rec)
  const equal = seen.filter((m) => m.match)
  const graded = rows.flatMap((m) =>
    m.audits.filter((a) => a.result === 'Passed' || a.result === 'Returned').map((a) => ({ ...m, a })),
  )
  const passed = graded.filter((m) => m.a.result === 'Passed')
  const tasks = rows.flatMap((m) => m.tasks)
  const queries = tasks.filter(
    (t) =>
      t.type === 'Provider query' &&
      t.sentAt &&
      t.status !== 'Cancelled' &&
      (!user || (t.queuedBy || t.owner) === user.id),
  )
  return {
    rows,
    finished,
    active,
    decisions,
    seen,
    equal,
    graded,
    passed,
    tasks,
    queries,
    passRate: formatRate(passed.length, graded.length),
    agreement: formatRate(equal.length, seen.length),
  }
}
export type Metrics = ReturnType<typeof summarize>
export type MemberRow = Metrics['rows'][number]
export type DecisionRow = Metrics['decisions'][number]
export function rafTotals(rows: MemberRow[]) {
  const billed = rows.filter((m) => !m.c.concurrent)
  const totals = billed.reduce(
    (t, { risk }) => ({
      original: t.original + risk.original.total,
      demographic: t.demographic + risk.current.demographic,
      closed: t.closed + risk.closed,
      open: t.open + risk.open,
      current: t.current + risk.current.total,
      possible: t.possible + risk.possible.total,
    }),
    { original: 0, demographic: 0, closed: 0, open: 0, current: 0, possible: 0 },
  )
  return Object.entries(totals).map(([key, value]) => ({
    key,
    value,
    average: billed.length ? value / billed.length : 0,
  }))
}
export function groupRows(data: Metrics, by: 'provider' | 'reviewer' | 'payer', s: State) {
  const groups = new Map<string, MemberRow[]>()
  for (const row of data.rows) {
    const group = by === 'reviewer' ? row.assigned : row.c[by]
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)!.push(row)
  }
  return Array.from(groups, ([key, members]) => {
    const memberIds = new Set(members.map((r) => r.c.id))
    const reviews = members.filter((r) => !!r.reviewed)
    const reviewed = reviews.length
    const ai = data.seen.filter((d) => (by === 'reviewer' ? d.d.by === key : memberIds.has(d.c.id)))
    const matches = ai.filter((a) => a.match).length
    const queries = data.queries.filter((t) =>
      by === 'reviewer' ? (t.queuedBy || t.owner) === key : memberIds.has(t.chart),
    )
    const answered = queries.filter((t) => t.status === 'Closed' || t.status === 'Answered').length
    const audit = data.graded.filter((m) => memberIds.has(m.c.id))
    const pass = audit.filter((m) => m.a.result === 'Passed').length
    return {
      key,
      members,
      name: by === 'reviewer' ? fullName(s, key) : key,
      reviewed,
      pended: members.filter((m) => m.r.status === 'Pended').length,
      minutes: reviewed ? reviews.reduce((n, r) => n + (r.r.spent || 0), 0) / reviewed / 60 : 0,
      active: members.filter((m) => m.active).length,
      ai,
      agreement: formatRate(matches, ai.length),
      matches,
      queries,
      answered,
      audit,
      pass,
      passRate: formatRate(pass, audit.length),
      open: members.reduce((n, m) => n + m.tasks.filter(ongoing).length, 0),
    }
  }).sort(
    (a, b) => b.reviewed - a.reviewed || b.members.length - a.members.length || a.name.localeCompare(b.name),
  )
}
export function timeline(data: Metrics, year: number, days: number) {
  const anchor = year === 2026 ? snapshotDay : '2025-12-27'
  const last = [
    anchor,
    ...data.rows.flatMap((m) => [m.c.received, m.reviewed?.slice(0, 10) || '']),
    ...data.graded.map((m) => m.a.closed?.slice(0, 10) || ''),
    ...data.decisions.map((m) => m.d.at.slice(0, 10)),
  ]
    .sort()
    .at(-1)!
  const width = days === 36 ? 3 : days === 84 ? 7 : 1
  const n = days / width
  function before(end: string, ts?: string) {
    return !!ts && ts.slice(0, 10) <= end
  }
  const fraction = (yes: number, total: number) => (total ? (yes / total) * 100 : 0)
  return Array.from({ length: n }, (_, i) => {
    const end = dayOffset(last, -width * (n - 1 - i)),
      start = dayOffset(end, 1 - width)
    const done = data.finished.filter((m) => before(end, m.reviewed))
    const members = done.filter((m) => m.reviewed!.slice(0, 10) >= start)
    const active = data.active.filter((m) => before(end, m.c.received))
    const graded = data.graded.filter((m) => before(end, m.a.closed))
    const shown = data.seen.filter((m) => before(end, m.d.at))
    return {
      start,
      end,
      members,
      done: done.length,
      active: active.length,
      pass: fraction(graded.filter((m) => m.a.result === 'Passed').length, graded.length),
      agreement: fraction(shown.filter((d) => d.match).length, shown.length),
    }
  })
}
export type Series = ReturnType<typeof timeline>
