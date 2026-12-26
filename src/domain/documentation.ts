import {
  type Chart,
  type Finding,
  type State,
  type Task,
  type Timing,
  type Staff,
  type Review,
  canDocument,
  codingTiming,
  defaultYear,
  management,
  visit,
} from './types'
import { evidence, destination, derived } from './review'

import { activeTask, clinicalTask, taskTiming } from './tasks'
export { activeTask, clinicalTask, taskTiming, taskDate, serviceHold } from './tasks'
export const phaseDate = (c: Chart, r: Review, timing: Timing) =>
  timing === 'Pre-visit' ? visit(c, r) : c.lastVisit
export function phaseAvailable(c: Chart, r: Review, timing: Timing) {
  if (timing === 'Pre-visit') return !c.concurrent && c.year === defaultYear && !!visit(c, r)
  return timing === codingTiming(c)
}
// A named CDI owner is preferred. In teams without one, an authorized dual
// reviewer can pick up an unassigned item. Never route to a demo identity in a team.
export function cdiOwner(s: State, actor: Staff) {
  const available = s.users.filter((u) => !!u.demo === !!actor.demo && canDocument(u))
  return available.find((u) => u.role === 'CDI Specialist')?.id || available[0]?.id || ''
}
export function canManageTask(s: State, t: Task, u: Staff) {
  if (u.disabled) return false
  if (clinicalTask(t)) {
    if (!canDocument(u)) return false
    const owner = s.users.find((x) => x.id === t.owner && !x.disabled)
    return !owner || !!u.demo !== !!owner.demo || !canDocument(owner) || t.owner === u.id
  }
  return management(u) || t.owner === u.id || (t.type === 'Scheduling outreach' && canDocument(u))
}
export function workItem(s: State, c: Chart, f: Finding, timing: Timing) {
  const r = s.reviews[c.id]
  return s.tasks.find(
    (t) =>
      t.chart === c.id &&
      t.finding === f.id &&
      clinicalTask(t) &&
      taskTiming(t) === timing &&
      t.status !== 'Cancelled' &&
      (!t.date || t.date === phaseDate(c, r, timing)),
  )
}
export function reviewCandidates(s: State, c: Chart, timing: Timing) {
  const r = s.reviews[c.id]
  if (!phaseAvailable(c, r, timing)) return []
  if (timing !== 'Pre-visit')
    return c.findings.filter(
      (f) =>
        f.bucket !== 'cdi' &&
        (f.claim?.date === c.lastVisit ||
          evidence(c, f).some((x) => x.doc.date === c.lastVisit && x.doc.kind !== 'Claims')),
    )
  const done = derived(c, r, s.settings.threshold)
  return c.findings.filter((f) => {
    if (f.acute) return false
    if (workItem(s, c, f, timing)) return true
    const d = done[f.id]
    if (d && (d.automatic || !['Provider query', 'Prospective review'].includes(destination(c, r, d, f))))
      return false
    return f.bucket === 'cdi' || !!d
  })
}
export function hasIndicators(c: Chart, f: Finding, timing: Timing) {
  return evidence(c, f).some(
    ({ doc }) =>
      !['Claims', 'MOR', 'Registry', 'Payer'].includes(doc.kind) &&
      (doc.kind !== 'Notes' || doc.eligibility?.signed) &&
      (timing === 'Pre-visit' || doc.date === c.lastVisit),
  )
}
export function phaseLabel(t: Timing) {
  return t === 'Pre-visit' ? 'Pre-visit planning' : t + ' CDI review'
}
export function queryIssue(value: string) {
  if (!value || value.trim().length < 20) return 'Include a clinical question and dated evidence.'
  if (
    /\b(RAF|HCCs?|payment|reimbursement|revenue|risk score|ICD-?10(?:-CM)?|coding|risk adjustment|recapture|upcod\w*)\b/i.test(
      value,
    ) ||
    /\b[A-TV-Z][0-9][0-9A-Z]\.[A-Z0-9]{1,4}\b/i.test(value)
  )
    return 'Remove billing codes, payment and risk terminology from the provider question.'
  if (
    /\b(please (?:confirm|agree|code|add)|would you agree|can you confirm|document (?:this|the following) diagnosis|rule in|must diagnose)\b/i.test(
      value,
    )
  )
    return 'Use a neutral question that allows an alternative diagnosis, absence or uncertainty.'
  return ''
}

// Review sign-off and a query response are separate milestones. A queued
// question stays in Follow-up until answered and reviewed or withdrawn.
export function cdiBlocker(s: State, c: Chart, timing: Timing) {
  const items = reviewCandidates(s, c, timing).map((f) => workItem(s, c, f, timing))
  if (items.some((t) => t?.type === 'CDI review' && activeTask(t)))
    return 'Address the open referral before finishing.'
  if (items.some((t) => t?.type === 'Provider query' && t.status === 'Draft'))
    return 'Review the draft before finishing.'
  if (timing === 'Pre-visit' && items.some((t) => !t))
    return 'Review each historical topic or record why no reminder is needed.'
  return ''
}
export function lastCdiReview(c: Chart, r: Review, timing: Timing) {
  const entry = r.documented?.[timing]
  return entry?.date === phaseDate(c, r, timing) ? entry : undefined
}
export const phaseId = (timing: Timing) => (timing === 'Pre-visit' ? undefined : timing.toLowerCase())
