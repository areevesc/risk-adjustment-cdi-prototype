import { ageAt, hccs, isHigher } from './risk'
import {
  type Chart,
  type Source,
  type Decision,
  type Finding,
  type Opinion,
  type State,
  type Review,
  type Outcome,
  type Staff,
  assignee,
  isFinal,
  canAudit,
  defaultYear,
  management,
} from './types'
import { baseCharts, chartIndex } from '../fixtures/charts'

export const allCharts = (s: State) => [...s.imports, ...baseCharts]
export function lookup(s: State, id: string) {
  const c = chartIndex.get(id) ?? s.imports.find((x) => x.id === id)
  if (!c) throw Error('That chart is no longer available.')
  return c
}
export const currentLock = (r: Review, now = Date.now()) =>
  r.lock && r.lock.expires > now ? r.lock : undefined
export function canEdit(r: Review, person: Staff) {
  return (
    !person.disabled &&
    !isFinal(r) &&
    r.status !== 'In audit' &&
    (management(person) || (person.role === 'CDI Coder' && (!assignee(r) || assignee(r) === person.id)))
  )
}
export function canWork(r: Review, actor: Staff) {
  if (actor.disabled) return false
  return canEdit(r, actor) || (r.status === 'In audit' && canAudit(actor))
}
export const issueLabels = (d: Source) => {
  const e = d.eligibility
  if (!e) return ['Context only']
  return [
    !e.signed && 'Unsigned',
    !e.eligibleCpt && 'Ineligible CPT',
    !e.eligibleProvider && 'Ineligible provider',
    !e.faceToFace && 'Not face to face',
  ].filter(Boolean) as string[]
}
export function findLine(c: Chart, id: string) {
  for (const doc of c.documents)
    for (const section of doc.sections) {
      const line = section.lines.find((l) => l.id === id)
      if (line) return { doc, section: section.title, line }
    }
}
export function evidence(c: Chart, f: Finding) {
  return f.evidence
    .map((id) => findLine(c, id))
    .filter((x) => !!x)
    .map((x) => x!)
}
export function eligibleDocs(c: Chart, f: Finding) {
  return evidence(c, f).filter(
    (x) => x.doc.kind === 'Notes' && x.doc.date.startsWith(String(c.year)) && !issueLabels(x.doc).length,
  )
}
export function claimSupport(c: Chart, f: Finding) {
  return f.supported && eligibleDocs(c, f).some((x) => !f.claim || x.doc.date === f.claim.date)
}
export function categoryName(f: Finding) {
  return f.bucket === 'cdi'
    ? f.subtype || 'Recapture'
    : f.bucket === 'delete'
      ? 'Potential delete'
      : f.bucket === 'validated'
        ? 'Validated'
        : 'Potential addition'
}
// The stored action is shared, but supplemental findings go to the non-payment list.
export function decisionLabel(f: Finding, action?: Opinion) {
  return f.program && action === 'Add to claim' ? 'Add to list' : action
}
export function actions(f: Finding): Opinion[] {
  if (f.bucket === 'cdi') return ['Yes', 'No', 'Change']
  if (f.bucket === 'add') return ['Add to claim', 'Disagree']
  return ['Validate', 'Delete', 'Send to prospective']
}
export const inCohort = (c: Chart) => ageAt(c.dob) >= 65
const shares = (f: Finding, g: Finding, c: Chart) =>
  g.id !== f.id && (f.code === g.code || hccs(f.code, c.sex).some((n) => hccs(g.code, c.sex).includes(n)))
export function blocked(c: Chart, f: Finding, action: Opinion) {
  if (!actions(f).includes(action)) return 'This action does not apply to the current category.'
  if (action === 'Send to prospective' && c.year !== defaultYear)
    return 'Prior-year claims cannot be routed to prospective review.'
  if (['Yes', 'Change'].includes(action) && c.year !== defaultYear)
    return 'Prospective review is limited to the current year.'
  if (
    f.claim &&
    (!f.claim.eligible || !f.claim.date.startsWith(String(c.year))) &&
    action !== 'Send to prospective'
  )
    return 'This is not a risk-eligible claim for the review year.'
  if (action === 'Send to prospective' && f.acute) return 'Do not carry acute diagnoses forward.'
  if (action === 'Delete') {
    const other = c.findings.some((x) => shares(f, x, c) && x.supported && eligibleDocs(c, x).length > 0)
    if (other || (f.supported && eligibleDocs(c, f).length))
      return 'Other supporting documentation exists this year. Review the evidence or send to audit.'
  }
  if (action === 'Validate' || action === 'Add to claim') {
    if (!f.supported) return 'No unambiguous assessment and plan supports this diagnosis.'
    if (!claimSupport(c, f))
      return 'Requires a signed, face-to-face note from an eligible provider and service for this date.'
    if (action === 'Add to claim' && f.acute) return 'Acute conditions require claim-specific review.'
  }
  return ''
}
// A supported, unchanged claim is a distinct outcome. It must never count as
// a human agreement, a manual validation toward the HCC rule, or a new claim.
export function mayRetain(c: Chart, r: Review, f: Finding) {
  return f.bucket === 'validated' && !!f.claim && !r.reopened?.includes(f.id) && !blocked(c, f, 'Validate')
}
export function independent(r: Review, id: string) {
  return r.completedBy !== id && !Object.values(r.decisions).some((d) => d.by === id)
}
export function derived(c: Chart, r: Review, threshold: number) {
  const outcomes: Record<string, Outcome> = { ...r.decisions }
  const positives = c.findings.filter((f) => ['Validate', 'Add to claim'].includes(r.decisions[f.id]?.action))
  const taken = positives.flatMap((f) => hccs(f.code, c.sex).map((h) => ({ f, h })))
  for (const f of c.findings) {
    if (r.decisions[f.id] || (f.bucket === 'validated' && r.reopened?.includes(f.id))) continue
    const ns = hccs(f.code, c.sex)
    if (!ns.length) continue
    const same = positives.filter((x) => shares(f, x, c))
    const validated = same.filter((x) => r.decisions[x.id].action === 'Validate')
    const added = same.find((x) => r.decisions[x.id].action === 'Add to claim')
    const covered = ns.every((n) => taken.some((x) => x.h === n || isHigher(x.h, n)))
    const higher = taken.find((x) => ns.some((n) => isHigher(x.h, n)))
    function auto(previous: Finding, reason: string, action?: Opinion) {
      outcomes[f.id] = {
        ...r.decisions[previous.id],
        action: action ?? r.decisions[previous.id].action,
        automatic: reason,
      }
    }
    if (covered && higher) auto(higher.f, 'Superseded by HCC ' + higher.h + ' on ' + higher.f.code)
    else if (covered && added) auto(added, 'Already added with ' + added.code)
    else if (covered && validated.length >= threshold)
      auto(validated[0], 'Same HCC validated ' + validated.length + ' times', 'Validate')
    else if (
      covered &&
      validated.length &&
      (f.bucket === 'cdi' || f.bucket === 'delete' || (f.bucket === 'add' && f.code === validated[0].code))
    )
      auto(validated[0], 'HCC supported by ' + validated[0].code)
  }
  if (r.completed && r.completedBy)
    for (const id of r.retained || []) {
      const f = c.findings.find((x) => x.id === id)
      if (f && !outcomes[id] && mayRetain(c, r, f))
        outcomes[id] = {
          action: 'Validate',
          automatic: 'Claim retained without change',
          by: r.completedBy,
          at: r.completed,
          aiShown: false,
        }
    }
  return outcomes
}
export function canCommit(c: Chart, r: Review, threshold: number) {
  const resolved = derived(c, r, threshold)
  return c.findings.every((f) => !!resolved[f.id] || (!r.completed && mayRetain(c, r, f)))
}
export const disagrees = (f: Finding, d?: Decision) => !!d && d.action !== f.suggestion
export function destination(c: Chart, r: Review, d: Decision, f?: Finding) {
  if (d.action === 'Delete') return 'Deletions'
  if (d.action === 'Add to claim') return f?.program ? 'Non-payment list' : 'Additions'
  if (d.action === 'Disagree' && d.reason === 'Other') return 'Audits'
  if (
    c.year === defaultYear &&
    (['Yes', 'Change', 'Send to prospective'].includes(d.action) ||
      (d.action === 'Disagree' && ['Not enough MEAT', 'Conflicting evidence'].includes(d.reason || '')))
  )
    return (r.nextVisit ?? c.nextVisit) ? 'Provider query' : 'Prospective review'
  return 'Record only'
}
export function draftQuery(c: Chart, f: Finding) {
  const lines = evidence(c, f)
    .filter(
      (x) =>
        !['Registry', 'MOR', 'Payer', 'Claims'].includes(x.doc.kind) &&
        (x.doc.kind !== 'Notes' || x.doc.eligibility?.signed),
    )
    .filter((x, i, all) => all.findIndex((y) => y.doc.id === x.doc.id) === i)
    .slice(0, 3)
  const quotes = lines.map(
    ({ doc, section, line }) =>
      doc.title +
      ' · ' +
      section +
      ' (' +
      doc.date +
      ') — “' +
      (line.excerpt || line.text.replaceAll(' | ', ' • ')) +
      '”',
  )
  return [
    'Please clarify the clinical significance, if any, of the following information for this encounter.',
    ...quotes,
    'Based on your independent assessment, what condition, if any, is being evaluated or managed? Please document the current status and plan, or indicate if a condition is absent, resolved, or cannot be determined.',
  ].join('\n\n')
}
export function suggested(f: Finding, c: Chart) {
  if (!blocked(c, f, f.suggestion)) return f.suggestion
  return actions(f).find((a) => !blocked(c, f, a))
}
export function exportable(s: State, year: number) {
  return allCharts(s)
    .filter((c) => c.year === year)
    .flatMap((c) => {
      const r = s.reviews[c.id]
      if (!isFinal(r) || s.audits.some((a) => a.chart === c.id && !a.result)) return []
      return c.findings.flatMap((f) => {
        const d = r.decisions[f.id]
        if (!d || !['Delete', 'Add to claim'].includes(d.action) || blocked(c, f, d.action)) return []
        const key = [c.id, f.id, r.completed].join('/')
        const batch = s.batches.find((b) => b.keys.includes(key))
        return [
          {
            key,
            kind: d.action === 'Delete' ? ('Deletions' as const) : ('Additions' as const),
            c,
            f,
            d,
            r,
            batch,
          },
        ]
      })
    })
}
