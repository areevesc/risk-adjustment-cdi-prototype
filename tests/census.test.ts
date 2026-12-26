import { describe, it, expect } from 'vitest'
import { baseCharts, feedCharts } from '../src/fixtures/charts'
import { initial, emptyReview } from '../src/domain/seed'
import { importPacket, packet, type Command } from '../src/domain/validation'
import { apply } from '../src/domain/workflow'
import { ageAt } from '../src/domain/risk'
import {
  dayOffset,
  profiles,
  type Chart,
  type Staff,
  type Finding,
  type State,
  isFinal,
} from '../src/domain/types'
import {
  actions,
  blocked,
  canCommit,
  claimSupport,
  derived,
  evidence,
  exportable,
  mayRetain,
} from '../src/domain/review'
import { fileRows } from '../src/domain/exports'
import { summarize } from '../src/domain/metrics'
const [coder, other, , , auditor, manager, administrator] = profiles
const baseline = initial()
const records = [...baseCharts, ...feedCharts]

// Start each case from a clean episode while retaining the rest of the census.
// Drive the same validated command interface used in the browser and Sites.
function episode(c: Chart, rate = 100) {
  let state: State = {
    ...baseline,
    reviews: { ...baseline.reviews },
    tasks: baseline.tasks.filter((t) => t.chart !== c.id),
    audits: baseline.audits.filter((a) => a.chart !== c.id),
  }
  let now = Date.UTC(2026, 11, 26, 16)
  const send = (actor: Staff, a: Command, token = actor.id) => {
    state = apply(state, a, { actor, token, now: now++, random: () => 0.44 })
    return state
  }
  const chart = c.id
  if (feedCharts.includes(c)) send(manager, { type: 'ingest', packet: packet([c]), source: 'Feed' })
  else state.reviews[chart] = emptyReview()
  send(administrator, { type: 'settings', sampleRate: rate, ai: true })
  send(manager, { type: 'assign', owner: coder.id, charts: [chart] })
  const r = () => state.reviews[chart]
  const decide = (f: Finding, actor = coder) => {
    // Do not use the suggestion function to pick a disposition.
    const action =
      f.bucket === 'validated'
        ? 'Validate'
        : f.bucket === 'cdi'
          ? f.suggestion === 'No'
            ? 'No'
            : 'Yes'
          : f.bucket === 'add'
            ? claimSupport(c, f)
              ? 'Add to claim'
              : 'Disagree'
            : c.year === 2026 && !f.acute && f.suggestion === 'Send to prospective'
              ? 'Send to prospective'
              : 'Delete'
    send(actor, {
      type: 'decide',
      chart,
      finding: f.id,
      action,
      aiShown: true,
      ...(action === 'Disagree' ? { reason: 'Conflicting evidence' } : {}),
      ...(action === 'Delete'
        ? { checkedCalendarYear: true, comment: 'Checked the full calendar year for another eligible source.' }
        : {}),
    })
  }
  const finish = (actor = coder, keep = false) => {
    for (const f of c.findings) {
      if (derived(c, r(), 3)[f.id] || (keep && mayRetain(c, r(), f))) continue
      decide(f, actor)
    }
    send(actor, { type: 'complete', chart })
  }
  const audit = (result: 'Passed' | 'Returned', findings: string[] = [], actor = auditor) => {
    const id = state.audits.find((a) => a.chart === c.id && !a.result)!.id
    send(actor, {
      type: 'audit',
      result,
      chart,
      audit: id,
      feedback: 'Compared the note with the claim and the prior disposition.',
      findings,
    })
  }
  return {
    send,
    decide,
    finish,
    audit,
    r,
    state: () => state,
    acquire: (u = coder) => send(u, { type: 'acquire', chart }),
  }
}

describe('Complete census • work queue to independent audit and export', () => {
  it.each(records)('$name · $year · $id', (c) => {
    const chart = c.id
    const e = episode(c)
    expect(importPacket.safeParse(packet([c])).success).toBe(true)
    expect(() => e.acquire(other)).toThrow(/edit/)
    expect(() => e.acquire(auditor)).toThrow(/edit/)
    e.acquire()
    expect(() => e.acquire(manager)).toThrow(/open/)
    expect(() => e.send(manager, { type: 'assign', charts: [chart], owner: other.id })).toThrow(/open/)
    for (const f of c.findings) {
      const refs = evidence(c, f)
      expect(refs.length).toBe(f.evidence.length)
      expect(new Set(f.evidence).size).toBe(f.evidence.length)
      for (const ref of refs) {
        expect(ref.line.text).not.toMatch(/undefined|\bNaN\b/)
        expect(ref.doc.date <= c.received).toBe(true)
      }
      for (const action of actions(f)) {
        if (!blocked(c, f, action)) continue
        expect(() =>
          e.send(coder, {
            type: 'decide',
            chart,
            action,
            finding: f.id,
            aiShown: false,
            comment: 'Check',
            checkedCalendarYear: true,
          }),
        ).toThrow()
      }
    }
    e.finish()
    expect(e.r().status).toBe('In audit')
    expect(e.r().lock).toBeUndefined()
    expect(e.state().audits[0].source).toBe('Random sample')
    expect(exportable(e.state(), c.year).some((x) => x.c.id === c.id)).toBe(false)
    expect(() => e.acquire()).toThrow()
    e.acquire(auditor)
    expect(() => e.send(auditor, { type: 'note', chart, text: 'This is an audit.' })).toThrow()
    e.audit('Passed')
    expect(e.r().status).toBe('Audited')
    expect(e.r().lock).toBeUndefined()
    expect(e.state().audits[0].by).toBe(auditor.id)
    expect(Object.keys(derived(c, e.r(), 3)).length).toBe(c.findings.length)
    expect(() => e.acquire(manager)).toThrow()
    const rows = exportable(e.state(), c.year).filter((row) => row.c.id === chart)
    const tasks = e.state().tasks.filter((t) => t.chart === c.id)
    if (c.year === 2025) expect(tasks).toHaveLength(0)
    for (const f of c.findings) {
      const d = e.r().decisions[f.id]
      const paid = rows.filter((x) => x.f.id === f.id)
      if (!d || !['Add to claim', 'Delete'].includes(d.action)) expect(paid).toHaveLength(0)
      else {
        expect(paid).toHaveLength(1)
        const row = paid[0]
        if (d.action === 'Add to claim') expect(claimSupport(c, f)).toBe(true)
        if (d.action === 'Delete') expect(f.claim?.eligible).toBe(true)
        e.send(manager, { type: 'batch', kind: row.kind, payer: c.payer, keys: [row.key], year: c.year })
        const file = fileRows(e.state(), e.state().batches[0], rows)
        expect(file).toHaveLength(2)
        expect(file[1]).toContain(c.memberId)
        expect(file[1]).toContain('DEMO_ONLY')
        expect(file[1]).toContain(f.program ? 'NON_PAYMENT' : d.action === 'Delete' ? 'CRR_DELETE' : 'ASM_ADD')
      }
      const prospective = tasks.filter((t) => t.finding === f.id)
      const shouldRoute = c.year === 2026 && d && ['Yes', 'Send to prospective', 'Disagree'].includes(d.action)
      expect(prospective).toHaveLength(shouldRoute ? 1 : 0)
      if (prospective.length)
        expect(prospective[0].type).toBe(c.nextVisit ? 'Provider query' : 'Prospective review')
    }
  })
})
describe('No-action support, lock boundaries and audit history', () => {
  const c = baseCharts[0],
    chart = c.id
  it('records supported claims separately from reviewer decisions, reopens the auditor selection, and requires a fresh decision', () => {
    const e = episode(c)
    e.acquire()
    expect(() => e.send(coder, { type: 'complete', chart })).toThrow(/unresolved/)
    e.finish(coder, true)
    expect(e.r().retained).toEqual(['f0', 'f1', 'f2'])
    expect(e.state().audits[0].retained).toEqual(e.r().retained)
    expect(summarize(e.state(), [c]).seen).toHaveLength(4)
    expect(derived(c, e.r(), 3).f0.automatic).toContain('without change')
    e.acquire(auditor)
    e.audit('Returned', ['f0'])
    e.acquire()
    expect(mayRetain(c, e.r(), c.findings[0])).toBe(false)
    expect(canCommit(c, e.r(), 3)).toBe(false)
    expect(() => e.send(coder, { type: 'complete', chart })).toThrow(/unresolved/)
    e.decide(c.findings[0])
    e.send(coder, { type: 'undo', chart, finding: 'f0' })
    expect(canCommit(c, e.r(), 3)).toBe(false)
    e.finish(coder, true)
    expect(e.r().retained).toEqual(['f1', 'f2'])
    e.acquire(auditor)
    e.audit('Passed')
    expect(isFinal(e.r())).toBe(true)
  })
  it('keeps an independent audit even after a partially completed chart changes hands', () => {
    const e = episode(c)
    e.acquire(manager)
    e.decide(c.findings[0], manager)
    e.send(manager, { type: 'pend', chart, reason: 'Return the rest to the owner.' })
    e.acquire()
    e.finish()
    e.acquire(manager)
    expect(() => e.audit('Passed', [], manager)).toThrow(/independent/)
    e.send(manager, { type: 'release', chart })
    e.acquire(auditor)
    e.audit('Passed')
  })
  it('enforces locks on outreach, appointments and follow-up even for managers', () => {
    const noVisit = baseCharts[1],
      chart = noVisit.id,
      e = episode(noVisit)
    e.acquire()
    expect(() => e.send(manager, { type: 'outreach', chart })).toThrow(/open/)
    expect(() =>
      e.send(manager, { type: 'schedule', appointments: [{ memberId: noVisit.memberId, date: '2026-12-30' }] }),
    ).toThrow(/open/)
    e.send(coder, { type: 'outreach', chart })
    const task = e.state().tasks[0].id
    expect(() =>
      e.send(manager, { type: 'followup', chart, task, step: 'Cancelled', text: 'Recheck schedule.' }),
    ).toThrow(/open/)
    e.send(manager, { type: 'override', chart, reason: 'Planned coverage change.' })
    expect(() => e.decide(noVisit.findings[0])).toThrow(/lock/)
    e.send(manager, { type: 'followup', chart, task, step: 'Cancelled', text: 'Recheck schedule.' })
  })
})

describe('Clinical chronology and consistency', () => {
  it.each(records)('$id · $name · reconcile objective results with narrative sources', (c) => {
    const lab = c.documents.find((d) => d.kind === 'Labs')!
    const lines = lab.sections.flatMap((section) => section.lines)
    const values = (test: string) =>
      lines
        .find((l) => l.text.startsWith(test + ' ('))!
        .text.split(' | ')
        .slice(1, -1)
        .map((v) => parseFloat(v))
    const gfr = values('eGFR')
    const scr = values('Creatinine')
    const female = c.sex === 'F'
    for (const [n, creatinine] of scr.entries()) {
      const ratio = creatinine / (female ? 0.7 : 0.9)
      const age = ageAt(c.dob, dayOffset(lab.date, -90 * n))
      const paired =
        142 *
        Math.min(ratio, 1) ** (female ? -0.241 : -0.302) *
        Math.max(ratio, 1) ** -1.2 *
        0.9938 ** age *
        (female ? 1.012 : 1)
      expect(Math.abs(Math.round(paired) - gfr[n])).toBeLessThanOrEqual(1)
    }
    for (const doc of c.documents) {
      expect(doc.date <= c.received).toBe(true)
      for (const s of doc.sections)
        for (const l of s.lines) {
          expect(l.text).not.toMatch(/\{\w+\}|undefined|\bNaN\b/)
          if (s.columns) expect(l.text.split(' | ').length).toBe(s.columns.length)
          if (l.excerpt) expect(l.text).toContain(l.excerpt)
          if (s.title !== 'Assessment & plan') continue
          const a1c = l.text.match(/(?:A1c|goal at).*?(\d\.\d)%/)
          if (a1c) {
            const current = values('Hemoglobin A1c')
            expect(Number(a1c[1])).toBe(current[0])
            expect(values('Est. average glucose')).toEqual(current.map((v) => Math.round(28.7 * v - 46.7)))
            expect(lab.date <= doc.date).toBe(true)
          }
          const kidney = l.text.match(/(?:eGFR |estimated GFR of )(\d+)/)
          if (kidney && doc.date >= lab.date) expect(Number(kidney[1])).toBe(gfr[0])
          const bmi = l.text.match(/BMI (?:remains )?(\d+\.\d)/)
          if (bmi) expect(bmi[1]).toBe(c.documents[0].encounter?.vitals?.[3])
          const phq = l.text.match(/PHQ-9 (?:today |score )?(\d+)/)
          if (phq) expect(lines.some((l) => l.text.includes('PHQ-9 | Total ' + phq[1] + ' of 27'))).toBe(true)
        }
    }
    const [systolic, pulse, oxygen, bmi] = c.documents[0].encounter!.vitals!
    const vitals = c.documents.find((d) => d.kind === 'Vitals')!.sections.flatMap((s) => s.lines)
    for (const [id, reading] of [
      ['bp', systolic],
      ['pulse', pulse],
      ['sat', String(parseInt(oxygen))],
      ['mass', bmi],
    ]) {
      const actual = vitals.find((l) => l.id === id)!.text.split(' | ')[1]
      expect(actual).toBe(reading)
    }
  })
})
