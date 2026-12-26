import { baseCharts } from '../fixtures/charts'
import { profiles, type State, type Review, type Chart, type Audit, type Task } from './types'
import { draftQuery, suggested, derived } from './review'

export function emptyReview(owner = ''): Review {
  return { owner, status: 'Ready', decisions: {} }
}
export function initial(): State {
  const state: State = {
    revision: 0,
    version: 1,
    users: structuredClone(profiles),
    reviews: {},
    imports: [],
    events: [],
    tasks: [],
    audits: [],
    batches: [],
    settings: { sampleRate: 10, threshold: 3, ai: true },
  }
  const stamp = (c: Chart, hour: number) => c.received + 'T' + String(hour).padStart(2, '0') + ':15:00.000Z'
  function audit(c: Chart, r: Review, source: Audit['source'], reason: string, result?: Audit['result']) {
    const a: Audit = {
      id: 'a-' + c.id,
      chart: c.id,
      opened: stamp(c, 14),
      assigned: 'elena',
      reason,
      source,
      createdBy: r.owner,
      prior: structuredClone(r.decisions),
    }
    if (result) {
      a.by = 'elena'
      a.result = result
      a.closed = stamp(c, 15)
      a.feedback =
        result === 'Returned'
          ? 'Review the signed assessment against the submitted codes. Document why the claim should be kept or changed.'
          : 'The selected evidence and dispositions agree with the source record.'
    }
    state.audits.push(a)
  }
  baseCharts.forEach((c, i) => {
    const mine = i < 6 || i % 4 === 0
    const owner = mine ? 'sarah' : i % 5 === 0 ? '' : profiles[i % 4].id
    const r = emptyReview(owner)
    state.reviews[c.id] = r
    const complete = (i >= 40 && i < 64) || i >= 74
    if (complete || [1, 2, 4, 5, 7, 13, 18, 22, 25, 29, 31, 34, 38, 66, 69].includes(i)) {
      r.owner = owner || 'marcus'
      r.status = complete
        ? 'Completed'
        : [2, 5, 13, 18, 22, 25, 31, 38, 69].includes(i)
          ? 'Pended'
          : 'In progress'
      if (r.status === 'Pended')
        r.note = 'Check the outside documentation and reconcile the remaining claims before sign-off.'
      r.started = stamp(c, 9)
      r.spent = 60 * (4 + (i % 9))
      const chosen = complete ? c.findings : c.findings.slice(0, 1)
      for (const f of chosen) {
        if (derived(c, r, 3)[f.id]) continue
        const action =
          f.bucket === 'cdi' && [41, 47, 54, 62].includes(i)
            ? 'No'
            : f.bucket === 'add' && [50, 60].includes(i)
              ? 'Disagree'
              : suggested(f, c)
        if (!action) continue
        r.decisions[f.id] = {
          action,
          by: r.owner,
          at: stamp(c, 10),
          aiShown: true,
          ...(action === 'Delete'
            ? { comment: 'Reviewed the calendar year. No qualifying documentation supports this claim.' }
            : {}),
          ...(action === 'Disagree'
            ? {
                reason: 'Conflicting evidence',
                comment:
                  'The imported summary differs from the latest assessment. Ask for clarification before making a claim change.',
              }
            : {}),
          ...(action === 'No'
            ? { comment: 'No current supporting information. The historical record was reviewed.' }
            : {}),
        }
      }
    }
    if (complete) {
      r.completedBy = r.owner
      r.completed = stamp(c, 12)
      state.events.push({
        at: r.completed,
        by: r.owner,
        chart: c.id,
        title: 'Review completed',
        detail: c.findings.length + ' decisions recorded.',
      })
      if ([44, 48, 50, 55, 60, 62, 76].includes(i)) {
        r.status = 'Audited'
        audit(c, r, 'Random sample', 'Routine quality sample.', 'Passed')
      }
      if ([45, 49, 74].includes(i)) {
        r.status = 'In audit'
        audit(c, r, 'Random sample', 'Verify the dispositions and supporting evidence.')
      }
      for (const f of c.findings) {
        const d = r.decisions[f.id]
        if (!d || !['Yes', 'Send to prospective', 'Disagree'].includes(d.action) || c.year !== 2026) continue
        const t: Task = {
          id: 'task-' + c.id + '-' + f.id,
          type: c.nextVisit ? 'Provider query' : 'Prospective review',
          summary: f.label,
          chart: c.id,
          finding: f.id,
          code: f.code,
          created: stamp(c, 12),
          owner: r.owner,
          status: 'Open',
          date: c.nextVisit,
        }
        if (c.nextVisit) {
          t.body = draftQuery(c, f)
          t.status = i % 2 === 0 ? 'Draft' : 'Queued'
          if (t.status === 'Queued') t.sentAt = stamp(c, 13)
          if ([43, 60].includes(i)) {
            t.status = i === 60 ? 'Closed' : 'Answered'
            t.sentAt = stamp(c, 13)
            t.response =
              'The current record is insufficient to confirm this condition. I will reassess the symptoms at the next encounter.'
            if (t.status === 'Closed') t.closed = stamp(c, 16)
          }
        }
        state.tasks.push(t)
      }
    }
    if ([16, 21, 33, 68].includes(i)) {
      r.status = 'In audit'
      audit(
        c,
        r,
        'Escalation',
        'Please check the source eligibility and clarify documentation before the coding review continues.',
      )
    }
    if ([23, 27, 36, 71].includes(i)) {
      r.status = 'Returned'
      audit(c, r, 'Manual', 'Documentation review.', 'Returned')
      r.note = state.audits.at(-1)!.feedback
    }
    if ([3, 12, 14, 18, 20].includes(i)) {
      state.tasks.push({
        id: 'outreach-' + c.id,
        chart: c.id,
        owner: r.owner,
        status: 'Open',
        type: 'Scheduling outreach',
        summary: 'No upcoming appointment on file. Coordinate a follow-up visit.',
        created: stamp(c, 11),
      })
    }
  })
  state.events.sort((a, b) => b.at.localeCompare(a.at))
  return state
}
