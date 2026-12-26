import { taskLabel } from '../domain/tasks'
import { useState } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  CalendarPlus,
  Check,
  ClipboardCheck,
  Download,
  Info,
  Plus,
  Send,
} from 'lucide-react'
import {
  canManageTask as canOwn,
  taskDate,
  taskTiming,
  phaseAvailable,
  clinicalTask,
  queryIssue,
} from '../domain/documentation'
import { useWorkspace, sessionToken } from '../session'
import {
  assignee,
  canAudit,
  defaultYear,
  dateText,
  fullName,
  management,
  visit,
  type Task,
  type Chart,
  canPlan,
  canDocument,
} from '../domain/types'
import { ongoing } from '../domain/workflow'
import { lookup, currentLock, evidence } from '../domain/review'
import { downloadCSV } from '../domain/downloads'
import {
  Button,
  Field,
  Modal,
  Notice,
  PageHead,
  SearchBox,
  Select,
  StatusTag,
  Tabs,
  Empty,
} from '../ui/primitives'
import { Sheet, Member, matches } from '../ui/Sheet'
import { ScheduleDialog } from './ReviewDialogs'

const tabs = ['Open tasks', 'Queries', 'Prospective', 'Outreach', 'Closed'] as const
type View = (typeof tabs)[number]
function includes(t: Task, k: View) {
  if (k === 'Closed') return !ongoing(t)
  if (!ongoing(t) || k === 'Outreach') return false
  return (
    k === 'Open tasks' ||
    (k === 'Queries' && t.type === 'Provider query') ||
    (k === 'Prospective' &&
      ['Prospective review', 'CDI review'].includes(t.type) &&
      taskTiming(t) === 'Pre-visit')
  )
}
export function EditTask({
  t,
  close,
  schedule,
  inChart = false,
}: {
  t: Task
  close: () => void
  schedule: () => void
  inChart?: boolean
}) {
  const { open, actor, state, send, go } = useWorkspace()
  const c = lookup(state, t.chart)
  const r = state.reviews[c.id]
  const [text, write] = useState(t.body || ''),
    [response, enter] = useState(''),
    [cancel, cancelling] = useState(false)
  const query = t.type === 'Provider query',
    draft = query && ['Open', 'Draft'].includes(t.status),
    answered = t.status === 'Answered'
  const lease = currentLock(r)
  const holder = lease && !(lease.by === actor.id && lease.token === sessionToken) ? lease : undefined
  const timing = taskTiming(t)
  const pre = timing === 'Pre-visit'
  const date = taskDate(t, c, r)
  const referral = t.type === 'CDI review'
  const renal = query && c.id === 'active-renal' && timing === 'Concurrent'
  const held = r.status === 'In audit' && !(t.screened && pre)
  const allowed = canOwn(state, t, actor)
  const issue = query && draft ? queryIssue(text) : ''
  const launch = () =>
    inChart
      ? close()
      : clinicalTask(t) && phaseAvailable(c, r, timing) && canDocument(actor)
        ? go('review', c.id, 'cdi', t.finding, timing)
        : open(c, t.finding)
  const target = c.findings.find((f) => f.id === t.finding)
  const editable = ongoing(t) && allowed && !held && !holder && !referral
  const hold =
    ['Prospective review', 'Scheduling outreach', 'CDI review'].includes(t.type) && pre && !visit(c, r)
  const code = t.code
  const [busy, wait] = useState(false)
  async function submit(step: Exclude<Task['status'], 'Open'>) {
    if (busy) return
    wait(true)
    const value = (step === 'Draft' || step === 'Queued' ? text : response).trim() || undefined
    const result = await send(
      { type: 'followup', chart: c.id, task: t.id, step, text: value },
      step === 'Queued'
        ? 'Query queued in the simulation'
        : step === 'Draft'
          ? 'Draft saved'
          : step === 'Answered'
            ? 'Response recorded'
            : 'Follow-up ' + step.toLowerCase(),
    )
    wait(false)
    if (result) close()
  }
  return (
    <Modal
      title={taskLabel(t)}
      wide
      onClose={close}
      footer={
        referral && ongoing(t) && allowed && !holder ? (
          <>
            <Button onClick={close}>Back</Button>
            {hold ? (
              <Button variant="primary" icon={CalendarPlus} onClick={schedule}>
                Schedule visit
              </Button>
            ) : (
              <Button variant="primary" onClick={launch}>
                Open CDI review
              </Button>
            )}
          </>
        ) : cancel && editable ? (
          <>
            <Button onClick={() => cancelling(false)}>Go back</Button>
            <Button variant="danger" disabled={busy || !response.trim()} onClick={() => submit('Cancelled')}>
              Confirm cancellation
            </Button>
          </>
        ) : editable ? (
          <>
            {!answered && (
              <Button
                className="left"
                variant="plain"
                onClick={() => {
                  enter('')
                  cancelling(true)
                }}
              >
                Cancel task
              </Button>
            )}
            {hold && canPlan(actor) && (
              <Button variant="primary" icon={CalendarPlus} onClick={schedule}>
                Schedule visit
              </Button>
            )}
            {draft ? (
              <>
                <Button onClick={() => submit('Draft')} disabled={busy || text.trim().length < 20}>
                  Save draft
                </Button>
                <Button
                  variant="primary"
                  icon={Send}
                  onClick={() => submit('Queued')}
                  disabled={busy || !!issue || !phaseAvailable(c, r, timing) || (pre && date !== visit(c, r))}
                >
                  {pre && t.screened ? 'Queue for visit' : 'Queue query'}
                </Button>
              </>
            ) : renal && !answered ? (
              <Button
                disabled={busy}
                variant="primary"
                onClick={async () => {
                  wait(true)
                  if (
                    await send(
                      { type: 'simulateClarification', chart: c.id, task: t.id },
                      'Signed addendum received from ' + c.provider,
                    )
                  )
                    close()
                  wait(false)
                }}
              >
                Simulate signed addendum
              </Button>
            ) : query && !answered ? (
              <Button variant="primary" onClick={() => submit('Answered')} disabled={busy || !response.trim()}>
                Record response
              </Button>
            ) : (
              !hold && (
                <Button
                  variant="primary"
                  icon={Check}
                  disabled={busy || (!query && !response.trim())}
                  onClick={() => submit('Closed')}
                >
                  Close task
                </Button>
              )
            )}
          </>
        ) : (
          <Button onClick={close}>Done</Button>
        )
      }
    >
      <div className="flow">
        <div className="dialog-context">
          <div>
            <h3>{c.name}</h3>
            <small>
              {c.memberId} · {c.provider}
            </small>
          </div>
          <Button className="sm" icon={ArrowUpRight} onClick={launch}>
            {inChart ? 'Return to chart' : 'Open chart'}
          </Button>
        </div>
        <div className="inline">
          <StatusTag status={t.status} />
          <span className="minor">
            Created {dateText(t.created)} · {fullName(state, t.owner)}
          </span>
        </div>
        <div className="soft-block">
          <b>
            {code && code + ' · '}
            {t.summary}
          </b>
          <p className="minor">
            {c.clinic} · {clinicalTask(t) ? timing : hold ? 'Next visit' : 'Encounter'} ·{' '}
            {dateText(clinicalTask(t) || hold ? date : c.lastVisit)}
          </p>
          {t.referral && (
            <p>
              Referral from {fullName(state, t.requestedBy)} · {t.referral}
            </p>
          )}
          {t.screened && <p>CDI rationale · {t.screened.reason}</p>}
          <p className="minor">
            {clinicalTask(t) &&
              'Internal information. Only the question below is shown to the simulated clinician.'}
          </p>
        </div>
        {target && (
          <details className="source-history">
            <summary>
              Source record · {target.evidence.length} {target.evidence.length === 1 ? 'citation' : 'citations'}
            </summary>
            {evidence(c, target).map(({ doc, section, line }) => (
              <div key={line.id} className="past-record">
                <b>
                  {doc.title} · {dateText(doc.date)}
                </b>
                <small>
                  {doc.author} · {section}
                  {doc.kind === 'Notes' && !doc.eligibility?.signed ? ' · Unsigned' : ''}
                </small>
                <span>{line.text.replaceAll(' | ', ' • ')}</span>
              </div>
            ))}
            <Button variant="link" onClick={launch}>
              Review in chart
            </Button>
          </details>
        )}
        {holder && ongoing(t) && (
          <Notice tone="warning">Read only · {fullName(state, holder.by)} has the chart open.</Notice>
        )}
        {cancel && editable ? (
          <Field label="Reason for cancellation">
            <textarea value={response} rows={3} maxLength={1800} onChange={(e) => enter(e.target.value)} />
          </Field>
        ) : (
          <>
            {query && t.date && Number(t.date.slice(0, 4)) > c.year && (
              <Notice>
                Next-year visit · New evidence at this appointment cannot substantiate an earlier service date.
              </Notice>
            )}
            {held && ongoing(t) && (
              <Notice tone="warning">This task is on hold until the chart leaves audit.</Notice>
            )}
            {!canOwn(state, t, actor) && ongoing(t) && (
              <Notice>Read only · This item belongs to {fullName(state, t.owner)}.</Notice>
            )}
            {draft && editable && issue && <Notice tone="warning">{issue}</Notice>}
            {draft && editable ? (
              <Field label="Provider-facing question">
                <textarea rows={8} maxLength={4000} value={text} onChange={(e) => write(e.target.value)} />
              </Field>
            ) : (
              t.body && (
                <div>
                  <h4>Provider-facing question</h4>
                  <p className="readable">{t.body}</p>
                  {t.sentAt && <small>Queued {dateText(t.sentAt)}</small>}
                </div>
              )
            )}
            {query && editable && draft && (
              <Notice>
                Use relevant clinical indicators and neutral wording. Leave out risk scores, reimbursement and
                suggested answers. Queuing is simulated and sends no messages.
              </Notice>
            )}
            {hold && editable && (
              <Notice>
                Scheduling closes open outreach and prepares drafts for any prospective findings. A draft still
                requires review.
              </Notice>
            )}
            {t.response && (
              <div>
                <h4>
                  {t.status === 'Cancelled'
                    ? 'Cancellation reason'
                    : query
                      ? renal
                        ? 'Signed addendum · ' + c.provider
                        : pre
                          ? 'Simulated planning reply'
                          : 'Simulated provider response'
                      : 'Resolution'}
                </h4>
                <p className="readable">{t.response}</p>
              </div>
            )}
            {editable && renal && !draft && !answered && (
              <Notice>
                The simulation will add a fixed, signed clarification from {c.provider} to the original
                encounter. Reviewers cannot write or edit the addendum.
              </Notice>
            )}
            {editable && query && pre && !draft && !answered && (
              <Notice>
                A planning reply is optional. A response before the visit cannot establish a diagnosis for a
                future or prior encounter.
              </Notice>
            )}
            {editable && !renal && !hold && !draft && !answered && (
              <Field label={query ? 'Simulated provider response' : 'Resolution notes'}>
                <textarea
                  rows={4}
                  maxLength={2800}
                  value={response}
                  onChange={(e) => enter(e.target.value)}
                  placeholder="Use fictional details only…"
                />
              </Field>
            )}
            {editable && answered && (
              <Notice>
                Review the response before closing. A reply never changes a diagnosis or a claim automatically.
              </Notice>
            )}
            {t.closed && <p className="minor">Closed {dateText(t.closed)}</p>}
          </>
        )}
      </div>
    </Modal>
  )
}

export function FollowUp() {
  const { state, year, actor, charts, open, send, go, screen } = useWorkspace()
  const [view, set] = useState<View>(screen.id === 'outreach' ? 'Outreach' : 'Open tasks'),
    [query, search] = useState(''),
    [filter, select] = useState('')
  const [team, scope] = useState(canAudit(actor) || actor.role === 'CDI Specialist'),
    [edit, change] = useState(''),
    [visitFor, schedule] = useState<Chart>()
  const mine = (c: Chart) => assignee(state.reviews[c.id]) === actor.id
  const items = state.tasks
    .filter(
      (t) =>
        charts.some((c) => c.id === t.chart) && (team || t.owner === actor.id || mine(lookup(state, t.chart))),
    )
    .sort((a, b) => b.created.localeCompare(a.created))
  const outreach =
    year === defaultYear
      ? charts.filter(
          (c) =>
            !c.concurrent &&
            !visit(c, state.reviews[c.id]) &&
            (team || mine(c) || state.tasks.some((t) => t.owner === actor.id && t.chart === c.id)),
        )
      : []
  const work = (c: Chart) =>
    state.tasks.find((t) => c.id === t.chart && t.type === 'Scheduling outreach' && ongoing(t))
  const missing = outreach.filter(
    (c) => matches(c, query) && (!filter || filter === (work(c) ? 'In outreach' : 'Unassigned')),
  )
  const tasks = items.filter(
    (t) =>
      includes(t, view) &&
      matches(
        lookup(state, t.chart),
        query,
        t.summary + ' ' + (t.code || '') + ' ' + taskLabel(t) + ' ' + fullName(state, t.owner),
      ) &&
      (!filter || filter === t.status),
  )
  const task = items.find((t) => t.id === edit),
    selected = view === 'Outreach'
  const counts = Object.fromEntries(
    tabs.map((k) => [k, k === 'Outreach' ? outreach.length : items.filter((t) => includes(t, k)).length]),
  )
  function download() {
    if (selected)
      downloadCSV('outreach-' + year, [
        ['Synthetic member', 'Provider', 'Clinic', 'Payer', 'Last visit', 'Reviewer', 'Outreach task'],
        ...missing.map((c) => [
          c.memberId,
          c.provider,
          c.clinic,
          c.payer,
          c.lastVisit,
          fullName(state, assignee(state.reviews[c.id])),
          work(c)?.status || 'Needed',
        ]),
      ])
    else
      downloadCSV('follow-up-' + year, [
        [
          'Synthetic member',
          'Reviewer',
          'Task',
          'Code',
          'Description',
          'Status',
          'Timing',
          'Visit',
          'Created',
          'Queued',
          'Response',
          'Closed',
        ],
        ...tasks.map((t) => [
          lookup(state, t.chart).memberId,
          fullName(state, t.owner),
          taskLabel(t),
          t.code,
          t.summary,
          t.status,
          clinicalTask(t) ? taskTiming(t) : '',
          clinicalTask(t) ? taskDate(t, lookup(state, t.chart), state.reviews[t.chart]) : '',
          t.created,
          t.sentAt,
          t.response,
          t.closed,
        ]),
      ])
  }
  return (
    <div className="stack">
      <div>
        <PageHead title="Follow-up" demo>
          <Button icon={Download} onClick={download} disabled={!(selected ? missing : tasks).length}>
            Export list
          </Button>
          {management(actor) && (
            <Button variant="primary" icon={CalendarDays} onClick={() => go('imports', 'schedule')}>
              Import schedule
            </Button>
          )}
        </PageHead>
        <section className="panel">
          <div className="tabs-line">
            <Tabs
              options={tabs}
              value={view}
              counts={counts}
              onChange={(k) => {
                set(k)
                select('')
                search('')
              }}
            />
          </div>
          <div className="tools">
            <SearchBox placeholder="Search patient, member ID or task" onChange={search} value={query} />
            <div className="inline">
              <Select aria-label="Task status" value={filter} onChange={(e) => select(e.target.value)}>
                <option value="">All statuses</option>
                {(selected
                  ? ['Unassigned', 'In outreach']
                  : view === 'Closed'
                    ? ['Closed', 'Cancelled']
                    : ['Open', 'Draft', 'Queued', 'Answered']
                ).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
              <Select
                aria-label="Follow-up scope"
                value={team ? 'team' : 'mine'}
                onChange={(e) => scope(e.target.value === 'team')}
              >
                <option value="mine">My charts</option>
                <option value="team">All charts</option>
              </Select>
            </div>
          </div>
          {selected ? (
            <>
              <Notice>
                {year === defaultYear
                  ? 'Members without an upcoming appointment. Create a task for the assigned reviewer or record a visit to remove them from this list.'
                  : 'Scheduling is available for the current calendar year only.'}
              </Notice>
              <Sheet
                label="Appointments needed"
                rows={missing}
                id={(c) => c.id}
                unit="patients"
                onRow={(c) => open(c)}
                empty={
                  <Empty
                    icon={CalendarDays}
                    title={year === defaultYear ? 'No matching scheduling gaps' : 'Prior year'}
                  >
                    <p>
                      {year === defaultYear
                        ? 'Check the scope or search terms.'
                        : 'Select CY 2026 for the active schedule.'}
                    </p>
                  </Empty>
                }
                columns={[
                  { name: 'Patient', render: (c) => <Member chart={c} />, sort: (c) => c.name },
                  {
                    name: 'Provider',
                    render: (c) => (
                      <>
                        {c.provider}
                        <small>{c.clinic}</small>
                      </>
                    ),
                    sort: (c) => c.provider,
                  },
                  { name: 'Last visit', render: (c) => dateText(c.lastVisit), sort: (c) => c.lastVisit },
                  { name: 'Reviewer', render: (c) => fullName(state, assignee(state.reviews[c.id])) },
                  {
                    name: 'Outreach',
                    render: (c) =>
                      work(c) ? (
                        <button className="text-link" onClick={() => change(work(c)!.id)}>
                          View task
                        </button>
                      ) : currentLock(state.reviews[c.id]) ? (
                        'Chart locked'
                      ) : state.reviews[c.id].status === 'In audit' ? (
                        'In audit'
                      ) : !canPlan(actor) ? (
                        'Needed'
                      ) : (
                        <Button
                          className="sm"
                          icon={Plus}
                          onClick={() => send({ type: 'outreach', chart: c.id }, 'Outreach task created')}
                        >
                          Add task
                        </Button>
                      ),
                  },
                  {
                    name: 'Action',
                    className: 'buttons',
                    render: (c) =>
                      canPlan(actor) && !currentLock(state.reviews[c.id]) ? (
                        <Button className="sm" variant="soft" icon={CalendarPlus} onClick={() => schedule(c)}>
                          Schedule
                        </Button>
                      ) : (
                        <Button className="sm" onClick={() => open(c)}>
                          View chart
                        </Button>
                      ),
                  },
                ]}
              />
            </>
          ) : (
            <Sheet
              label="Follow-up tasks"
              rows={tasks}
              id={(t) => t.id}
              unit="tasks"
              onRow={(t) => change(t.id)}
              empty={
                <Empty icon={ClipboardCheck} title="No matching tasks">
                  <p>Check the filters or choose a different tab.</p>
                  {!team && (
                    <Button variant="link" onClick={() => scope(true)}>
                      Show all charts
                    </Button>
                  )}
                </Empty>
              }
              columns={[
                {
                  name: 'Patient',
                  render: (t) => <Member chart={lookup(state, t.chart)} click={() => change(t.id)} />,
                  sort: (t) => lookup(state, t.chart).name,
                },
                {
                  name: 'Follow-up',
                  className: 'col-title',
                  render: (t) => (
                    <>
                      <strong>{taskLabel(t)}</strong>
                      <small className="subline" title={t.summary}>
                        {t.code ? t.code + ' · ' : ''}
                        {t.summary}
                      </small>
                    </>
                  ),
                  sort: (t) => taskLabel(t),
                },
                {
                  name: 'Review date',
                  render: (t) =>
                    clinicalTask(t) ? (
                      <>
                        {dateText(taskDate(t, lookup(state, t.chart), state.reviews[t.chart]))}
                        <small>{taskTiming(t)}</small>
                      </>
                    ) : t.type === 'Scheduling outreach' ? (
                      dateText(visit(lookup(state, t.chart), state.reviews[t.chart]))
                    ) : (
                      dateText(lookup(state, t.chart).lastVisit)
                    ),
                  sort: (t) => taskDate(t, lookup(state, t.chart), state.reviews[t.chart]) || '9999',
                },
                {
                  name: 'Created',
                  render: (t) => (
                    <>
                      {dateText(t.created)}
                      {team && <small>{fullName(state, t.owner)}</small>}
                    </>
                  ),
                  sort: (t) => t.created,
                },
                {
                  name: 'Status',
                  render: (t) => (
                    <>
                      <StatusTag status={t.status} />
                      {ongoing(t) &&
                        state.reviews[t.chart].status === 'In audit' &&
                        !(t.screened && taskTiming(t) === 'Pre-visit') && <small>Audit hold</small>}
                    </>
                  ),
                  sort: (t) => t.status,
                },
                {
                  name: 'Action',
                  className: 'buttons',
                  render: (t) => (
                    <Button
                      className="sm"
                      variant={t.status === 'Draft' ? 'soft' : 'secondary'}
                      onClick={() => change(t.id)}
                    >
                      {t.status === 'Draft' && canOwn(state, t, actor) ? 'Review draft' : 'View task'}
                    </Button>
                  ),
                },
              ]}
            />
          )}
        </section>
      </div>
      <p className="helper-line">
        <Info size={17} />
        Queries and appointments stay in this simulation. A clinician must independently assess any proposed
        condition.
      </p>
      {task && (
        <EditTask
          key={task.id}
          t={task}
          close={() => change('')}
          schedule={() => {
            change('')
            schedule(lookup(state, task.chart))
          }}
        />
      )}
      {visitFor && <ScheduleDialog c={visitFor} close={() => schedule(undefined)} />}
    </div>
  )
}
