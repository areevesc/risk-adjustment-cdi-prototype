import { describe, expect, it } from 'vitest'
import { baseCharts, feedCharts } from '../src/fixtures/charts'
import { initial, emptyReview } from '../src/domain/seed'
import { ageAt, hccs, score, scoreReview } from '../src/domain/risk'
import {
  evidence,
  blocked,
  claimSupport,
  derived,
  canCommit,
  exportable,
  suggested,
} from '../src/domain/review'
import { packet, parsePacket } from '../src/domain/validation'
import { buckets, visit, profiles } from '../src/domain/types'
import { summarize, timeline, groupRows, rafTotals } from '../src/domain/metrics'
import { ongoing } from '../src/domain/workflow'

describe('2026 CMS-HCC V28 community non-dual aged', () => {
  it('uses the February 1 reference date and applies sex edits', () => {
    expect(ageAt('1951-02-01')).toBe(75)
    expect(ageAt('1951-02-02')).toBe(74)
    expect(hccs('D66', 'F')).toEqual([112])
    expect(hccs('D67', 'F')).toEqual([112])
    expect(hccs('E11.311')).toEqual([37, 298])
    expect(hccs('Z59.41')).toEqual([])
    expect(() => score({ dob: '1961-02-02', sex: 'F' }, [])).toThrow(/65/)
  })
  it('resolves hierarchies and interactions and applies no D4 increment', () => {
    const result = score({ dob: '1951-02-01', sex: 'F' }, [
      'E11.22',
      'E11.65',
      'I50.32',
      'I50.33',
      'J44.9',
      'N18.32',
      'N18.4',
    ])
    expect(result.active).toEqual([37, 224, 280, 327])
    expect(result.suppressed).toEqual([
      { n: 38, higher: 37 },
      { n: 226, higher: 224 },
      { n: 328, higher: 327 },
    ])
    expect(result.demographic).toBe(0.465)
    expect(result.parts.slice(-3).map((p) => p.key)).toEqual(
      expect.arrayContaining(['DIABETES_HF_V28', 'HF_CHR_LUNG_V28', 'HF_KIDNEY_V28']),
    )
    expect(result.total).toBe(2.19)
  })
  it('applies the count increment once per distinct surviving HCC', () => {
    const result = score({ dob: '1930-01-01', sex: 'M' }, [
      'E11.311',
      'E11.621',
      'E66.01',
      'F33.1',
      'I50.33',
      'J44.9',
      'N18.4',
      'N18.4',
    ])
    expect(result.active).toHaveLength(8)
    expect(result.parts.at(-1)).toMatchObject({ key: 'D8', factor: 0.316 })
    expect(result.total).toBe(4.404)
  })
  it('keeps proposed changes out of the claim and ends open estimates on query closure', () => {
    const chart = baseCharts[0],
      r = emptyReview()
    r.decisions.f4 = { action: 'Disagree', reason: 'Condition resolved', at: '', aiShown: true, by: 'sarah' }
    r.decisions.f6 = { action: 'Change', code: 'N18.4', by: 'sarah', at: '', aiShown: true }
    r.completed = '2026-12-24T12:00:00Z'
    const task = {
      id: 'q',
      chart: chart.id,
      summary: 'Review',
      status: 'Draft' as const,
      owner: 'sarah',
      type: 'Provider query' as const,
      created: r.completed,
      finding: 'f6',
      code: 'N18.4',
    }
    const hold = scoreReview(chart, r, [task]),
      resolved = scoreReview(chart, r, [{ ...task, status: 'Closed' }])
    expect(hold.current.total).toBe(hold.original.total)
    expect(hold.open).toBeGreaterThan(0)
    expect(resolved.open).toBe(0)
    expect(hold.possible.active).toContain(327)
  })
  it('keeps the demographic component and staged modifications in sync', () => {
    const chart = baseCharts[0],
      r = emptyReview()
    const before = scoreReview(chart, r)
    expect(before.original.total).toBe(1.365)
    expect(before.current.total).toEqual(before.original.total)
    expect(before.current.demographic).toBe(0.395)
    expect(before.bucket('delete')).toBeCloseTo(-0.186)
    r.decisions.f3 = { action: 'Delete', by: 'sarah', aiShown: true, at: '' }
    const after = scoreReview(chart, r)
    expect(after.current.total).toBeCloseTo(before.original.total + before.bucket('delete'))
    expect(after.closed + after.current.demographic).toBeCloseTo(after.current.total)
  })
})
describe('curated practice set', () => {
  const all = [...baseCharts, ...feedCharts]
  const s = initial()
  it('uses unique members and a valid import shape for every seeded or incoming record', () => {
    expect(new Set(all.map((c) => c.memberId)).size).toBe(all.length)
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length)
    for (const c of all) {
      expect(() => parsePacket(packet([c])), c.id).not.toThrow()
    }
  })
  it('gives evidence, feasible actions and calendar-year support to every finding', () => {
    for (const c of all) {
      const r = emptyReview()
      for (const f of c.findings) {
        const context = c.id + ' ' + f.code
        expect(evidence(c, f), context).toHaveLength(f.evidence.length)
        expect(f.evidence.length, context).toBeGreaterThan(0)
        if (f.bucket === 'validated') expect(claimSupport(c, f), context).toBe(true)
        if (f.bucket === 'delete') expect(blocked(c, f, 'Validate'), context).toBeTruthy()
        if (f.acute) expect(f.claim, context).toBeDefined()
        if (f.bucket === 'cdi') expect(!f.claim && c.year === 2026, context).toBe(true)
        if (derived(c, r, 3)[f.id]) continue
        const rec = suggested(f, c)
        expect(rec, context).toBeTruthy()
        if (rec) r.decisions[f.id] = { at: '', by: 'sarah', action: rec, aiShown: true }
      }
      expect(canCommit(c, r, 3), c.id).toBe(true)
    }
  })
  it('contains no expired prospective cases, stale appointment outreach or incomplete finished records', () => {
    for (const c of baseCharts) {
      const r = s.reviews[c.id]
      if (r.completed) expect(canCommit(c, r, 3), c.id).toBe(true)
      for (const t of s.tasks.filter((t) => t.chart === c.id)) {
        expect(c.year).toBe(2026)
        if (t.type === 'Provider query') expect(visit(c, r)).toBeTruthy()
        if (['Scheduling outreach', 'Prospective review'].includes(t.type))
          expect(visit(c, r), c.id).toBeFalsy()
      }
    }
  })
  it('shows all four sets, real disagreements and both payment and nonpayment lines', () => {
    const data = summarize(
      s,
      baseCharts.filter((c) => c.year === 2026),
    )
    expect(data.rows).toHaveLength(64)
    expect(data.finished).toHaveLength(24)
    expect(data.seen.length).toBeGreaterThan(data.equal.length)
    expect(data.decisions.filter((x) => !x.match)).not.toHaveLength(0)
    for (const b of buckets) expect(data.decisions.some((d) => d.f.bucket === b)).toBeTruthy()
    expect(timeline(data, 2026, 36).reduce((n, r) => n + r.members.length, 0)).toBe(data.finished.length)
    const total = rafTotals(data.rows).find((m) => m.key === 'current')!
    expect(total.average * 64).toBeCloseTo(total.value)
    expect(groupRows(data, 'reviewer', s).reduce((n, r) => n + r.members.length, 0)).toBe(data.rows.length)
    const out = exportable(s, 2026)
    expect(out.some((row) => row.f.program)).toBe(true)
    expect(out.some((row) => row.kind === 'Deletions')).toBe(true)
    expect(out.some((row) => row.kind === 'Additions' && !row.f.program)).toBe(true)
    for (const m of out) expect(m.r.status).not.toBe('In audit')
  })
  it('restricts personal metrics to the active reviewer', () => {
    const data = summarize(
      s,
      baseCharts.filter((c) => c.year === 2026),
      profiles[0],
    )
    expect(data.decisions.every((m) => m.d.by === 'sarah')).toBe(true)
    expect(data.tasks.filter(ongoing)).toHaveLength(7)
  })
})
