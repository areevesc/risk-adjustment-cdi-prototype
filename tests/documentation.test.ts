import { describe, it, expect } from 'vitest'
import { initial, upgrade } from '../src/domain/seed'
import { apply } from '../src/domain/workflow'
import {
  lookup,
  evidence,
  draftQuery,
  exportable,
  claimSupport,
  blocked,
  decisionLabel,
  routeLabel,
  allCharts,
} from '../src/domain/review'
import {
  workItem,
  reviewCandidates,
  phaseAvailable,
  queryIssue,
  serviceHold,
  canManageTask,
  hasIndicators,
  taskTiming,
} from '../src/domain/documentation'
import { profiles, type Timing, type Staff } from '../src/domain/types'
import { diagnosisTerms, selectableCode } from '../src/domain/terminology'
import { type Command } from '../src/domain/validation'
import { scoreReview } from '../src/domain/risk'
import { baseCharts, feedCharts } from '../src/fixtures/charts'
import { concurrentCharts } from '../src/fixtures/concurrent'
const [sarah, marcus, , , elena, daniel, , maya] = profiles
const renal = 'active-renal',
  claim = 'chart-2026-0'
function sandbox(chart = renal) {
  let state = initial(),
    now = Date.UTC(2026, 11, 26, 14, 50)
  state.settings.sampleRate = 0
  function send(actor: Staff, action: Command, token = actor.id) {
    state = apply(state, action, { actor, token, now: ++now, random: () => 0.57 })
    return state
  }
  const acquire = (actor: Staff, timing?: Timing, token = actor.id) =>
    send(actor, { type: 'acquire', chart, timing }, token)
  const release = (actor: Staff) => send(actor, { type: 'release', chart })
  const open = (timing: Timing, finding = 'f0') => {
    acquire(maya, timing)
    const c = lookup(state, chart)
    send(maya, {
      type: 'screenCdi',
      chart,
      timing,
      finding,
      result: 'Prepare',
      reason: 'Reviewed the relevant documentation for conflicting information.',
      text: draftQuery(
        c,
        c.findings.find((f) => f.id === finding)!,
        timing,
      ),
    })
    return state.tasks[0]
  }
  return {
    chart,
    send,
    acquire,
    release,
    open,
    get s() {
      return state
    },
    get r() {
      return state.reviews[chart]
    },
    get c() {
      return lookup(state, chart)
    },
  }
}
describe('Role and timing boundaries', () => {
  it('restores a prior demo once and retains signed work and real accounts', () => {
    const s = initial()
    s.users = s.users
      .filter((x) => x.id !== 'maya')
      .map((x) => (x.id === 'marcus' ? { ...x, role: 'CDI Coder' } : x))
    s.users.push({ name: 'Fictional Reviewer', id: 'teamA', role: 'Auditor' })
    for (const c of concurrentCharts) delete s.reviews[c.id]
    const prior = structuredClone(s.reviews['chart-2026-42'])
    const fixed = structuredClone(upgrade(s))
    expect(fixed.users.find((u) => u.id === 'marcus')?.role).toBe('Risk Adjustment Coder')
    expect(fixed.users.find((u) => u.id === 'maya')?.role).toBe('CDI Specialist')
    expect(fixed.users.find((u) => u.id === 'teamA')?.role).toBe('Auditor')
    expect(fixed.reviews[renal].owner).toBe('marcus')
    expect(fixed.reviews['chart-2026-42']).toEqual(prior)
    expect(upgrade(s)).toEqual(fixed)
  })
  it('CDI cannot take a coding lock and a dual user cannot bill under a CDI lock', () => {
    const h = sandbox(claim)
    expect(() => h.acquire(maya)).toThrow()
    expect(() => h.acquire(marcus, 'Pre-visit')).toThrow()
    expect(() => h.acquire(elena, 'Pre-visit')).toThrow()
    h.acquire(sarah, 'Pre-visit')
    expect(() => h.acquire(sarah)).toThrow(/other review/)
    expect(() => h.acquire(sarah, 'Pre-visit', 'second tab')).toThrow(/already/)
    expect(() =>
      h.send(sarah, { type: 'decide', chart: claim, finding: 'f4', action: 'Add to claim', aiShown: false }),
    ).toThrow()
    expect(() => h.send(sarah, { type: 'complete', chart: claim })).toThrow()
    expect(() =>
      h.send(
        sarah,
        { type: 'schedule', appointments: [{ memberId: h.c.memberId, date: '2026-12-29' }] },
        'second tab',
      ),
    ).toThrow()
    h.release(sarah)
    h.acquire(maya, 'Retrospective')
    expect(() => h.acquire(sarah)).toThrow()
    h.release(maya)
    expect(h.r.spent).toBeUndefined()
    expect(h.r.status).toBe('Ready')
    expect(h.r.owner).toBe('sarah')
    h.acquire(sarah)
    expect(() =>
      h.send(sarah, { type: 'finishCdi', chart: claim, note: 'Reviewed.', timing: 'Pre-visit' }),
    ).toThrow()
  })
  it('restricts assignment, scheduling, sign-off and export to the right roles', () => {
    const h = sandbox()
    expect(() => h.send(daniel, { type: 'assign', charts: [renal], owner: maya.id, coverage: false })).toThrow()
    expect(() =>
      h.send(marcus, { type: 'schedule', appointments: [{ memberId: h.c.memberId, date: '2026-12-29' }] }),
    ).toThrow()
    expect(() =>
      h.send(maya, { type: 'schedule', appointments: [{ memberId: h.c.memberId, date: '2026-12-29' }] }),
    ).toThrow()
    expect(() => h.send(maya, { type: 'sample', charts: [renal], auditor: elena.id, count: 1 })).toThrow()
    expect(() => h.send(maya, { type: 'settings', sampleRate: 10, ai: true })).toThrow()
    expect(() => h.acquire(maya, 'Retrospective')).toThrow()
    expect(() => h.acquire(maya, 'Pre-visit')).toThrow()
  })
  it('requires a review for the correct encounter and separates historical indicators from active diagnoses', () => {
    const s = initial()
    for (const c of allCharts(s)) {
      const r = s.reviews[c.id]
      expect(phaseAvailable(c, r, 'Concurrent')).toBe(!!c.concurrent)
      expect(phaseAvailable(c, r, 'Retrospective')).toBe(!c.concurrent)
      expect(phaseAvailable(c, r, 'Pre-visit')).toBe(!c.concurrent && c.year === 2026 && !!c.nextVisit)
      for (const f of reviewCandidates(s, c, 'Pre-visit')) {
        expect(f.acute).toBeFalsy()
        expect(hasIndicators(c, f, 'Pre-visit')).toBe(true)
      }
      for (const f of reviewCandidates(s, c, c.concurrent ? 'Concurrent' : 'Retrospective'))
        expect(f.bucket).not.toBe('cdi')
    }
  })
  it('links two dated sources, supports a neutral reminder and preserves the original claim', () => {
    const h = sandbox(claim),
      historical = h.c.findings[6],
      prior = structuredClone(h.r)
    expect(evidence(h.c, historical).map((x) => x.doc.date)).toEqual(['2025-12-14', '2026-12-14', '2025-12-20'])
    const t = h.open('Pre-visit', 'f6')
    expect(t.date).toBe('2026-12-29')
    expect(t.body).toMatch(/furosemide/)
    expect(t.body).toMatch(/absent, resolved or cannot be determined/)
    expect(t.body).not.toMatch(/I50|HCC|RAF|ICD|please confirm/i)
    expect(serviceHold(h.s, h.c)).toBeUndefined()
    expect(() =>
      h.send(maya, { type: 'finishCdi', chart: claim, timing: 'Pre-visit', note: 'Review done.' }),
    ).toThrow(/draft/)
    h.send(maya, { type: 'followup', task: t.id, chart: claim, step: 'Queued', text: t.body })
    h.send(maya, {
      type: 'finishCdi',
      chart: claim,
      timing: 'Pre-visit',
      note: 'Reconcile at the appointment.',
    })
    expect(h.r).toMatchObject(prior)
    expect(h.r.lock).toBeUndefined()
    expect(h.r.documented?.['Pre-visit']?.by).toBe(maya.id)
    expect(h.s.tasks[0].response).toBeUndefined()
    expect(exportable(h.s, 2026).filter((x) => x.c.id === claim)).toEqual([])
    expect(scoreReview(h.c, h.r, h.s.tasks).current.total).toEqual(scoreReview(h.c, prior).current.total)
    expect(() =>
      h.send(marcus, { type: 'followup', task: t.id, chart: claim, step: 'Answered', text: 'Added.' }),
    ).toThrow()
    expect(() => h.send(maya, { type: 'simulateClarification', chart: claim, task: t.id })).toThrow()
    h.acquire(sarah)
    h.send(sarah, {
      type: 'decide',
      chart: claim,
      finding: 'f3',
      action: 'Delete',
      checkedCalendarYear: true,
      comment: 'Resolution documented in signed note and calendar year checked.',
      aiShown: true,
    })
    for (const finding of ['f4', 'f5'])
      h.send(sarah, { type: 'decide', chart: claim, finding, action: 'Add to claim', aiShown: true })
    h.send(sarah, { type: 'decide', chart: claim, finding: 'f6', action: 'Yes', aiShown: true })
    h.send(sarah, { type: 'complete', chart: claim })
    expect(h.s.tasks.filter((t) => t.chart === claim)).toHaveLength(1)
    expect(
      exportable(h.s, 2026)
        .filter((x) => x.c.id === claim)
        .map((x) => x.f.code),
    ).toEqual(['E66.01', 'F33.1', 'Z59.41'])
  })
  it('routes the historical topic to CDI without the coder writing or queuing a clinical question', () => {
    const h = sandbox(claim)
    h.send(daniel, { type: 'assign', charts: [claim], owner: marcus.id, coverage: false })
    h.acquire(marcus)
    for (const action of ['Yes', 'No', 'Change'] as const)
      expect(() =>
        h.send(marcus, { type: 'decide', chart: claim, action, finding: 'f6', aiShown: true }),
      ).toThrow(/CDI/)
    h.send(marcus, {
      type: 'decide',
      chart: claim,
      finding: 'f3',
      action: 'Delete',
      checkedCalendarYear: true,
      comment: 'Signed status reviewed.',
      aiShown: true,
    })
    for (const finding of ['f4', 'f5'])
      h.send(marcus, { type: 'decide', chart: claim, finding, action: 'Add to claim', aiShown: true })
    h.send(marcus, {
      type: 'decide',
      chart: claim,
      finding: 'f6',
      action: 'Send to prospective',
      aiShown: true,
    })
    expect(h.r.decisions.f6.aiShown).toBe(false)
    expect(routeLabel(h.s, h.c, h.r.decisions.f6, h.c.findings[6])).toContain('CDI review')
    h.send(marcus, { type: 'complete', chart: claim })
    expect(h.s.tasks[0]).toMatchObject({
      type: 'CDI review',
      status: 'Open',
      owner: maya.id,
      requestedBy: marcus.id,
      timing: 'Pre-visit',
    })
    expect(h.s.tasks[0].body).toBeUndefined()
    const t = h.s.tasks[0]
    expect(canManageTask(h.s, t, marcus)).toBe(false)
    expect(() =>
      h.send(maya, { type: 'followup', chart: claim, task: t.id, step: 'Closed', text: 'Done.' }),
    ).toThrow()
    h.acquire(maya, 'Pre-visit')
    h.send(maya, {
      type: 'screenCdi',
      chart: claim,
      finding: 'f6',
      timing: 'Pre-visit',
      result: 'Dismiss',
      reason: 'No additional question needed.',
    })
    expect(h.r.status).toBe('Completed')
    expect(workItem(h.s, h.c, h.c.findings[6], 'Pre-visit')?.screened?.by).toBe('maya')
    expect(h.s.tasks.filter((x) => x.chart === claim)).toHaveLength(1)
  })
  it('pends a signed retrospective encounter for CDI without moving the question to a future visit', () => {
    const h = sandbox(claim)
    h.acquire(sarah)
    h.send(sarah, {
      type: 'requestCdi',
      chart: claim,
      finding: 'f4',
      reason: 'Check the active problem against the signed plan.',
    })
    const t = h.s.tasks[0]
    expect(t).toMatchObject({
      timing: 'Retrospective',
      date: '2026-12-14',
      owner: maya.id,
      requestedBy: sarah.id,
    })
    h.send(maya, { type: 'schedule', appointments: [{ memberId: h.c.memberId, date: '2027-01-12' }] })
    expect(h.s.tasks[0].date).toBe('2026-12-14')
    h.acquire(maya, 'Retrospective')
    h.send(maya, {
      type: 'screenCdi',
      chart: claim,
      timing: 'Retrospective',
      finding: 'f4',
      result: 'Dismiss',
      reason: 'The active diagnosis and treatment plan are both explicit in the assessment.',
    })
    h.send(maya, { type: 'finishCdi', chart: claim, timing: 'Retrospective', note: 'No query needed.' })
    expect(serviceHold(h.s, h.c)).toBeUndefined()
    expect(h.r.owner).toBe(sarah.id)
    expect(h.r.decisions).toEqual({})
    h.acquire(sarah)
    h.send(sarah, { type: 'decide', chart: claim, finding: 'f4', action: 'Add to claim', aiShown: false })
    expect(h.r.decisions.f4.by).toBe(sarah.id)
  })
})
describe('Concurrent documentation and coding', () => {
  it('only permits stage assignment after a signed provider clarification and human review', () => {
    const h = sandbox()
    const old = h.c,
      diagnosis = old.findings[0]
    expect(diagnosis).toMatchObject({ code: '', label: 'Chronic kidney disease · Stage discrepancy' })
    expect(JSON.stringify(old)).not.toContain('N18.32')
    expect(claimSupport(old, diagnosis)).toBe(false)
    expect(blocked(old, diagnosis, 'Add to claim')).toMatch(/conflicting/)
    const code: Command = {
      type: 'decide',
      chart: renal,
      finding: 'f0',
      action: 'Add to claim',
      aiShown: false,
    }
    h.acquire(marcus)
    expect(() => h.send(marcus, code)).toThrow()
    h.send(marcus, { type: 'requestCdi', chart: renal, finding: 'f0', reason: 'Note says both 3a and 3b.' })
    expect(h.r.status).toBe('Pended')
    expect(h.r.lock).toBeUndefined()
    expect(taskTiming(h.s.tasks[0])).toBe('Concurrent')
    expect(serviceHold(h.s, old)).toBeTruthy()
    const t = h.open('Concurrent')
    expect(t.body).toMatch(/3a.*3b/)
    expect(t.body).not.toContain('N18.32')
    const response: Command = { type: 'simulateClarification', chart: renal, task: t.id }
    expect(() => h.send(maya, response)).toThrow()
    for (const text of [
      'Please confirm CKD stage 3b for this visit.',
      'Improve RAF. Can we add CKD?',
      'Please document N18.32 for today.',
    ]) {
      expect(() => h.send(maya, { type: 'followup', task: t.id, chart: renal, step: 'Queued', text })).toThrow()
    }
    h.send(maya, { type: 'followup', task: t.id, chart: renal, step: 'Queued', text: t.body })
    expect(() =>
      h.send(maya, { type: 'followup', task: t.id, chart: renal, step: 'Answered', text: 'It is stage 3b.' }),
    ).toThrow(/signed/)
    h.release(maya)
    expect(() => h.send(marcus, response)).toThrow()
    expect(() => h.send(daniel, response)).toThrow()
    expect(canManageTask(h.s, t, daniel)).toBe(false)
    expect(JSON.stringify(h.s.events.filter((x) => x.chart === renal))).not.toContain('N18.32')
    h.send(maya, response)
    expect(h.c.findings[0]).toMatchObject({ code: 'N18.32', label: 'Chronic kidney disease, stage 3b' })
    expect(h.c.documents[0]).toMatchObject({
      author: 'Naomi Brooks, MD',
      title: 'Signed addendum',
      eligibility: { signed: true },
    })
    expect(h.c.documents.slice(1)).toEqual(old.documents)
    expect(claimSupport(h.c, h.c.findings[0])).toBe(true)
    expect(h.r.decisions).toEqual({})
    expect(() => h.acquire(marcus)).toThrow(/CDI/)
    expect(() => h.acquire(daniel)).toThrow(/CDI/)
    expect(h.r.lock).toBeUndefined()
    expect(() => h.send(marcus, code)).toThrow(/lock/)
    h.send(maya, { type: 'followup', chart: renal, task: t.id, step: 'Closed' })
    h.acquire(marcus)
    h.send(marcus, code)
    h.send(marcus, { type: 'complete', chart: renal })
    expect(h.r.decisions.f0.by).toBe(marcus.id)
    expect(decisionLabel(h.c.findings[0], h.r.decisions.f0.action)).toBe('Assign code')
    expect(exportable(h.s, 2026).some((x) => x.c.id === renal)).toBe(false)
    const score = scoreReview(h.c, h.r)
    expect(score.current.total).toBe(score.original.total)
    expect(score.open).toBe(0)
  })
  for (const c of concurrentCharts.slice(1))
    it('codes a signed visit without producing adjustments for ' + c.name, () => {
      const h = sandbox(c.id)
      h.acquire(sarah)
      h.send(sarah, { type: 'decide', chart: c.id, finding: 'f0', action: 'Add to claim', aiShown: true })
      h.send(sarah, { type: 'complete', chart: c.id })
      expect(h.r.status).toBe('Completed')
      expect(exportable(h.s, 2026).some((x) => x.c.id === c.id)).toBe(false)
    })
})
describe('Date-specific terminology and clinical wording', () => {
  it('has exact titles and avoids umbrella terms in the featured chart', () => {
    const c = baseCharts[0]
    expect(c.findings.map((f) => f.label)).toEqual([
      'Type 2 diabetes mellitus with hyperglycemia',
      'Paroxysmal atrial fibrillation',
      'Chronic obstructive pulmonary disease, unspecified',
      'Morbid (severe) obesity due to excess calories',
      'Major depressive disorder, recurrent, moderate',
      'Food insecurity',
      'Chronic diastolic (congestive) heart failure',
    ])
    expect(JSON.stringify(c)).not.toMatch(/chronic lung disease/i)
    expect(selectableCode('G35', '2025-09-30')).toBe(true)
    expect(selectableCode('G35', '2025-10-01')).toBe(false)
    expect(selectableCode('I42.0', '2026-10-01')).toBe(false)
  })
  it('finds exact clinical terminology and common abbreviations without relabeling a source', () => {
    for (const [code, term] of [
      ['J44.9', 'COPD'],
      ['E11.65', 'T2DM'],
      ['F33.1', 'MDD'],
      ['I48.0', 'PAF'],
      ['I50.32', 'CHF'],
    ]) {
      const f = baseCharts[0].findings.find((f) => f.code === code)!
      expect(diagnosisTerms(f.code, f.label)).toContain(term)
      expect(diagnosisTerms(f.code, f.label)).toContain(f.label)
      expect(diagnosisTerms(f.code, f.label)).toContain(code.replace('.', ''))
    }
    expect(diagnosisTerms('', 'Chronic kidney disease · Stage discrepancy')).not.toContain('3b')
  })
  it('tests every dated clinical draft for billing and leading language', () => {
    const failures: string[] = []
    for (const c of [...baseCharts, ...feedCharts, ...concurrentCharts])
      for (const f of c.findings) {
        const timing = f.bucket === 'cdi' ? 'Pre-visit' : c.concurrent ? 'Concurrent' : 'Retrospective'
        if (!hasIndicators(c, f, timing)) continue
        const body = draftQuery(c, f, timing),
          issue = queryIssue(body)
        if (issue) failures.push([c.id, f.code, issue, body.slice(0, 280)].join(' '))
      }
    expect(failures.slice(0, 3)).toEqual([])
  })
})
