import { type MemberRow } from './metrics'
import { currentLock, derived, evidence, issueLabels } from './review'
import { dateText, defaultYear, fullName, isFinal, visit, type State } from './types'

export type Exception = {
  row: MemberRow
  key: string
  reason: string
  detail: string
  finding?: string
}

// A patient can have several independent issues. Keep each issue actionable
// and count distinct patients separately from the number of issues.
export function exceptions(rows: MemberRow[], s: State, now = Date.now()) {
  const list: Exception[] = []
  for (const row of rows) {
    const { c, r, audits } = row
    const add = (reason: string, detail: string, finding?: string) => {
      list.push({ row, key: [c.id, reason, finding].join('/'), reason, detail, finding })
    }
    const lock = currentLock(r, now)
    if (lock) add('Open chart', 'Editing in progress · ' + fullName(s, lock.by))
    if (r.status === 'In audit') {
      const a = audits.find((a) => !a.result)
      if (a) add('Audit hold', a.source + ' · ' + fullName(s, a.assigned), a.finding)
    }
    if (r.status === 'Returned')
      add('Returned for correction', r.note || 'Review auditor feedback.', r.reopened?.[0])
    if (r.status === 'Pended') add('Pended review', r.note || 'Review the pending chart.')
    if (!c.concurrent && c.year === defaultYear && !visit(c, r)) {
      const query = row.tasks.find(
        (t) => t.type === 'Prospective review' && ['Open', 'Draft'].includes(t.status),
      )
      add(
        'No upcoming visit',
        query ? 'Prospective follow-up waiting for a visit.' : 'Last visit · ' + dateText(c.lastVisit),
        query?.finding,
      )
    }
    if (isFinal(r) || r.completed) continue
    const decisions = derived(c, r, s.settings.threshold)
    for (const f of c.findings) {
      if (decisions[f.id]) continue
      const sources = evidence(c, f)
      const issue = sources.find(
        ({ doc }) => doc.kind === 'Notes' && doc.date.startsWith(String(c.year)) && issueLabels(doc).length,
      )
      if (issue)
        add('Source eligibility', issueLabels(issue.doc).join(' · ') + ' · ' + dateText(issue.doc.date), f.id)
      if (f.bucket === 'add' && !f.supported)
        add('Conflicting evidence', 'Review the clinical sources before coding.', f.id)
      if (f.bucket === 'delete')
        add('Claim support', f.claim?.id + ' · Check the full year before deletion.', f.id)
    }
  }
  return list
}
