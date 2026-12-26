import {
  type Audit,
  type Review,
  canCode,
  canDocument,
  canPlan,
  codingOnly,
  codingTiming,
  type State,
  type Context,
  type Task,
  type Chart,
  assignee,
  isFinal,
  canAudit,
  management,
  defaultYear,
  fullName,
  visit,
  dateText,
} from './types'
import {
  derived,
  decisionLabel,
  blocked,
  allCharts,
  lookup,
  findLine,
  currentLock,
  canWork,
  destination,
  draftQuery,
  canCommit,
  mayRetain,
  independent,
  exportable,
} from './review'
import {
  cdiBlocker,
  activeTask,
  canManageTask,
  cdiOwner,
  clinicalTask,
  hasIndicators,
  phaseAvailable,
  phaseDate,
  queryIssue,
  reviewCandidates,
  serviceHold,
  taskTiming,
  workItem,
} from './documentation'
import { selectableCode } from './terminology'
import { taskLabel } from './tasks'
import { renalResponse } from '../fixtures/concurrent'
import { hccs, isHigher } from './risk'
import { initial, emptyReview } from './seed'
import { command, type Command } from './validation'
export const leaseMs = 120000
export const maxBytes = 1_600_000
function requireValue<T>(x: T, error: string): asserts x is NonNullable<T> & {} {
  if (!x) throw Error(error)
}
function check(x: unknown, message: string): asserts x {
  if (!x) throw Error(message)
}
const forbidden = 'This action is not available for your role.'
export const ongoing = activeTask

export function apply(previous: State, input: Command, context: Context): State {
  const result = command.safeParse(input)
  if (!result.success)
    throw Error('Check ' + result.error.issues[0].path.join('.') + ' — ' + result.error.issues[0].message)
  const a = result.data
  const { now, token, random } = context,
    by = context.actor.id
  const at = new Date(now).toISOString()
  const s = structuredClone(previous)
  const actor = s.users.find((u) => u.id === by)
  requireValue(actor, 'Account unavailable.')
  check(!actor.disabled, 'This account is inactive.')
  const manage = management(actor),
    admin = actor.role === 'Administrator',
    auditor = canAudit(actor)
  const coder = canCode(actor) || manage
  s.revision++
  let index = 0
  const uid = () => s.revision + '-' + now + '-' + index++
  function log(title: string, detail = '', chart?: string) {
    s.events.unshift({ by, at, title, detail, chart })
  }
  function user(id: string) {
    const u = s.users.find((u) => u.id === id && !u.disabled)
    requireValue(u, 'Choose an active team member.')
    return u
  }
  function review(id: string) {
    check(Object.hasOwn(s.reviews, id), 'Chart was not found.')
    return s.reviews[id]
  }
  function noLock(r: Review) {
    check(!currentLock(r, now), 'A reviewer has this chart open. Wait until it is released.')
  }
  function closeLock(r: Review) {
    if (r.reviewedAt && !r.lock?.timing && r.status !== 'In audit')
      r.spent =
        (r.spent || 0) +
        Math.max(0, Math.floor((Math.min(r.lock?.expires ?? now, now) - Date.parse(r.reviewedAt)) / 1000))
    delete r.reviewedAt
    delete r.lock
  }
  function findOwner(role: 'Auditor' | 'Manager') {
    return (
      s.users.find((u) => u.role === role && !u.disabled && !u.demo)?.id ||
      (!actor?.demo
        ? s.users.find((u) => !u.demo && !u.disabled && canAudit(u) && u.id !== by)?.id ||
          s.users.find((u) => !u.disabled && !u.demo && management(u))?.id
        : s.users.find((u) => u.role === role && !u.disabled)?.id)
    )
  }
  function startAudit(
    c: Chart,
    r: Review,
    source: Audit['source'],
    reason: string,
    assigned = findOwner('Auditor'),
    focus?: Pick<Audit, 'doc' | 'finding'>,
  ) {
    check(!serviceHold(s, c), 'Resolve the encounter clarification before starting an audit.')
    check(!s.audits.some((x) => x.chart === c.id && !x.result), 'An audit is already open.')
    check(
      !s.batches.some((b) => b.keys.some((k) => k.startsWith(c.id + '/'))),
      'This review was already exported. Review the batch history first.',
    )
    closeLock(r)
    r.status = 'In audit'
    s.audits.unshift({
      id: uid(),
      chart: c.id,
      source,
      reason,
      assigned,
      opened: at,
      createdBy: by,
      prior: structuredClone(r.decisions),
      ...(r.retained?.length ? { retained: [...r.retained] } : {}),
      ...focus,
    })
    log('Sent to audit', source + ' · ' + reason, c.id)
  }
  function makeTask(c: Chart, r: Review, type: Task['type'], summary: string, other: Partial<Task> = {}) {
    const t: Task = {
      id: uid(),
      chart: c.id,
      type,
      summary,
      owner: assignee(r) || by,
      status: 'Open',
      created: at,
      ...other,
    }
    s.tasks.unshift(t)
    log(
      taskLabel(t) + ' created',
      [summary, t.timing, t.owner && fullName(s, t.owner)].filter(Boolean).join(' · '),
      c.id,
    )
    return t
  }
  function handleChart(c: Chart, r: Review) {
    const locked = currentLock(r, now)
    const own = locked?.token === token && locked.by === by
    const record = (title: string, detail?: string) => log(title, detail, c.id)
    const ensure = () => check(own, 'Reopen this chart to obtain an active review lock.')
    const requireAvailable = () =>
      check(!locked || own, 'A reviewer has this chart open. Wait until it is released.')
    const decisions = () => derived(c, r, s.settings.threshold)
    switch (a.type) {
      case 'bookmark': {
        r.bookmarks = r.bookmarks?.includes(by)
          ? r.bookmarks.filter((u) => u !== by)
          : [...(r.bookmarks || []), by]
        return
      }
      case 'acquire': {
        if (a.timing) {
          check(canDocument(actor!) && phaseAvailable(c, r, a.timing), forbidden)
          check(r.status !== 'In audit' || a.timing === 'Pre-visit', 'This encounter is in audit.')
        } else {
          check(canWork(r, actor!), "You can't edit this chart in its current state.")
          check(!serviceHold(s, c), 'Resolve the open CDI clarification before resuming coding.')
        }
        check(!own || locked?.timing === a.timing, 'Close the other review before switching workflows.')
        check(!locked || own, fullName(s, locked?.by) + ' already has this chart open.')
        if (!own) {
          if (r.lock) closeLock(r)
          if (!a.timing && r.status !== 'In audit') {
            if (!r.owner) r.owner = by
            if (r.status === 'Ready') r.status = 'In progress'
            r.started ??= at
          }
          r.reviewedAt = at
          record('Chart opened', a.timing ? a.timing + ' CDI' : r.status)
        }
        r.lock = { by, token, expires: now + leaseMs, ...(a.timing ? { timing: a.timing } : {}) }
        return
      }
      case 'renew':
        ensure()
        r.lock!.expires = now + leaseMs
        return
      case 'release':
        if (own) {
          closeLock(r)
          record('Chart released')
        }
        return
      case 'override': {
        check(manage, forbidden)
        check(locked, 'This lock has expired.')
        closeLock(r)
        record('Lock released by manager', fullName(s, locked.by) + ' · ' + a.reason)
        return
      }
      case 'endCoverage': {
        noLock(r)
        check(r.cover && (r.cover === by || manage) && !isFinal(r) && r.status !== 'In audit', forbidden)
        delete r.cover
        record('Coverage ended', fullName(s, r.owner))
        return
      }
      case 'startAudit': {
        check(auditor, forbidden)
        noLock(r)
        startAudit(c, r, 'Manual', a.reason, by)
        return
      }
      case 'audit': {
        check(auditor && !locked?.timing, forbidden)
        ensure()
        const audit = s.audits.find((x) => x.chart === c.id && x.id === a.audit && !x.result)
        requireValue(audit, 'This audit is already closed.')
        check(
          r.status === 'In audit' && a.findings.every((id) => c.findings.some((f) => f.id === id)),
          'Invalid audit context.',
        )
        if (a.result === 'Returned' && r.completed) {
          check(a.findings.length > 0, 'Select at least one finding to return for correction.')
          r.recheck = { auditor: by, findings: [...new Set(a.findings)] }
          r.contributors = [
            ...new Set(
              [...(r.contributors || []), r.completedBy, ...Object.values(r.decisions).map((d) => d.by)].filter(
                (id): id is string => !!id,
              ),
            ),
          ]
        }
        if (a.result === 'Passed') {
          check(
            r.completed && canCommit(c, r, s.settings.threshold),
            'Only completed reviews can pass an audit. Return the chart to the coder.',
          )
          check(independent(r, by), 'An independent reviewer must audit this chart.')
        }
        if (a.result === 'Resolved') check(!r.completed, 'Pass or return a completed review.')
        closeLock(r)
        Object.assign(audit, { feedback: a.feedback, by, closed: at, result: a.result, findings: a.findings })
        if (a.result !== 'Passed') {
          r.status = 'Returned'
          r.note = a.feedback
          delete r.completed
          delete r.completedBy
          delete r.retained
          if (a.result === 'Returned') r.reopened = [...new Set([...(r.reopened || []), ...a.findings])]
          for (const id of a.findings) delete r.decisions[id]
          for (const t of s.tasks.filter((t) => t.chart === c.id && ongoing(t))) {
            if (t.finding && t.associatedReview && clinicalTask(t) && !t.screened && !t.sentAt) {
              t.status = 'Cancelled'
              t.closed = at
            }
            if (t.type === 'Documentation issue') {
              t.status = 'Closed'
              t.closed = at
              t.response = a.feedback
            }
          }
        } else {
          r.status = 'Audited'
          delete r.recheck
          delete r.reopened
          delete r.note
        }
        record('Audit ' + a.result.toLowerCase(), a.feedback)
        return
      }
      case 'outreach': {
        check(canPlan(actor!) && !c.concurrent && c.year === defaultYear && r.status !== 'In audit', forbidden)
        requireAvailable()
        check(!visit(c, r), 'An appointment is already scheduled.')
        check(
          !s.tasks.some((t) => t.chart === c.id && t.type === 'Scheduling outreach' && ongoing(t)),
          'There is already an outreach task.',
        )
        makeTask(c, r, 'Scheduling outreach', 'No visit on file. Coordinate a follow-up appointment.', {
          owner: canDocument(actor!) ? by : cdiOwner(s, actor!),
        })
        return
      }
      case 'screenCdi': {
        ensure()
        check(canDocument(actor!) && locked?.timing === a.timing && phaseAvailable(c, r, a.timing), forbidden)
        const f = reviewCandidates(s, c, a.timing).find((x) => x.id === a.finding)
        requireValue(f, 'Select a finding for this encounter or appointment.')
        const existing = workItem(s, c, f, a.timing)
        check(
          !existing ||
            (existing.type === 'CDI review' && ongoing(existing) && canManageTask(s, existing, actor!)),
          'This topic is already assigned or reviewed. See Follow-up for its disposition.',
        )
        const date = phaseDate(c, r, a.timing)!
        const dismiss = a.result === 'Dismiss'
        if (!dismiss) {
          check(hasIndicators(c, f, a.timing), 'A relevant clinical source is needed for this review.')
          check(a.text, 'Enter a question for the clinician.')
          const issue = queryIssue(a.text)
          check(!issue, issue)
        }
        if (a.result === 'Change') {
          check(
            a.timing === 'Pre-visit' &&
              a.code &&
              a.code !== f.code &&
              hccs(a.code, c.sex).length &&
              selectableCode(a.code, date) &&
              !c.findings.some((x) => x.code === a.code),
            'Select a different active code for internal review.',
          )
        }
        const t =
          existing ||
          makeTask(c, r, 'CDI review', f.label, {
            owner: by,
            timing: a.timing,
            date,
            code: f.code || undefined,
            finding: f.id,
          })
        t.owner = by
        t.date = date
        t.screened = { by, at, result: a.result, reason: a.reason }
        if (dismiss) {
          t.status = 'Closed'
          t.closed = at
          t.closedBy = by
          t.response = a.reason
          if (a.timing !== 'Pre-visit' && !serviceHold(s, c) && r.status === 'Pended')
            r.note = 'CDI review closed. ' + a.reason
        } else {
          t.type = 'Provider query'
          if (a.timing !== 'Pre-visit' && !isFinal(r) && r.status !== 'Returned' && r.status !== 'Pended') {
            r.status = 'Pended'
            r.note = 'Awaiting ' + a.timing.toLowerCase() + ' CDI review · ' + a.reason
            record('Coding on hold', r.note)
          }
          t.body = a.text
          t.status = 'Draft'
          if (a.result === 'Change') {
            t.code = a.code
            t.summary = 'Alternative to ' + f.code + ' for clinical review'
          }
        }
        if (r.documented) delete r.documented[a.timing]
        record(
          a.timing + ' CDI · ' + (dismiss ? 'No clarification needed' : 'Draft prepared'),
          (f.code || f.label) + ' · ' + a.reason,
        )
        return
      }
      case 'finishCdi': {
        ensure()
        check(canDocument(actor!) && locked?.timing === a.timing && phaseAvailable(c, r, a.timing), forbidden)
        check(
          r.documented?.[a.timing]?.date !== phaseDate(c, r, a.timing),
          'This review is already signed off.',
        )
        const reason = cdiBlocker(s, c, a.timing)
        check(!reason, reason)
        const date = phaseDate(c, r, a.timing)!
        ;(r.documented ??= {})[a.timing] = { by, at, date, note: a.note }
        record(a.timing + ' CDI review completed', dateText(date) + ' · ' + a.note)
        closeLock(r)
        return
      }
      case 'simulateClarification': {
        requireAvailable()
        const t = s.tasks.find((x) => x.id === a.task && x.chart === c.id)
        requireValue(t, 'Query not found.')
        check(
          c.id === 'active-renal' &&
            !r.clarification &&
            taskTiming(t) === 'Concurrent' &&
            t.type === 'Provider query' &&
            t.status === 'Queued' &&
            canManageTask(s, t, actor!) &&
            r.status !== 'In audit',
          forbidden,
        )
        t.response = renalResponse
        t.answeredBy = c.provider
        t.answeredAt = at
        t.status = 'Answered'
        r.clarification = { at, task: t.id }
        record(
          'Simulated provider addendum received',
          c.provider + ' · ' + dateText(c.lastVisit) + ' · Original note retained',
        )
        return
      }
      case 'followup': {
        requireAvailable()
        const t = s.tasks.find((x) => x.id === a.task && x.chart === c.id)
        requireValue(t, 'Follow-up item not found.')
        check(
          ongoing(t) &&
            (r.status !== 'In audit' || (t.screened && taskTiming(t) === 'Pre-visit')) &&
            canManageTask(s, t, actor!) &&
            t.type !== 'CDI review',
          forbidden,
        )
        const query = t.type === 'Provider query'
        if (a.step === 'Draft' || a.step === 'Queued') {
          check(
            query && ['Open', 'Draft'].includes(t.status) && a.text && a.text.length >= 20,
            'Add an evidence-based question before continuing.',
          )
          if (a.step === 'Queued') {
            check(phaseAvailable(c, r, taskTiming(t)), 'Schedule a visit first.')
            check(
              !t.date || t.date === phaseDate(c, r, taskTiming(t)),
              'Review the new appointment date before queuing a question.',
            )
            const item = c.findings.find((f) => f.id === t.finding)
            check(
              item && hasIndicators(c, item, taskTiming(t)),
              'Review a clinical source before sending a question.',
            )
            const issue = queryIssue(a.text)
            check(!issue, issue)
            t.sentAt = at
            t.queuedBy = by
          }
          t.body = a.text
        } else if (a.step === 'Answered') {
          check(query && t.status === 'Queued' && a.text, 'Record a simulated response first.')
          check(
            !(c.id === 'active-renal' && taskTiming(t) === 'Concurrent'),
            'Use the simulated signed clarification for this encounter.',
          )
          t.response = a.text
          t.answeredBy = c.provider
          t.answeredAt = at
        } else {
          check(
            a.step === 'Cancelled' || !query || t.status === 'Answered',
            'A response must be reviewed before closure.',
          )
          check(
            a.step !== 'Cancelled' || (a.text && t.status !== 'Answered'),
            'Document a cancellation reason before a reply is received.',
          )
          if (a.text && !t.response) t.response = a.text
          t.closed = at
          t.closedBy = by
        }
        t.status = a.step
        if (
          !ongoing(t) &&
          clinicalTask(t) &&
          taskTiming(t) !== 'Pre-visit' &&
          !serviceHold(s, c) &&
          r.status === 'Pended'
        )
          r.note =
            'CDI review ' + a.step.toLowerCase() + '. Verify the signed documentation before resuming coding.'
        record(taskLabel(t) + ' · ' + a.step, t.summary)
        return
      }
    }
    ensure()
    check(coder && !locked?.timing && !isFinal(r) && r.status !== 'In audit', forbidden)
    check(!serviceHold(s, c), 'Resolve the open CDI clarification before resuming coding.')
    r.lock!.expires = now + leaseMs
    if (a.type === 'requestCdi') {
      const f = c.findings.find((x) => x.id === a.finding)
      requireValue(f, 'Finding unavailable.')
      const timing = codingTiming(c)
      check(
        f.bucket !== 'cdi' && !decisions()[f.id] && reviewCandidates(s, c, timing).includes(f),
        'Select an unresolved finding for this date of service.',
      )
      check(!workItem(s, c, f, timing), 'A review already exists. Check Follow-up for the outcome.')
      const owner = cdiOwner(s, actor!)
      makeTask(c, r, 'CDI review', f.label, {
        date: c.lastVisit,
        timing,
        owner,
        finding: f.id,
        code: f.code || undefined,
        referral: a.reason,
        requestedBy: by,
      })
      if (r.documented) delete r.documented[timing]
      closeLock(r)
      r.status = 'Pended'
      r.note = 'Awaiting ' + timing.toLowerCase() + ' CDI review · ' + a.reason
      record('Coding pended for CDI', (f.code || f.label) + ' · ' + a.reason)
      return
    }
    if (a.type === 'note') {
      if (a.line) check(findLine(c, a.line), 'Referenced evidence is unavailable.')
      ;(r.notes ??= []).unshift({ by, at, body: a.text, line: a.line })
      record('Review note added', a.text)
      return
    }
    if (a.type === 'flag') {
      const doc = c.documents.find((d) => d.id === a.doc)
      requireValue(doc, 'Document unavailable.')
      check(
        !['Provider education', 'Other documentation issue'].includes(a.reason) || a.comment,
        'Please add details for the reviewer.',
      )
      const reason = doc.title + ' · ' + doc.date + ' · ' + a.reason + (a.comment ? ' — ' + a.comment : '')
      const owner = findOwner(a.to)
      makeTask(c, r, a.reason === 'Provider education' ? 'Provider education' : 'Documentation issue', reason, {
        owner: owner || by,
        doc: doc.id,
      })
      startAudit(c, r, 'Documentation', reason, owner, { doc: doc.id })
      return
    }
    if (a.type === 'escalate') {
      startAudit(c, r, 'Escalation', a.reason, findOwner(a.to))
      return
    }
    if (a.type === 'pend') {
      closeLock(r)
      r.status = 'Pended'
      r.note = a.reason
      record('Review pended', a.reason)
      return
    }
    if (a.type === 'decide' || a.type === 'undo') {
      const f = c.findings.find((x) => x.id === a.finding)
      requireValue(f, 'Condition no longer available.')
      if (a.type === 'undo') {
        check(r.decisions[f.id], 'Decision is not editable.')
        delete r.decisions[f.id]
        record('Decision reversed', f.code || f.label)
        return
      }
      check(!decisions()[f.id], 'Undo the existing decision first.')
      if (f.bucket === 'cdi' && codingOnly(actor!))
        check(a.action === 'Send to prospective', 'Refer the historical finding to CDI for pre-visit planning.')
      if (c.concurrent) check(a.action === 'Disagree' || a.action === 'Add to claim', forbidden)
      check(
        !s.tasks.some(
          (t) =>
            t.chart === c.id &&
            t.finding === f.id &&
            clinicalTask(t) &&
            taskTiming(t) !== 'Pre-visit' &&
            ongoing(t),
        ),
        'Await the CDI disposition before coding this finding.',
      )
      const reason = blocked(c, f, a.action)
      check(!reason, reason)
      if (a.action === 'Disagree') {
        check(a.reason, 'Select a reason for disagreement.')
        check(a.reason !== 'Other' || a.comment, 'Explain the exception for the auditor.')
      }
      if (a.action === 'Delete')
        check(a.checkedCalendarYear && a.comment, 'Confirm the calendar-year documentation check.')
      if (a.action === 'Change') {
        check(
          a.code &&
            a.code !== f.code &&
            selectableCode(a.code, visit(c, r) || c.lastVisit) &&
            hccs(a.code, c.sex).length,
          'Select a different mapped ICD-10-CM code.',
        )
        check(
          !c.findings.some((x) => x.code === a.code && x.id !== f.id),
          'This code is already in the review.',
        )
        check(a.comment, 'Explain the proposed change.')
      }
      if (['Validate', 'Add to claim'].includes(a.action)) {
        const higher = hccs(f.code, c.sex)
        for (const x of c.findings) {
          const d = r.decisions[x.id]
          const codes = hccs(x.code, c.sex)
          if (!d || !codes.length) continue
          const suppress =
            codes.every((n) => higher.some((h) => isHigher(h, n))) ||
            (d.action === 'Delete' && codes.every((n) => higher.includes(n)))
          if (suppress) {
            delete r.decisions[x.id]
            record('Prior decision superseded', x.code + ' by ' + f.code)
          }
        }
      }
      r.decisions[f.id] = {
        action: a.action,
        at,
        by,
        aiShown:
          s.settings.ai &&
          a.aiShown &&
          !(f.prebill && !f.supported) &&
          !(f.bucket === 'cdi' && a.action === 'Send to prospective'),
        ...(a.action === 'Disagree' ? { reason: a.reason } : {}),
        ...(a.comment ? { comment: a.comment } : {}),
        ...(a.action === 'Change' ? { code: a.code } : {}),
      }
      record(
        'Decision saved',
        [f.code || f.label, decisionLabel(f, a.action), a.reason, a.code, a.comment]
          .filter(Boolean)
          .join(' · '),
      )
      if (['Pended', 'Returned'].includes(r.status)) r.status = 'In progress'
      if (a.action === 'Disagree' && a.reason === 'Other')
        startAudit(c, r, 'Disagreement', (f.code || f.label) + ' — ' + a.comment, undefined, { finding: f.id })
      return
    }
    if (a.type === 'complete') {
      check(
        canCommit(c, r, s.settings.threshold),
        'Review each unresolved condition before completing this chart.',
      )
      check(!serviceHold(s, c), 'Resolve the open documentation clarification before completing coding.')
      const outcomes = decisions()
      const exceptions = c.findings.filter(
        (f) =>
          r.decisions[f.id] &&
          destination(c, r, r.decisions[f.id]) === 'Audits' &&
          !s.audits.some(
            (a) => a.chart === c.id && a.result === 'Resolved' && a.prior?.[f.id]?.at === r.decisions[f.id].at,
          ),
      )
      if (exceptions.length) {
        startAudit(
          c,
          r,
          'Disagreement',
          exceptions.map((f) => f.code + ' — ' + r.decisions[f.id].comment).join('; '),
        )
        return
      }
      r.retained = []
      for (const f of c.findings) {
        const d = outcomes[f.id]
        if (!d && mayRetain(c, r, f)) {
          r.retained.push(f.id)
          record('Claim retained', f.code + ' · Documented claim unchanged, no manual validation.')
          continue
        }
        if (d.automatic) {
          record('Rule applied', f.code + ' · ' + d.automatic)
          continue
        }
        const where = destination(c, r, d, f)
        if (where === 'Provider query' || where === 'Prospective review') {
          if (workItem(s, c, f, 'Pre-visit')) continue
          const code = d.code || f.code
          if (codingOnly(actor!) || (f.bucket === 'cdi' && d.action === 'Send to prospective')) {
            makeTask(c, r, 'CDI review', f.label, {
              finding: f.id,
              code,
              date: visit(c, r),
              owner: cdiOwner(s, actor!),
              timing: 'Pre-visit',
              requestedBy: by,
              associatedReview: true,
              referral: d.comment || d.reason || 'Review the source and assess relevance for the next visit.',
            })
            continue
          }
          makeTask(c, r, where, d.code ? 'Proposed change from ' + f.code + ' to ' + d.code : f.label, {
            finding: f.id,
            timing: 'Pre-visit',
            associatedReview: true,
            owner: canDocument(actor!) ? by : cdiOwner(s, actor!),
            code,
            date: visit(c, r),
            ...(where === 'Provider query' ? { body: draftQuery(c, f), status: 'Draft' } : {}),
          })
        }
      }
      closeLock(r)
      r.status = 'Completed'
      r.completed = at
      r.completedBy = by
      record('Review completed', c.findings.length + ' findings addressed.')
      if (r.recheck) {
        const original = s.users.find(
          (u) => u.id === r.recheck!.auditor && !u.disabled && canAudit(u) && independent(r, u.id),
        )
        startAudit(
          c,
          r,
          'Correction review',
          'Verify the returned findings and compare the revised coding decisions.',
          original?.id || findOwner('Auditor'),
          { finding: r.recheck.findings[0] },
        )
      } else if (random() * 100 < s.settings.sampleRate)
        startAudit(c, r, 'Random sample', 'Selected at the ' + s.settings.sampleRate + '% quality review rate.')
      return
    }
    throw Error('Unexpected review command.')
  }
  if ('chart' in a) handleChart(lookup(s, a.chart), review(a.chart))
  else if (a.type === 'assign') {
    check(manage || (a.coverage && coder && a.owner === by), forbidden)
    const owner = user(a.owner)
    check(canCode(owner) || management(owner), 'Choose a reviewer.')
    for (const id of new Set(a.charts)) {
      const r = review(id)
      noLock(r)
      check(!isFinal(r) && r.status !== 'In audit', 'Only open reviews may be reassigned.')
      if (a.coverage) {
        check(!r.cover && r.owner !== a.owner && !!r.owner, 'Coverage unavailable.')
        r.cover = owner.id
      } else {
        r.owner = owner.id
        delete r.cover
      }
      log(a.coverage ? 'Coverage started' : 'Chart assigned', owner.name, id)
    }
  } else if (a.type === 'sample') {
    check(auditor && canAudit(user(a.auditor)), forbidden)
    const ids = [...new Set(a.charts)].filter((id) => {
      const r = review(id)
      return (
        r.status === 'Completed' &&
        !currentLock(r, now) &&
        !serviceHold(s, lookup(s, id)) &&
        independent(r, a.auditor) &&
        !s.batches.some((b) => b.keys.some((k) => k.startsWith(id + '/')))
      )
    })
    check(ids.length >= a.count, 'Not enough eligible completed reviews.')
    for (let i = 0; i < a.count; i++) {
      const id = ids.splice(Math.floor(random() * ids.length), 1)[0]
      startAudit(
        lookup(s, id),
        review(id),
        'Random sample',
        'Randomly selected from ' + a.charts.length + ' completed reviews.',
        a.auditor,
      )
    }
  } else if (a.type === 'schedule') {
    check(canPlan(actor) && (manage || a.appointments.length === 1), forbidden)
    const members = new Set()
    for (const row of a.appointments) {
      check(!members.has(row.memberId), 'Duplicate appointment for ' + row.memberId)
      members.add(row.memberId)
      const c = allCharts(s).find((x) => x.year === defaultYear && x.memberId === row.memberId)
      requireValue(c, 'No current chart for ' + row.memberId)
      check(!c.concurrent, 'An open encounter is already in progress.')
      const r = review(c.id)
      const lock = currentLock(r, now)
      check(
        !lock || (lock.by === by && lock.token === token),
        'A reviewer has ' + c.memberId + ' open. Retry after the chart is released.',
      )
      r.nextVisit = row.date
      for (const t of s.tasks.filter((x) => x.chart === c.id && ongoing(x))) {
        if (taskTiming(t) !== 'Pre-visit') continue
        if (t.type === 'CDI review') t.date = row.date
        if (t.type === 'Scheduling outreach') {
          t.status = 'Closed'
          t.closed = at
        }
        if (t.type === 'Provider query' && ['Open', 'Draft'].includes(t.status)) t.date = row.date
        if (t.type === 'Prospective review') {
          const f = c.findings.find((x) => x.id === t.finding)
          if (f) {
            t.type = 'Provider query'
            t.date = row.date
            t.body = draftQuery(c, f)
            t.status = 'Draft'
          }
        }
      }
      log('Visit scheduled', dateText(row.date), c.id)
    }
  } else if (a.type === 'ingest') {
    check(manage, forbidden)
    check(a.packet.charts.length + s.imports.length <= 60, 'This demo is limited to 60 imported charts.')
    for (const c of a.packet.charts) {
      check(
        !Object.hasOwn(s.reviews, c.id) &&
          !allCharts(s).some((x) => x.memberId === c.memberId && x.year === c.year),
        'Duplicate chart or member year for ' + c.memberId + '.',
      )
      s.imports.unshift(c)
      s.reviews[c.id] = emptyReview()
      log('Chart imported', a.source + ' · ' + c.findings.length + ' findings', c.id)
    }
  } else if (a.type === 'settings') {
    check(admin, forbidden)
    s.settings.ai = a.ai
    s.settings.sampleRate = a.sampleRate
    log(
      'Workspace policy updated',
      'Audit sample ' + a.sampleRate + '% · Simulated AI ' + (a.ai ? 'enabled' : 'disabled'),
    )
  } else if (a.type === 'batch') {
    check(manage, forbidden)
    const rows = exportable(s, a.year).filter(
      (row) => row.kind === a.kind && row.c.payer === a.payer && !row.batch,
    )
    check(
      new Set(a.keys).size === a.keys.length && a.keys.every((k) => rows.some((r) => r.key === k)),
      'Export list changed. Refresh and try again.',
    )
    const selected = rows.filter((row) => a.keys.includes(row.key))
    check(
      selected.every((m) => !!m.f.program === !!selected[0].f.program),
      'Separate payment and non-payment codes.',
    )
    s.batches.unshift({ id: uid(), payer: a.payer, kind: a.kind, keys: a.keys, at, by })
    log(
      'Export batch prepared',
      a.payer +
        ' · ' +
        (selected[0]?.f.program ? 'Non-payment list' : a.kind) +
        ' · ' +
        a.keys.length +
        (a.keys.length === 1 ? ' record' : ' records'),
    )
  } else if (a.type === 'member') {
    check(admin && a.user !== by, forbidden)
    const member = s.users.find((u) => u.id === a.user)
    requireValue(member, 'Account not found.')
    check(!member.demo, 'Sample roles are fixed.')
    member.role = a.role
    member.disabled = a.disabled
    for (const r of Object.values(s.reviews)) if (r.lock?.by === member.id) closeLock(r)
    log('Account updated', member.name + ' · ' + (a.disabled ? 'Inactive' : a.role))
  } else if (a.type === 'reset') {
    check(admin, forbidden)
    const fresh = initial()
    fresh.users = s.users
    fresh.revision = s.revision
    fresh.events.unshift({ by, at, title: 'Demo reset', detail: 'The synthetic review set was restored.' })
    return fresh
  }
  if (new TextEncoder().encode(JSON.stringify(s)).length > maxBytes)
    throw Error('Demo storage is full. Try a smaller file or reset the demo workspace.')
  return s
}
