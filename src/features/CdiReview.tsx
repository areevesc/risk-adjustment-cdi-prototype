import { diagnosisTerms } from '../domain/terminology'
import { useEffect, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Check,
  ClipboardCheck,
  FileText,
  History,
  LockKeyhole,
  MessageSquare,
  SkipForward,
  UsersRound,
} from 'lucide-react'
import { useWorkspace, sessionToken } from '../session'
import {
  type Chart,
  type Timing,
  type Finding,
  type Source,
  type State,
  canDocument,
  canPlan,
  dateText,
  fullName,
  timings,
  snapshotDay,
} from '../domain/types'
import { currentLock, evidence, findLine, draftQuery, allCharts, issueLabels } from '../domain/review'
import {
  activeTask,
  canManageTask,
  cdiBlocker,
  hasIndicators,
  lastCdiReview,
  phaseAvailable,
  phaseDate,
  phaseId,
  phaseLabel,
  queryIssue,
  reviewCandidates,
  workItem,
} from '../domain/documentation'
import {
  Button,
  Confirm,
  Empty,
  Field,
  Modal,
  Notice,
  PageHead,
  SearchBox,
  Select,
  StatusTag,
  Tabs,
} from '../ui/primitives'
import { Sheet, Member, matches, distinct } from '../ui/Sheet'
import { ClinicalPanel } from './ClinicalPanel'
import { VisitBrief } from './VisitBrief'
import { CodeSearch, HistoryDialog, ScheduleDialog } from './ReviewDialogs'
import { EditTask } from './FollowUp'

function row(s: State, c: Chart, t: Timing) {
  const r = s.reviews[c.id],
    date = phaseDate(c, r, t)!
  const topics = reviewCandidates(s, c, t)
  const tasks = topics.flatMap((f) => workItem(s, c, f, t) ?? [])
  const active = tasks.filter(activeTask)
  const referral = active.find((x) => x.type === 'CDI review')
  const draft = active.find((x) => x.status === 'Draft')
  const answered = active.find((x) => x.status === 'Answered')
  const next = referral || answered || draft || active[0]
  const done = lastCdiReview(c, r, t)
  const locked = currentLock(r)
  const status = locked
    ? 'Locked'
    : referral
      ? 'Referred'
      : answered
        ? 'Answered'
        : draft
          ? 'Draft'
          : done
            ? 'Completed'
            : next
              ? 'Queued'
              : r.status === 'In audit' && t !== 'Pre-visit'
                ? 'In audit'
                : 'Ready'
  return { c, date, topics, next, done, referral, status, locked }
}
type Row = ReturnType<typeof row>
const explanations: Record<Timing, string> = {
  'Pre-visit':
    'Review prior records for the next scheduled visit. Prepare relevant reminders for the clinician.',
  Concurrent:
    'Review documentation for an open encounter. Clarify discrepancies while the visit is still active.',
  Retrospective:
    'Check completed encounters for missing or conflicting documentation. Tie each question to its date of service.',
}
export function CdiQueue() {
  const { actor, state, charts, year, screen, go, setYear } = useWorkspace()
  const timing =
    timings.find((t) => t.toLowerCase() === screen.id) || (year === 2026 ? 'Pre-visit' : 'Retrospective')
  const [q, search] = useState(() => sessionStorage.getItem('aster.cdi.' + actor.id + year + timing) || '')
  const [filter, narrow] = useState('All statuses')
  const [provider, select] = useState('')
  const can = canDocument(actor)
  function change(t: Timing) {
    if (t !== 'Retrospective' && year !== 2026) setYear(2026)
    go('cdi', phaseId(t))
  }
  const records = charts
    .filter((c) => phaseAvailable(c, state.reviews[c.id], timing))
    .map((c) => row(state, c, timing))
    .sort(
      (a, b) =>
        (timing === 'Pre-visit' ? a.date.localeCompare(b.date) : 0) ||
        Number(!!b.referral) - Number(!!a.referral) ||
        b.date.localeCompare(a.date) ||
        a.c.name.localeCompare(b.c.name),
    )
  const list = records.filter(
    (m) =>
      matches(m.c, q, m.topics.map((f) => diagnosisTerms(f.code, f.label)).join(' ')) &&
      (filter === 'All statuses' || filter === m.status) &&
      (!provider || provider === m.c.provider),
  )
  function launch(m: Row) {
    go('review', m.c.id, 'cdi', m.next?.finding, timing)
  }
  const next = list.find(
    (m) => !m.locked && !m.done && m.status !== 'In audit' && (!m.next || canManageTask(state, m.next, actor)),
  )
  const pre = timing === 'Pre-visit'
  const counts = Object.fromEntries(
    timings.map((t) => [t, charts.filter((c) => phaseAvailable(c, state.reviews[c.id], t)).length]),
  )
  const missing = charts.filter((c) => !c.concurrent && !phaseDate(c, state.reviews[c.id], 'Pre-visit')).length
  return (
    <>
      <PageHead title="CDI review" demo>
        {pre && (
          <Button icon={UsersRound} onClick={() => go('follow-up', 'outreach')}>
            Outreach ({missing})
          </Button>
        )}
        {can && (
          <Button icon={SkipForward} variant="primary" disabled={!next} onClick={() => next && launch(next)}>
            Next chart
          </Button>
        )}
      </PageHead>
      <section className="panel cdi-work">
        <div className="tabs-line">
          <Tabs options={timings} value={timing} counts={counts} onChange={change} />
        </div>
        <div className="tools">
          <div className="cdi-copy">
            <h2>
              {pre ? 'Upcoming visits' : timing === 'Concurrent' ? 'Open encounters' : 'Completed encounters'}
            </h2>
            <p>
              {explanations[timing]}
              {!can && ' Read only in your current role.'}
            </p>
          </div>
          <div className="inline">
            <SearchBox
              value={q}
              placeholder="Search patient, ID or topic"
              onChange={(value) => {
                search(value)
                sessionStorage.setItem('aster.cdi.' + actor.id + year + timing, value)
              }}
            />
            <Select aria-label="Provider" value={provider} onChange={(e) => select(e.target.value)}>
              <option value="">All providers</option>
              {distinct(records.map((m) => m.c.provider)).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
            <Select aria-label="CDI status" value={filter} onChange={(e) => narrow(e.target.value)}>
              {['All statuses', ...distinct(records.map((x) => x.status))].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
          </div>
        </div>
        <Sheet
          label={phaseLabel(timing)}
          rows={list}
          id={(m) => m.c.id}
          unit={pre ? 'visits' : 'encounters'}
          onRow={launch}
          size={8}
          empty={
            <Empty title="No matching visits">
              <p>Clear the search or select another review period.</p>
              <Button
                onClick={() => {
                  search('')
                  sessionStorage.removeItem('aster.cdi.' + actor.id + year + timing)
                  narrow('All statuses')
                  select('')
                }}
              >
                Clear filters
              </Button>
            </Empty>
          }
          columns={[
            {
              name: 'Patient',
              sort: (m) => m.c.name,
              render: (m) => <Member chart={m.c} click={() => launch(m)} />,
            },
            {
              name: pre ? 'Appointment' : 'Date of service',
              sort: (m) => m.date,
              render: (m) => (
                <>
                  {dateText(m.date)}
                  <small>
                    {pre
                      ? m.date.startsWith(String(year))
                        ? 'Upcoming'
                        : 'Next year'
                      : m.c.concurrent
                        ? 'In progress'
                        : 'Visit complete'}
                  </small>
                </>
              ),
            },
            {
              name: 'Provider',
              sort: (m) => m.c.provider,
              render: (m) => (
                <>
                  {m.c.provider}
                  <small>{m.c.clinic}</small>
                </>
              ),
            },
            {
              name: pre ? 'Review topics' : 'Documentation',
              sort: (m) => m.topics.length,
              render: (m) => (
                <div className="cdi-topic">
                  {m.referral ? (
                    <>
                      <b>Coder referral</b>
                      <small>
                        {m.c.id === 'active-renal' && !m.c.findings[0].supported
                          ? 'Conflicting CKD stages'
                          : m.referral.summary}
                      </small>
                    </>
                  ) : pre ? (
                    m.topics.length ? (
                      <>
                        {m.topics[0].label}
                        {m.topics.length > 1 && <small>+{m.topics.length - 1} more</small>}
                      </>
                    ) : (
                      'Chart review'
                    )
                  ) : m.c.concurrent ? (
                    m.c.findings[0].supported ? (
                      m.c.id === 'active-renal' ? (
                        'Signed addendum'
                      ) : (
                        'Signed note'
                      )
                    ) : (
                      'Conflicting CKD stages'
                    )
                  ) : (
                    m.topics.length + (m.topics.length === 1 ? ' finding' : ' findings')
                  )}
                </div>
              ),
            },
            {
              name: 'Status',
              sort: (m) => m.status,
              render: (m) => (
                <>
                  <StatusTag status={m.status} />
                  {(m.locked || m.next || m.done) && (
                    <small>
                      {m.done && m.next && !m.locked && m.status === 'Completed'
                        ? (m.next.status === 'Queued' ? 'Awaiting response' : m.next.status) + ' · '
                        : ''}
                      {fullName(state, m.locked?.by || m.next?.owner || m.done?.by)}
                    </small>
                  )}
                </>
              ),
            },
            {
              name: 'Action',
              className: 'buttons',
              render: (m) => (
                <Button className="sm" variant={m.referral ? 'soft' : 'secondary'} onClick={() => launch(m)}>
                  {!can || m.locked || m.status === 'In audit' ? 'View' : m.done ? 'Revisit' : 'Review'}
                  <ChevronRight size={15} />
                </Button>
              ),
            },
          ]}
        />
      </section>
      <p className="helper-line">
        <CalendarDays size={16} /> Training date · {dateText(snapshotDay)} · CDI records documentation
        questions. Only coding review can stage a claim change.
      </p>
    </>
  )
}

type Result = 'Prepare' | 'Dismiss' | 'Change'
function Prepare({
  c,
  timing,
  f,
  result,
  close,
  saved,
}: {
  c: Chart
  timing: Timing
  f: Finding
  result: Result
  close: () => void
  saved: () => void
}) {
  const { state, send } = useWorkspace()
  const date = phaseDate(c, state.reviews[c.id], timing)!
  const [text, write] = useState(() => draftQuery(c, f, timing))
  const [reason, note] = useState(''),
    [code, change] = useState(''),
    [busy, setBusy] = useState(false)
  const pre = timing === 'Pre-visit',
    dismiss = result === 'Dismiss',
    alt = result === 'Change'
  const issue = dismiss ? '' : queryIssue(text)
  const title = dismiss
    ? pre
      ? 'No reminder needed'
      : 'No clarification needed'
    : alt
      ? 'Change review topic'
      : pre
        ? 'Prepare visit reminder'
        : 'Prepare clarification'
  async function submit() {
    setBusy(true)
    const answer = await send(
      {
        type: 'screenCdi',
        chart: c.id,
        finding: f.id,
        timing,
        result,
        reason,
        code: alt ? code : undefined,
        text: dismiss ? undefined : text,
      },
      dismiss ? 'CDI disposition saved' : 'Draft saved for review',
    )
    setBusy(false)
    if (answer) saved()
  }
  return (
    <Modal
      wide
      title={title}
      description={c.name + ' · ' + dateText(date) + ' · ' + c.provider}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            disabled={busy || !reason.trim() || !!issue || (alt && !code)}
            variant="primary"
            onClick={submit}
          >
            {dismiss ? 'Save disposition' : 'Save draft'}
          </Button>
        </>
      }
    >
      <div className="flow">
        <strong>{f.label}</strong>
        {alt && (
          <>
            <p className="minor">
              Select an alternate code for internal tracking. Keep billing codes out of the clinical question.
            </p>
            <CodeSearch f={f} date={date} sex={c.sex} value={code} onChange={change} />
          </>
        )}
        <Field label="Internal rationale">
          <textarea
            rows={2}
            maxLength={2000}
            placeholder={dismiss ? 'Why is follow-up unnecessary?' : 'What in the record warrants review?'}
            value={reason}
            onChange={(e) => note(e.target.value)}
          />
        </Field>
        {!dismiss && (
          <>
            <Field label="Provider-facing question">
              <textarea rows={8} maxLength={4000} value={text} onChange={(e) => write(e.target.value)} />
            </Field>
            <Notice tone={issue ? 'warning' : 'info'}>
              {issue ||
                'Check the dates, source wording and relevance. Allow an independent assessment, including absence and uncertainty. Only the question is queued in this simulation.'}
            </Notice>
          </>
        )}
      </div>
    </Modal>
  )
}
export function CdiReview({ timing }: { timing: Timing }) {
  const { state, screen, go } = useWorkspace()
  const c = allCharts(state).find((x) => x.id === screen.id)
  if (!c || !phaseAvailable(c, state.reviews[c.id], timing))
    return (
      <Empty title="Review unavailable">
        <p>Select a chart with a matching appointment or service date.</p>
        <Button onClick={() => go('cdi', phaseId(timing))}>CDI review</Button>
      </Empty>
    )
  return <Documentation c={c} timing={timing} />
}

function Documentation({ c, timing }: { c: Chart; timing: Timing }) {
  const { state, actor, screen, send, go, notify } = useWorkspace()
  const r = state.reviews[c.id],
    pre = timing === 'Pre-visit'
  const date = phaseDate(c, r, timing)!
  const topics = reviewCandidates(state, c, timing)
  const first =
    topics.find((f) => f.id === screen.focus) ||
    topics.find((f) => workItem(state, c, f, timing)?.type === 'CDI review') ||
    topics[0]
  const [selected, select] = useState(first?.id)
  const f = topics.find((f) => f.id === selected) || first
  const refs = f ? evidence(c, f) : []
  const [focus, locate] = useState({ line: f?.evidence[0] || '', stamp: 0 })
  const [docId, setDoc] = useState(refs[0]?.doc.id || c.documents[0].id)
  const doc = c.documents.find((x) => x.id === docId) || c.documents[0]
  const [expanded, expand] = useState(false),
    [tab, switchTo] = useState<'CDI review' | 'Patient chart'>('CDI review')
  const [now, tick] = useState(Date.now),
    [dialog, show] = useState<'brief' | 'history' | 'edit' | 'finish' | 'schedule' | Result>()
  const close = () => show(undefined)
  const active = currentLock(r, now)
  const eligible = canDocument(actor) && (r.status !== 'In audit' || pre)
  const mine = !!active && active.by === actor.id && active.token === sessionToken && active.timing === timing
  const edit = eligible && mine
  const done = lastCdiReview(c, r, timing)
  const item = f && workItem(state, c, f, timing)
  const available = item ? canManageTask(state, item, actor) : true
  const pending = item && item.type === 'CDI review' && activeTask(item)
  const blocker = cdiBlocker(state, c, timing)
  const canAsk = f && hasIndicators(c, f, timing)
  const canScreen = f && edit && available && (!item || pending)
  const back = () => go('cdi', phaseId(timing))
  function acquire() {
    void send({ type: 'acquire', chart: c.id, timing })
  }
  useEffect(() => {
    if (eligible && !currentLock(r)) acquire()
    const timer = window.setInterval(() => tick(Date.now()), 5000)
    return () => {
      clearInterval(timer)
      if (eligible) void send({ type: 'release', chart: c.id })
    }
  }, [c.id, send, timing])
  useEffect(() => {
    if (!mine) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void send({ type: 'renew', chart: c.id })
    }, 40000)
    return () => clearInterval(timer)
  }, [c.id, send, mine])
  const navigate = (d: Source, line = '') => {
    setDoc(d.id)
    locate((x) => ({ line, stamp: x.stamp + 1 }))
  }
  const jump = (line: string, view = true) => {
    close()
    const source = findLine(c, line)
    if (!source) return
    navigate(source.doc, line)
    if (view) {
      switchTo('Patient chart')
      if (window.innerWidth <= 900)
        requestAnimationFrame(() =>
          document
            .querySelector('.record .located, .record [data-located=true]')
            ?.scrollIntoView({ block: 'center' }),
        )
    }
  }
  const choose = (next: Finding) => {
    select(next.id)
    if (next.evidence[0]) jump(next.evidence[0], false)
    switchTo('CDI review')
  }
  const refNumber = refs.findIndex((x) => x.line.id === focus.line)
  const source = refs[refNumber]
  const amended = c.id === 'active-renal' && !!r.clarification
  const status = done ? 'Completed' : item?.status || 'Ready'
  const period = pre ? 'Scheduled visit' : 'Date of service'
  return (
    <div className="review-view cdi-case">
      <header className="review-heading">
        <div className="breadcrumb">
          <button aria-label="Back to CDI review" onClick={back}>
            <ChevronLeft size={18} />
            <span>CDI review</span>
          </button>
          <span className="slash">/</span>
          <h1>{phaseLabel(timing)}</h1>
          <StatusTag status={status} />
        </div>
        <div className="review-actions">
          <Button icon={History} onClick={() => show('history')}>
            History
          </Button>
          {pre && (
            <Button icon={CalendarDays} onClick={() => show('brief')}>
              Pre-visit brief
            </Button>
          )}
          {edit && !done && (
            <Button icon={Check} variant="primary" onClick={() => show('finish')}>
              Finish CDI review
            </Button>
          )}
          {done && (
            <Button icon={Check} variant="primary" onClick={back}>
              Back to list
            </Button>
          )}
        </div>
      </header>
      <div className="panel summary">
        <div className="patient-id">
          <h2>{c.name}</h2>
          <div className="identity">
            <span>DOB {dateText(c.dob)}</span>
            <span>{c.memberId}</span>
            <span>{c.payer}</span>
            <span>{c.provider}</span>
            <span>
              {period} <b>{dateText(date)}</b>
            </span>
          </div>
        </div>
      </div>
      {active && !mine ? (
        <Notice tone="warning">
          <b>Read only</b> · {fullName(state, active.by)} has this chart open.
        </Notice>
      ) : !eligible ? (
        <Notice>
          Read only ·{' '}
          {r.status === 'In audit' && !pre
            ? 'This encounter is in audit.'
            : 'Open this chart as a CDI specialist or combined reviewer to prepare a question.'}
        </Notice>
      ) : !mine ? (
        <Notice>
          Review lock required.{' '}
          <Button variant="link" onClick={acquire}>
            Open for review
          </Button>
        </Notice>
      ) : done ? (
        <Notice tone="success">
          <b>Review complete</b> · {fullName(state, done.by)} · {done.note}
        </Notice>
      ) : null}
      <div className="mobile-split-tabs">
        <Tabs options={['CDI review', 'Patient chart'] as const} value={tab} onChange={switchTo} />
      </div>
      <div
        className={
          'split ' +
          (expanded ? 'record-expanded ' : '') +
          (tab === 'CDI review' ? 'show-conditions' : 'show-record')
        }
      >
        <ClinicalPanel
          c={c}
          selected={f}
          doc={doc}
          navigate={navigate}
          focus={focus}
          expanded={expanded}
          expand={expand}
          canEdit={false}
          onFlag={() => {}}
          onNote={() => {}}
          showRecord={() => switchTo('Patient chart')}
          onCondition={(other, line) => {
            if (topics.some((x) => x.id === other.id)) select(other.id)
            jump(line, false)
          }}
        />
        <section className="panel split-panel conditions documentation" aria-label="Documentation review">
          <div className="condition-head">
            <div className="split-heading">
              <h2>{pre ? 'Visit preparation' : 'Documentation review'}</h2>
              {topics.length > 1 && (
                <span className="tag">
                  {topics.indexOf(f) + 1} of {topics.length}
                </span>
              )}
            </div>
            <p className="minor">
              {pre
                ? 'Prior findings need clinical reassessment. A reminder does not change a claim.'
                : 'Check the record for this date of service. A provider clarification must be documented before it can support coding.'}
            </p>
          </div>
          <div className="scroll-pane documentation-body">
            {topics.length > 1 && (
              <Field label="Review topic">
                <Select
                  aria-label="Review topic"
                  value={f.id}
                  onChange={(e) => choose(topics.find((x) => x.id === e.target.value)!)}
                >
                  {topics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.label}
                      {workItem(state, c, topic, timing)
                        ? ' · ' + workItem(state, c, topic, timing)!.status
                        : ''}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {!f ? (
              <div className="soft-block">
                <b>No flagged topics</b>
                <p>Review the chart and record a summary. No question has been prepared.</p>
              </div>
            ) : (
              <>
                <div className="doc-intro">
                  <span className="eyebrow">
                    {pre
                      ? 'Historical finding'
                      : item?.requestedBy
                        ? 'Coder referral'
                        : 'Encounter documentation'}
                  </span>
                  <h3>{f.label}</h3>
                  {item?.referral && (
                    <p>
                      <b>{fullName(state, item.requestedBy)}</b> · {item.referral}
                    </p>
                  )}
                </div>
                <div className="doc-sources">
                  <div className="spread">
                    <h4>Source evidence</h4>
                    {refs.length > 1 && (
                      <Button
                        className="sm"
                        variant="link"
                        onClick={() => jump(refs[(refNumber + 1) % refs.length].line.id)}
                      >
                        Next evidence <ChevronRight size={15} />
                      </Button>
                    )}
                  </div>
                  {source && (
                    <button className="doc-excerpt" onClick={() => jump(source.line.id)}>
                      <span>{source.line.text.replaceAll(' | ', ' · ')}</span>
                      <small>
                        {source.doc.author} · {source.section} · {dateText(source.doc.date)}
                      </small>
                    </button>
                  )}
                  {refs.map(({ doc: d, line, section }, index) => (
                    <button
                      className="doc-source"
                      key={line.id}
                      onClick={() => jump(line.id)}
                      aria-current={index === refNumber ? 'true' : undefined}
                    >
                      <FileText size={16} />
                      <span>
                        {d.title} · {dateText(d.date)}
                        <small>
                          {section}
                          {d.eligibility ? ' · ' + (issueLabels(d).join(' · ') || 'Signed') : ''}
                        </small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
                {pre && date.slice(0, 4) !== String(c.year) && (
                  <Notice>
                    Next-year appointment. Documentation from this visit cannot substantiate an earlier service
                    date.
                  </Notice>
                )}
                {canScreen && (
                  <div className="flow tight cdi-decide">
                    <h4>
                      {pre
                        ? 'Does this warrant review at the visit?'
                        : 'Is clarification needed for this encounter?'}
                    </h4>
                    {!canAsk && (
                      <p className="minor">
                        The linked sources lack a relevant clinical indicator. A billing record alone cannot
                        support a question.
                      </p>
                    )}
                    <div className="inline">
                      <Button variant="primary" disabled={!canAsk} onClick={() => show('Prepare')}>
                        {pre ? 'Yes, prepare reminder' : 'Prepare clarification'}
                      </Button>
                      <Button onClick={() => show('Dismiss')}>{pre ? 'No' : 'No clarification needed'}</Button>
                      {pre && (
                        <Button disabled={!canAsk} onClick={() => show('Change')}>
                          Change
                        </Button>
                      )}
                    </div>
                  </div>
                )}
                {item && (!pending || !available) && (
                  <div className="flow tight doc-summary">
                    <div className="spread">
                      <h4>
                        {item.type === 'Provider query'
                          ? pre
                            ? 'Visit reminder'
                            : 'Provider query'
                          : 'CDI disposition'}
                      </h4>
                      <StatusTag status={item.status} />
                    </div>
                    {item.screened && (
                      <p>
                        <b>{fullName(state, item.screened.by)}</b> · {item.screened.reason}
                      </p>
                    )}
                    {item.body && <p className="readable">{item.body}</p>}
                    {item.response && item.response !== item.screened?.reason && (
                      <p>
                        <b>{item.answeredBy || 'Resolution'}</b> · {item.response}
                      </p>
                    )}
                    {item.type === 'Provider query' && (
                      <div className="inline">
                        <Button variant="primary" icon={MessageSquare} onClick={() => show('edit')}>
                          {!edit || !available
                            ? 'View details'
                            : item.status === 'Draft'
                              ? 'Review draft'
                              : item.status === 'Queued'
                                ? 'View queued question'
                                : item.status === 'Answered'
                                  ? 'Review response'
                                  : 'View details'}
                        </Button>
                        {amended && (
                          <Button variant="link" onClick={() => jump('determination')}>
                            View signed addendum
                          </Button>
                        )}
                      </div>
                    )}
                    {!available && <p className="minor">Assigned to {fullName(state, item.owner)}.</p>}
                    {activeTask(item) && item.status === 'Queued' && (
                      <small>
                        {pre
                          ? 'Follow-up remains open for the scheduled visit.'
                          : 'Coding remains on hold pending clarification.'}
                      </small>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
          <div className="cdi-foot">
            <ClipboardCheck size={17} />
            <span>
              {actor.name} · {actor.role}
            </span>
            {topics.length > 1 && (
              <Button
                variant="link"
                className="sm"
                onClick={() => choose(topics[(topics.indexOf(f) + 1) % topics.length])}
              >
                Next topic <ChevronRight size={16} />
              </Button>
            )}
            {!edit && <LockKeyhole size={15} />}
          </div>
        </section>
      </div>
      {dialog === 'brief' && (
        <VisitBrief
          c={c}
          close={close}
          jump={jump}
          canSchedule={edit && canPlan(actor)}
          plan={() => show('schedule')}
        />
      )}
      {dialog === 'history' && <HistoryDialog c={c} close={close} jump={jump} />}
      {dialog === 'schedule' && <ScheduleDialog c={c} close={close} />}
      {dialog === 'edit' && item && (
        <EditTask t={item} close={close} schedule={() => show('schedule')} inChart />
      )}
      {f && (dialog === 'Prepare' || dialog === 'Dismiss' || dialog === 'Change') && (
        <Prepare c={c} f={f} timing={timing} result={dialog} close={close} saved={close} />
      )}
      {dialog === 'finish' &&
        (blocker ? (
          <Modal
            title="Review in progress"
            onClose={close}
            footer={
              <Button
                variant="primary"
                onClick={() => {
                  close()
                  const next = topics.find((x) => {
                    const t = workItem(state, c, x, timing)
                    return !t || t.status === 'Draft' || (activeTask(t) && t.type === 'CDI review')
                  })
                  if (next) choose(next)
                }}
              >
                Return to topic
              </Button>
            }
          >
            <Notice tone="warning">{blocker}</Notice>
          </Modal>
        ) : (
          <Confirm
            title="Finish CDI review"
            reason="Review summary"
            action="Finish review"
            onClose={close}
            placeholder="Record the evidence reviewed and any follow-up needed."
            submit={async (note) => {
              if (await send({ type: 'finishCdi', chart: c.id, timing, note })) {
                notify(phaseLabel(timing) + ' completed')
                back()
              }
            }}
          >
            <p>
              {c.name} · {dateText(date)} · {c.provider}
            </p>
            <Notice>
              Open questions remain in Follow-up. Finishing this documentation review does not assign a
              diagnosis or complete coding.
            </Notice>
          </Confirm>
        ))}
    </div>
  )
}
