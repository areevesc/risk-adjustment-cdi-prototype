import { describe, test, expect } from 'vitest'
import { initial, emptyReview } from '../src/domain/seed'
import { profiles, type Staff, flagTypes } from '../src/domain/types'
import { apply, leaseMs } from '../src/domain/workflow'
import { derived, blocked, exportable, claimSupport, suggested } from '../src/domain/review'
import { renderBatch } from '../src/domain/exports'
import { packet, type Command } from '../src/domain/validation'
import { baseCharts, feedCharts } from '../src/fixtures/charts'
const [sarah, marcus, , , auditor, manager, admin] = profiles
const ref = baseCharts[0].id
function harness(i = 0) {
  const c = baseCharts[i],
    chart = c.id
  let state = initial(),
    actor = sarah,
    token = 'A',
    now = Date.UTC(2026, 11, 26, 16)
  state.settings.sampleRate = 0
  function send(action: Command) {
    state = apply(state, action, { actor, token, now: now++, random: () => 0.37 })
    return state
  }
  function decide(
    finding: string,
    action: Extract<Command, { type: 'decide' }>['action'],
    args: Partial<Extract<Command, { type: 'decide' }>> = {},
  ) {
    send({ type: 'decide', chart, finding, action, aiShown: true, ...args })
  }
  function finish() {
    for (const f of c.findings) {
      if (derived(c, state.reviews[chart], 3)[f.id]) continue
      const action = suggested(f, c)!
      decide(f.id, action, {
        ...(action === 'Delete'
          ? { comment: 'Reviewed all claims', checkedCalendarYear: true }
          : action === 'Disagree'
            ? { reason: 'Condition resolved' as const }
            : {}),
      })
    }
    send({ type: 'complete', chart })
  }
  return {
    c,
    chart,
    send,
    decide,
    finish,
    acquire: () => send({ type: 'acquire', chart }),
    use: (who: Staff, session = who.id) => {
      actor = who
      token = session
    },
    advance: (n: number) => {
      now += n
    },
    get s() {
      return state
    },
    get r() {
      return state.reviews[chart]
    },
  }
}
describe('Review lease and assignments', () => {
  test('a reviewer needs a lease and only the owner can update or release', () => {
    const h = harness()
    expect(() => h.decide('f0', 'Validate')).toThrow(/lock/)
    h.acquire()
    const before = h.r.lock!.expires
    h.advance(10_000)
    h.send({ type: 'renew', chart: ref })
    expect(h.r.lock!.expires).toBeGreaterThan(before)
    h.use(manager)
    expect(() => h.acquire()).toThrow(/already/)
    h.send({ type: 'release', chart: ref })
    expect(h.r.lock?.by).toBe('sarah')
    h.advance(leaseMs + 1)
    h.acquire()
    expect(h.r.lock?.by).toBe(manager.id)
    h.use(sarah, 'A')
    expect(() => h.decide('f0', 'Validate')).toThrow(/lock/)
  })
  test('coverage is temporary, explicit and blocked by an active lock', () => {
    const h = harness()
    h.use(marcus)
    expect(() => h.acquire()).toThrow()
    expect(() => h.send({ type: 'assign', charts: [ref], owner: marcus.id })).toThrow()
    h.send({ type: 'assign', charts: [ref], owner: marcus.id, coverage: true })
    h.acquire()
    expect(h.r.owner).toBe(sarah.id)
    expect(h.r.cover).toBe(marcus.id)
    h.use(manager)
    expect(() => h.send({ type: 'assign', charts: [ref], owner: manager.id })).toThrow(/open/)
    h.send({ type: 'override', chart: ref, reason: 'Inactive workstation' })
    h.send({ type: 'endCoverage', chart: ref })
    expect(h.r.cover).toBeUndefined()
    expect(h.r.owner).toBe('sarah')
  })
  test('expiry stops time accounting and stale decisions cannot be written', () => {
    const h = harness()
    h.acquire()
    h.advance(500_000)
    expect(() => h.decide('f0', 'Validate')).toThrow()
    h.acquire()
    expect(h.r.spent).toBe(120)
    h.send({ type: 'release', chart: ref })
    expect(h.r.lock).toBeUndefined()
  })
  test('a batch assignment validates every chart and rolls back on failure', () => {
    const h = harness()
    h.use(manager)
    expect(() => h.send({ type: 'assign', owner: marcus.id, charts: [ref, baseCharts[40].id] })).toThrow()
    expect(h.r.owner).toBe('sarah')
  })
})
describe('Coding policy and downstream tasks', () => {
  test('no incomplete completion, and decisions survive pending and resume', () => {
    const h = harness()
    h.acquire()
    expect(() => h.send({ type: 'complete', chart: ref })).toThrow(/unresolved/)
    h.decide('f0', 'Validate')
    h.send({ type: 'pend', chart: ref, reason: 'Check details' })
    expect(h.r.status).toBe('Pended')
    expect(h.r.lock).toBeUndefined()
    h.acquire()
    expect(h.r.decisions.f0.action).toBe('Validate')
    h.finish()
    expect(h.r.status).toBe('Completed')
    expect(exportable(h.s, 2026).filter((m) => m.c.id === ref)).toHaveLength(3)
    expect(h.s.tasks.filter((t) => t.chart === ref && t.type === 'Provider query')).toHaveLength(1)
    expect(() => h.acquire()).toThrow()
  })
  test('same HCC prevents deletion, and the third validation resolves the remaining codes', () => {
    const h = harness(8)
    const del = h.c.findings.find((f) => f.bucket === 'delete')!
    expect(blocked(h.c, del, 'Delete')).toMatch(/support/)
    h.acquire()
    h.decide('f0', 'Validate')
    h.decide('f1', 'Validate')
    expect(derived(h.c, h.r, 3).f3).toBeUndefined()
    h.decide('f2', 'Validate')
    expect(derived(h.c, h.r, 3).f3.automatic).toMatch(/3 times/)
    expect(derived(h.c, h.r, 3)[del.id].automatic).toBeTruthy()
    h.send({ type: 'undo', chart: h.chart, finding: 'f2' })
    expect(derived(h.c, h.r, 3).f3).toBeUndefined()
  })
  test('a higher CKD category suppresses the lower category and undo reverses that', () => {
    const h = harness(10)
    h.use(manager)
    h.acquire()
    h.decide('f0', 'Validate')
    expect(derived(h.c, h.r, 3).f2.automatic).toContain('HCC 327')
    h.send({ type: 'undo', chart: h.chart, finding: 'f0' })
    expect(derived(h.c, h.r, 3).f2).toBeUndefined()
  })
  test('same-HCC additions are suppressed without creating a duplicate export', () => {
    const h = harness(41)
    const [x, y] = h.c.findings.filter((f) => f.bucket === 'add')
    const r = emptyReview()
    r.decisions[x.id] = { action: 'Add to claim', at: '', by: 'sarah', aiShown: true }
    expect(derived(h.c, r, 3)[y.id].automatic).toContain('Already added')
    expect(h.r.decisions[y.id]).toBeUndefined()
  })
  test('change requires a different mapped code and justification', () => {
    const h = harness()
    h.acquire()
    expect(() => h.decide('f6', 'Change', { code: 'I10', comment: 'Review history' })).toThrow(/mapped/)
    expect(() => h.decide('f6', 'Change', { code: 'I50.22' })).toThrow(/Explain/)
    h.decide('f6', 'Change', { code: 'I50.22', comment: 'Check the prior classification.' })
    h.finish()
    expect(h.s.tasks.filter((t) => t.chart === ref)[0].code).toBe('I50.22')
    expect(h.s.tasks.filter((t) => t.chart === ref)[0].body).not.toContain('I50.22')
  })
  test('reviewers cannot use invalid CPT, provider, service channel or signature as sole support', () => {
    for (const i of [12, 16, 22, 34]) {
      const h = harness(i),
        f = h.c.findings.find((f) => f.bucket === 'add')!
      h.use(manager)
      h.acquire()
      if (h.r.status === 'In audit') {
        const audit = h.s.audits.find((a) => a.chart === h.chart && !a.result)!
        h.send({
          type: 'audit',
          chart: h.chart,
          audit: audit.id,
          result: 'Resolved',
          feedback: 'Review with the coder.',
          findings: [],
        })
        h.acquire()
      }
      expect(claimSupport(h.c, f)).toBe(false)
      expect(() => h.decide(f.id, 'Add to claim')).toThrow(/signed/)
    }
  })
  test('no prospective carryforward on last-year claims or on acute conditions', () => {
    for (const i of [64, 11]) {
      const h = harness(i)
      h.use(manager)
      h.acquire()
      expect(() => h.decide('f0', 'Send to prospective')).toThrow()
    }
  })
  test('disagreement with a conflict creates a neutral query, sends no text containing payment terms', () => {
    const h = harness()
    h.acquire()
    expect(() => h.decide('f4', 'Disagree')).toThrow(/reason/)
    h.decide('f4', 'Disagree', { reason: 'Conflicting evidence' })
    h.decide('f5', 'Disagree', { reason: 'Condition resolved' })
    h.decide('f6', 'No')
    h.finish()
    const tasks = h.s.tasks.filter((t) => t.chart === ref)
    expect(tasks).toHaveLength(1)
    const task = tasks[0],
      base = { type: 'followup' as const, task: task.id, chart: ref }
    expect(task.body).toContain('independent assessment')
    expect(() => h.send({ ...base, step: 'Queued', text: 'This will increase the RAF score.' })).toThrow(
      /payment/,
    )
    h.send({ ...base, step: 'Queued', text: task.body })
    expect(() => h.send({ ...base, step: 'Closed' })).toThrow(/response/)
    h.send({ ...base, step: 'Answered', text: 'No active condition.' })
    h.send({ ...base, step: 'Closed' })
    expect(h.s.tasks.find((t) => t.id === task.id)).toMatchObject({
      status: 'Closed',
      response: 'No active condition.',
    })
  })
  test('no appointment creates a hold that converts to a query when scheduled', () => {
    const h = harness(3)
    h.acquire()
    h.finish()
    expect(h.s.tasks.some((t) => t.chart === h.chart && t.type === 'Prospective review')).toBe(true)
    h.send({ type: 'schedule', appointments: [{ memberId: h.c.memberId, date: '2027-01-14' }] })
    const tasks = h.s.tasks.filter((t) => t.chart === h.chart)
    expect(tasks.find((t) => t.type === 'Scheduling outreach')?.status).toBe('Closed')
    expect(tasks.find((t) => t.type === 'Provider query')).toMatchObject({
      status: 'Draft',
      date: '2027-01-14',
    })
    expect(tasks.some((t) => t.type === 'Prospective review')).toBe(false)
  })
})
describe('Quality gates and exports', () => {
  test('disagreement routes Other to audit and resumes after resolution', () => {
    const h = harness()
    h.acquire()
    expect(() => h.decide('f4', 'Disagree', { reason: 'Other' })).toThrow(/Explain/)
    h.decide('f4', 'Disagree', { reason: 'Other', comment: 'Check coding policy on this note.' })
    expect(h.r.status).toBe('In audit')
    const a = h.s.audits[0]
    expect(a.source).toBe('Disagreement')
    h.use(auditor)
    h.acquire()
    h.send({
      type: 'audit',
      audit: a.id,
      chart: ref,
      result: 'Resolved',
      feedback: 'Confirmed. Keep decision.',
      findings: [],
    })
    h.use(sarah)
    h.acquire()
    h.finish()
    expect(h.r.status).toBe('Completed')
  })
  test('specific documentation flags go to an auditor or manager', () => {
    for (const reason of flagTypes) {
      const h = harness()
      h.acquire()
      h.send({ type: 'flag', chart: ref, doc: 'd0', reason, comment: 'Please review source.', to: 'Manager' })
      expect(h.s.audits[0].assigned).toBe(manager.id)
      expect(h.s.tasks[0].owner).toBe(manager.id)
      expect(h.r.status).toBe('In audit')
      expect(h.r.lock).toBeUndefined()
    }
  })
  test('sample is unique, preserved on return, held from export and can be corrected', () => {
    const h = harness()
    h.acquire()
    h.finish()
    h.use(auditor)
    h.send({ type: 'sample', charts: [ref], count: 1, auditor: auditor.id })
    expect(exportable(h.s, 2026).some((m) => m.c.id === ref)).toBe(false)
    const a = h.s.audits[0]
    h.acquire()
    h.send({
      type: 'audit',
      audit: a.id,
      chart: ref,
      result: 'Returned',
      feedback: 'Check the assessment.',
      findings: ['f4'],
    })
    expect(h.r.status).toBe('Returned')
    expect(h.r.decisions.f4).toBeUndefined()
    expect(h.s.audits[0].prior?.f4.action).toBe('Add to claim')
    expect(h.s.tasks.filter((t) => t.chart === ref).every((t) => t.status === 'Cancelled')).toBe(true)
    h.use(sarah)
    h.acquire()
    h.decide('f4', 'Disagree', { reason: 'Condition resolved' })
    h.finish()
    expect(h.r.status).toBe('In audit')
    expect(h.s.audits[0]).toMatchObject({ source: 'Correction review', assigned: auditor.id })
    expect(exportable(h.s, 2026).some((m) => m.c.id === ref)).toBe(false)
    h.use(auditor)
    h.acquire()
    h.send({
      type: 'audit',
      audit: h.s.audits[0].id,
      chart: ref,
      result: 'Passed',
      feedback: 'Rechecked the revised finding against the signed encounter.',
      findings: [],
    })
    expect(h.r.status).toBe('Audited')
    expect(h.r.recheck).toBeUndefined()
    expect(exportable(h.s, 2026).some((m) => m.c.id === ref)).toBe(true)
  })
  test('a manager cannot pass their own completed review', () => {
    const h = harness()
    h.use(manager)
    h.acquire()
    expect(() => h.decide('f6', 'Yes')).toThrow(/Refer/)
    h.decide('f6', 'Send to prospective')
    h.finish()
    expect(h.s.tasks.find((t) => t.chart === ref)?.type).toBe('CDI review')
    h.send({ type: 'startAudit', chart: ref, reason: 'Manual audit' })
    h.acquire()
    const accept = {
      type: 'audit' as const,
      chart: ref,
      audit: h.s.audits[0].id,
      result: 'Passed' as const,
      feedback: 'Verified decisions.',
      findings: [],
    }
    expect(() => h.send(accept)).toThrow(/independent/)
    h.send({ type: 'release', chart: ref })
    h.use(auditor)
    h.acquire()
    h.send(accept)
    expect(h.r.status).toBe('Audited')
  })
  test('automatic sampling gates exports on completion', () => {
    const h = harness()
    h.use(admin)
    h.send({ type: 'settings', sampleRate: 100, ai: false })
    h.use(sarah)
    h.acquire()
    h.finish()
    expect(h.s.audits[0].source).toBe('Random sample')
    expect(h.r.status).toBe('In audit')
    expect(h.r.decisions.f0.aiShown).toBe(false)
  })
  test('batch download is reproducible, synthetic, separated by payer and committed once', () => {
    const h = harness()
    const rows = exportable(h.s, 2026),
      m = rows.find((m) => m.kind === 'Deletions')!
    const cmd = { type: 'batch' as const, keys: [m.key], payer: m.c.payer, year: 2026, kind: m.kind }
    expect(() => h.send(cmd)).toThrow()
    h.use(manager)
    expect(() => h.send({ ...cmd, payer: 'Different plan' })).toThrow()
    h.send(cmd)
    const batch = h.s.batches[0]
    const file = renderBatch(h.s, batch, rows)
    expect(file).toContain('DEMO_ONLY')
    expect(file).toContain('CRR_DELETE')
    expect(file).toContain(m.f.claim?.id!)
    expect(file).toEqual(renderBatch(h.s, batch, exportable(h.s, 2026)))
    expect(() => h.send(cmd)).toThrow()
    expect(() => h.send({ type: 'startAudit', chart: m.c.id, reason: 'Review' })).toThrow(/exported/)
  })
  test('ingest requires a manager, is atomic, and reset is restricted to admins', () => {
    const h = harness(),
      action = { type: 'ingest' as const, source: 'Feed' as const, packet: packet(feedCharts) }
    expect(() => h.send(action)).toThrow()
    h.use(manager)
    expect(() => h.send({ ...action, packet: packet([feedCharts[0], baseCharts[0]]) })).toThrow(/Duplicate/)
    expect(h.s.imports).toHaveLength(0)
    h.send(action)
    expect(h.s.imports).toHaveLength(12)
    expect(() => h.send(action)).toThrow(/Duplicate/)
    expect(() => h.send({ type: 'reset' })).toThrow()
    h.use(admin)
    h.send({ type: 'reset' })
    expect(h.s.imports).toHaveLength(0)
    expect(h.s.users).toEqual(profiles)
  })
})
