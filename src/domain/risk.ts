import model from './cms-model.json' with { type: 'json' }
import { type Chart, type Finding, type Review, type Task, type Bucket } from './types'
const factors = model.factors as unknown as Record<string, [string, number]>
const mapping: Record<string, number[]> = model.mappings
const hierarchy = model.hierarchy as Record<string, number[]>
const interactions = model.interactions as [string, number[], number[]][]
export function normalize(value: string) {
  const v = value.trim().toUpperCase().replace('.', '')
  return v.length > 3 ? v.slice(0, 3) + '.' + v.slice(3) : v
}
export function hccs(code: string, sex: 'M' | 'F' = 'M') {
  const normalized = normalize(code)
  if (sex === 'F' && ['D66', 'D67'].includes(normalized)) return [112]
  return mapping[normalized] || []
}
export const hccText = (code: string, sex?: Chart['sex']) =>
  hccs(code, sex)
    .map((n) => 'HCC ' + n)
    .join(' + ')
export const isHigher = (higher: number, lower: number) => hierarchy[higher]?.includes(lower) ?? false
export const modelDescription = '2026 CMS-HCC V28 · Community non-dual aged'
export const raf = (v: number) => v.toFixed(3)
export const ageAt = (dob: string, date = '2026-02-01') =>
  Number(date.slice(0, 4)) - Number(dob.slice(0, 4)) - Number(date.slice(5, 10) < dob.slice(5, 10))
export function score(person: Pick<Chart, 'dob' | 'sex'>, codes: string[]) {
  const age = ageAt(person.dob)
  if (age < 65) throw new Error('The demo supports the community aged segment (65+ on Feb 1, 2026).')
  const floor = Math.floor(age / 5) * 5
  const sexAge = person.sex + (age >= 95 ? '95_GT' : floor + '_' + (floor + 4))
  const raw = [...new Set(codes.flatMap((code) => hccs(code, person.sex)))].sort((a, b) => a - b)
  const suppressed = raw.flatMap((n) => {
    const higher = raw.find((x) => isHigher(x, n))
    return higher ? [{ n, higher }] : []
  })
  const active = raw.filter((n) => !suppressed.some((s) => s.n === n))
  const bonuses = interactions
    .filter(([, a, b]) => a.some((n) => active.includes(n)) && b.some((n) => active.includes(n)))
    .map(([key]) => key)
  const countKey = active.length >= 10 ? 'D10P' : 'D' + active.length
  const parts = [
    sexAge,
    ...active.map((n) => 'HCC' + n),
    ...bonuses,
    ...(active.length >= 5 ? [countKey] : []),
  ].map((key) => ({
    key,
    label: factors[key][0].replaceAll('*', ' + '),
    factor: factors[key][1] / 1000,
  }))
  return {
    active,
    suppressed,
    parts,
    demographic: parts[0].factor,
    total: parts.reduce((sum, p) => sum + factors[p.key][1], 0) / 1000,
  }
}
export function scoreReview(chart: Chart, r: Review, tasks?: Task[]) {
  const claimed = (f: Finding) => f.claim?.eligible && f.claim.date.startsWith(String(chart.year))
  const baseline = chart.findings.filter(claimed)
  const decisions = r.decisions
  const closed = chart.findings.filter(
    (f) =>
      (claimed(f) && decisions[f.id]?.action !== 'Delete') ||
      (!chart.concurrent && decisions[f.id]?.action === 'Add to claim'),
  )
  const pending = chart.findings.flatMap((f) => {
    if (chart.concurrent) return []
    if (claimed(f) || f.program || !['add', 'cdi'].includes(f.bucket)) return []
    const d = decisions[f.id]
    if (!d) return [f.code]
    const follow =
      chart.year === 2026 &&
      (d.action === 'Yes' ||
        d.action === 'Send to prospective' ||
        d.action === 'Change' ||
        (d.action === 'Disagree' && ['Conflicting evidence', 'Not enough MEAT'].includes(d.reason || '')))
    if (!follow) return []
    if (
      r.completed &&
      tasks &&
      !tasks.some(
        (t) => t.chart === chart.id && t.finding === f.id && !['Closed', 'Cancelled'].includes(t.status),
      )
    )
      return []
    // A question to a clinician is still an open scenario, never a claim.
    return [
      tasks?.find(
        (t) =>
          t.chart === chart.id &&
          t.finding === f.id &&
          t.timing === 'Pre-visit' &&
          !['Closed', 'Cancelled'].includes(t.status),
      )?.code ||
        d.code ||
        f.code,
    ]
  })
  const current = score(
    chart,
    closed.map((f) => f.code),
  )
  const original = score(
    chart,
    baseline.map((f) => f.code),
  )
  const possible = score(chart, [...closed.map((f) => f.code), ...pending])
  // Bucket amounts are marginal scenarios. Categories interact and must never be summed.
  const bucket = (b: Bucket) => {
    if (chart.concurrent) return 0
    const group = chart.findings.filter((f) => f.bucket === b)
    const inClaim = b === 'validated' || b === 'delete'
    const scenario = score(
      chart,
      (inClaim ? baseline.filter((f) => !group.includes(f)) : [...baseline, ...group]).map((f) => f.code),
    )
    return (b === 'validated' ? -1 : 1) * (scenario.total - original.total)
  }
  return {
    original,
    current,
    possible,
    bucket,
    open: possible.total - current.total,
    closed: current.total - current.demographic,
  }
}
