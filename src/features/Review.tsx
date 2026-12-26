import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  Ellipsis,
  FileDown,
  History,
  NotebookPen,
  PauseCircle,
  Printer,
  ShieldCheck,
  SkipForward,
  SquareArrowOutUpRight,
  X,
  Eye,
  EyeOff,
  ListChecks,
} from 'lucide-react'
import { title, useWorkspace, sessionToken } from '../session'
import {
  type Chart,
  type Finding,
  type Opinion,
  type Bucket,
  type Source,
  assignee,
  canAudit,
  management,
  bucketLabels,
  buckets,
  dateText,
  fullName,
  isFinal,
  visit,
  reasons,
} from '../domain/types'
import {
  canWork,
  canEdit,
  decisionLabel,
  derived,
  currentLock,
  findLine,
  evidence,
  allCharts,
} from '../domain/review'
import { raf, scoreReview } from '../domain/risk'
import { Button, Confirm, Empty, Icon, Notice, StatusTag, Tabs } from '../ui/primitives'
import { VisitBrief } from './VisitBrief'
import { ClinicalPanel } from './ClinicalPanel'
import { ConditionPanel } from './ConditionPanel'
import {
  AuditDialog,
  DecisionDialog,
  FinalizeDialog,
  HistoryDialog,
  RiskDetail,
  RoutingDialog,
  ScheduleDialog,
} from './ReviewDialogs'
import { downloadReview } from '../domain/downloads'

type Dialog =
  | 'risk'
  | 'pend'
  | 'audit'
  | 'flag'
  | 'complete'
  | 'history'
  | 'brief'
  | 'decision'
  | 'route'
  | 'note'
  | 'schedule'
  | 'override'
  | 'coverage'
  | 'next'
  | 'endCoverage'
  | 'startAudit'
type Focus = { line: string; stamp: number }
function patientName(c: Chart) {
  return c.name + ' · ' + c.memberId
}
export function ReviewPage() {
  const { state, screen, go, actor } = useWorkspace()
  const c = allCharts(state).find((c) => c.id === screen.id)
  if (!c)
    return (
      <Empty title="Chart unavailable">
        <p>This chart is no longer in the current workspace.</p>
        <Button onClick={() => go('queue')}>Work queue</Button>
      </Empty>
    )
  return <Review key={actor.id + c.id} c={c} />
}
function Review({ c }: { c: Chart }) {
  const { state, actor, screen, go, open, send, notify, next } = useWorkspace()
  const r = state.reviews[c.id]
  const [now, setNow] = useState(Date.now)
  const [dialog, show] = useState<Dialog>()
  const [expanded, expand] = useState(false)
  const [mobile, setMobile] = useState<'Conditions' | 'Patient chart'>('Conditions')
  const [more, setMore] = useState(false),
    [hideAI, toggleAI] = useState(() => localStorage.getItem('aster.hideAI') === '1')
  const [action, setAction] = useState<Opinion>('Validate')
  const [line, noteLine] = useState<string>()
  const audit = state.audits.find((a) => a.chart === c.id && !a.result)
  const lock = currentLock(r, now)
  const owned = lock?.by === actor.id && lock.token === sessionToken
  const readonly = isFinal(r) || !canWork(r, actor) || (!!lock && !owned)
  const writable = !!owned && canEdit(r, actor),
    auditing = !!owned && !!audit && canAudit(actor)
  const outcomes = useMemo(() => derived(c, r, state.settings.threshold), [c, r, state.settings.threshold])
  const flagged = audit?.doc ? c.documents.find((d) => d.id === audit.doc) : undefined
  const flaggedLine = (f: Finding) => (flagged ? evidence(c, f).findIndex((x) => x.doc.id === flagged.id) : -1)
  const [selectedId, select] = useState<string | undefined>(
    () =>
      c.findings.find((f) => f.id === screen.focus)?.id ||
      c.findings.find((f) => f.id === audit?.finding || flaggedLine(f) >= 0)?.id ||
      c.findings.find((f) => r.reopened?.includes(f.id) && !outcomes[f.id])?.id ||
      c.findings.find((f) => !outcomes[f.id])?.id ||
      c.findings[0].id,
  )
  const selected = c.findings.find((f) => f.id === selectedId)
  const [index, changeIndex] = useState(() =>
    selected && !screen.focus ? Math.max(0, flaggedLine(selected)) : 0,
  )
  const [docId, setDoc] = useState(() =>
    !screen.focus && flagged ? flagged.id : selected ? evidence(c, selected)[index]?.doc.id : c.documents[0].id,
  )
  const doc = c.documents.find((d) => d.id === docId) || c.documents[0]
  const interacted = useRef(!!screen.focus)
  const [focus, locate] = useState<Focus>(() => ({
    line:
      !screen.focus && flagged && (!selected || flaggedLine(selected) < 0)
        ? ''
        : selected?.evidence[index] || '',
    stamp: 0,
  }))
  const risk = useMemo(() => scoreReview(c, r, state.tasks), [c, r, state.tasks])
  const eligible = canWork(r, actor)
  const held = useRef(false)
  const close = () => show(undefined)
  const returnTo = screen.from && screen.from !== 'review' ? screen.from : 'queue'
  const back = () => go(returnTo)
  const acquire = useCallback(async () => {
    const response = await send({ type: 'acquire', chart: c.id })
    if (response) held.current = true
    setNow(Date.now())
  }, [c.id, send])
  useEffect(() => {
    if (eligible && !currentLock(r)) void acquire()
    const interval = window.setInterval(() => setNow(Date.now()), 5000)
    return () => {
      clearInterval(interval)
      if (held.current || eligible) void send({ type: 'release', chart: c.id })
    }
  }, [c.id, send])
  useEffect(() => {
    if (!owned) return
    const renew = window.setInterval(() => {
      if (document.visibilityState === 'visible') void send({ type: 'renew', chart: c.id })
    }, 40000)
    return () => clearInterval(renew)
  }, [owned, c.id, send])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') setMore(false)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [])
  useEffect(() => {
    if (!window.matchMedia('(max-width:900px)').matches || !interacted.current) return
    const target =
      mobile === 'Patient chart'
        ? document.querySelector<HTMLElement>('.record .located') ||
          document.querySelector<HTMLElement>('.record')
        : document.querySelector<HTMLElement>('.condition.active') ||
          document.querySelector<HTMLElement>('.conditions')
    if (target) target.scrollIntoView({ block: mobile === 'Patient chart' && focus.line ? 'center' : 'start' })
  }, [selectedId, mobile, mobile === 'Patient chart' ? focus : null])
  function jumpFromDialog(line: string) {
    close()
    const f = c.findings.find((f) => f.evidence.includes(line))
    if (f) {
      select(f.id)
      changeIndex(f.evidence.indexOf(line))
    }
    jump(line)
  }
  function switchMobile(tab: 'Conditions' | 'Patient chart') {
    interacted.current = true
    setMobile(tab)
  }
  function navigate(d: Source, line = '') {
    setDoc(d.id)
    locate((x) => ({ line, stamp: x.stamp + 1 }))
  }
  function jump(line: string, switchView = true) {
    const ref = findLine(c, line)
    if (ref) {
      navigate(ref.doc, line)
      if (switchView) switchMobile('Patient chart')
    }
  }
  function choose(f?: Finding, scroll = true) {
    expand(false)
    select(f?.id)
    changeIndex(0)
    if (f && scroll) jump(f.evidence[0], false)
    switchMobile('Conditions')
  }
  function changeRef(pos: number, jumpTo = false) {
    if (!selected) return
    changeIndex(pos)
    jump(selected.evidence[pos], jumpTo)
  }
  function nextPatient() {
    const n = next(c.id)
    if (n) open(n)
    else {
      notify('No other available charts.')
      go('queue')
    }
  }
  function act(a: Opinion) {
    setAction(a)
    if (['Delete', 'Disagree', 'No', 'Change'].includes(a)) show('decision')
    else void decide(a)
  }
  async function decide(
    a: Opinion,
    args: { reason?: (typeof reasons)[number]; code?: string; comment?: string } = {},
  ) {
    if (!selected) return
    const response = await send({
      type: 'decide',
      chart: c.id,
      finding: selected.id,
      action: a,
      checkedCalendarYear: a === 'Delete' || undefined,
      aiShown: state.settings.ai && !hideAI,
      ...args,
    })
    if (!response) return
    close()
    const updated = response.reviews[c.id]
    if (updated.status === 'In audit') {
      notify('Chart sent for audit')
      back()
      return
    }
    const done = derived(c, updated, response.settings.threshold)
    const current = c.findings.indexOf(selected)
    const another = [...c.findings.slice(current + 1), ...c.findings.slice(0, current)].find((f) => !done[f.id])
    if (another) choose(another)
    else notify('All findings reviewed. Confirm completion to finalize.')
  }
  async function finish(nextOne: boolean) {
    const result = await send({ type: 'complete', chart: c.id })
    if (!result) return
    close()
    notify(
      result.reviews[c.id].status === 'In audit'
        ? 'Review routed to the audit queue.'
        : 'Review completed for ' + c.name,
    )
    if (nextOne) nextPatient()
    else go('queue')
  }
  function note(id?: string) {
    noteLine(id)
    show('note')
  }
  function option(k: Dialog) {
    setMore(false)
    show(k)
  }
  function filterBucket(b: Bucket) {
    const matching = c.findings.filter((f) => f.bucket === b)
    const f = matching.find((f) => !outcomes[f.id]) || matching[0]
    if (f) choose(f)
  }
  const hasOther = canEdit(r, actor) && next(c.id)
  const isLocked = lock && !owned
  const unlockable = management(actor) && isLocked
  const coverable =
    actor.role === 'CDI Coder' &&
    !!r.owner &&
    r.owner !== actor.id &&
    !r.cover &&
    !lock &&
    !isFinal(r) &&
    !audit
  const hasNotes = !!r.notes?.length
  const editableHeader = !readonly && r.status !== 'In audit'
  const print = () => {
    setMore(false)
    window.print()
  }
  return (
    <div className="review-view">
      <header className="review-heading">
        <div className="breadcrumb">
          <button onClick={back}>
            <ChevronLeft size={18} />
            <span>{title[returnTo]}</span>
          </button>
          <span className="slash">/</span>
          <h1>Chart review</h1>
          <StatusTag status={r.status} />
        </div>
        <div className="review-actions">
          {editableHeader && (
            <>
              <Button icon={PauseCircle} disabled={!writable} onClick={() => show('pend')}>
                Pend
              </Button>
              <Button icon={SquareArrowOutUpRight} disabled={!writable} onClick={() => show('route')}>
                Send to audit
              </Button>
              <Button icon={Check} variant="primary" disabled={!writable} onClick={() => show('complete')}>
                Complete review
              </Button>
            </>
          )}
          {auditing && (
            <Button variant="primary" icon={ShieldCheck} onClick={() => show('audit')}>
              Record audit
            </Button>
          )}
          {isFinal(r) &&
            canAudit(actor) &&
            !state.batches.some((b) => b.keys.some((k) => k.startsWith(c.id + '/'))) && (
              <Button onClick={() => show('startAudit')} icon={ShieldCheck}>
                Start audit
              </Button>
            )}
          {hasOther && (
            <Button
              icon={SkipForward}
              aria-label="Next chart"
              title="Next chart"
              onClick={() => show('next')}
            />
          )}
          <Button
            icon={Ellipsis}
            aria-label="Review options"
            title="Review options"
            aria-expanded={more}
            onClick={() => setMore(!more)}
          />
          {more && (
            <>
              <button
                className="dismiss-menu"
                aria-label="Close review options"
                onClick={() => setMore(false)}
              />
              <div className="menu review-menu">
                <button onClick={() => option('history')}>
                  <History />
                  Notes & history {hasNotes ? '(' + r.notes?.length + ')' : ''}
                </button>
                {writable && (
                  <button
                    onClick={() => {
                      setMore(false)
                      note()
                    }}
                  >
                    <NotebookPen />
                    Add review note
                  </button>
                )}
                {c.year === 2026 && (
                  <button onClick={() => option('brief')}>
                    <CalendarDays />
                    Pre-visit brief
                  </button>
                )}
                <button onClick={() => option('risk')}>
                  <ListChecks />
                  RAF breakdown
                </button>
                {!isLocked && actor.role !== 'Auditor' && c.year === 2026 && (
                  <button onClick={() => option('schedule')}>
                    <CalendarDays />
                    {visit(c, r) ? 'Reschedule visit' : 'Schedule visit'}
                  </button>
                )}
                {state.settings.ai && (
                  <button
                    onClick={() => {
                      setMore(false)
                      toggleAI(!hideAI)
                      localStorage.setItem('aster.hideAI', hideAI ? '0' : '1')
                    }}
                  >
                    {hideAI ? <Eye /> : <EyeOff />}
                    {hideAI ? 'Show' : 'Hide'} simulated AI
                  </button>
                )}
                {writable && r.cover && (
                  <button onClick={() => option('endCoverage')}>
                    <X />
                    End coverage
                  </button>
                )}
                <button
                  onClick={() => {
                    downloadReview(c, state)
                    setMore(false)
                  }}
                >
                  <FileDown />
                  Download worksheet
                </button>
                <button onClick={print}>
                  <Printer />
                  Print review
                </button>
                {next(c.id) && (
                  <button onClick={() => option('next')}>
                    <SkipForward />
                    Next chart
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </header>
      <div className="panel summary">
        <div className="patient-id">
          <h2>{c.name}</h2>
          <div className="identity">
            <span title="Date of birth" aria-label={'Date of birth ' + dateText(c.dob)}>
              {dateText(c.dob)}
            </span>
            <span>{c.memberId}</span>
            <span>{c.payer}</span>
            {c.year === 2026 ? (
              <span>
                Next visit <b>{dateText(visit(c, r))}</b>
              </span>
            ) : (
              <span>CY {c.year}</span>
            )}
          </div>
        </div>
        <div className="risk-line">
          <button className="total-raf" onClick={() => show('risk')} title="View RAF breakdown">
            <span>
              Total RAF <strong>{raf(risk.current.total)}</strong>
            </span>
            <small>
              Demographic <b>{raf(risk.current.demographic)}</b>
            </small>
          </button>
          {buckets.map((b) => {
            const n = c.findings.filter((f) => f.bucket === b).length
            return (
              <button
                key={b}
                className="risk-group"
                onClick={() => filterBucket(b)}
                disabled={!n}
                title={bucketLabels[b] + ' · Marginal RAF against the original claims'}
              >
                <Icon bucket={b} box size={21} />
                <span>
                  <strong>{bucketLabels[b]}</strong>
                  <small>
                    <b>{n}</b>
                    <span>RAF {raf(risk.bucket(b))}</span>
                  </small>
                </span>
              </button>
            )
          })}
        </div>
      </div>
      {isLocked ? (
        <Notice tone="warning">
          <div className="inline">
            <b>Read only</b>
            {fullName(state, lock.by)} has this chart open.
            {unlockable && (
              <Button variant="link" onClick={() => show('override')}>
                Release lock
              </Button>
            )}
          </div>
        </Notice>
      ) : audit ? (
        <Notice>
          <b>Audit · {audit.source}</b> {audit.reason}
          {!canAudit(actor) && ' This review is paused.'}
          {canAudit(actor) && !owned && (
            <Button variant="link" onClick={acquire}>
              Open for audit
            </Button>
          )}
        </Notice>
      ) : isFinal(r) ? (
        <Notice tone="success">
          Review finalized by {fullName(state, r.completedBy)} · {dateText(r.completed)}.{' '}
          <Button variant="link" onClick={() => show('history')}>
            View history
          </Button>
        </Notice>
      ) : !eligible ? (
        <Notice>
          Read only · Assigned to {fullName(state, assignee(r))}.{' '}
          {coverable && (
            <Button variant="link" onClick={() => show('coverage')}>
              Take coverage
            </Button>
          )}
        </Notice>
      ) : !owned ? (
        <Notice>
          Review lock required.{' '}
          <Button
            variant="link"
            onClick={async () => {
              await acquire()
              const unresolved = c.findings.find((f) => !outcomes[f.id])
              if (unresolved) choose(unresolved)
            }}
          >
            Open for review
          </Button>
        </Notice>
      ) : r.note && ['Pended', 'Returned'].includes(r.status) ? (
        <Notice tone="warning">
          <b>{r.status}</b> · {r.note}
        </Notice>
      ) : null}
      <div className="mobile-split-tabs">
        <Tabs options={['Conditions', 'Patient chart'] as const} value={mobile} onChange={switchMobile} />
      </div>
      <div
        className={
          'split ' +
          (expanded ? 'record-expanded ' : '') +
          (mobile === 'Conditions' ? 'show-conditions' : 'show-record')
        }
      >
        <ClinicalPanel
          showRecord={() => switchMobile('Patient chart')}
          c={c}
          doc={doc}
          selected={selected}
          focus={focus}
          canEdit={writable}
          navigate={navigate}
          onFlag={() => show('flag')}
          onNote={note}
          expanded={expanded}
          expand={expand}
          onCondition={(f, id) => {
            choose(f, false)
            changeIndex(Math.max(0, f.evidence.indexOf(id)))
            locate((x) => ({ line: id, stamp: x.stamp + 1 }))
          }}
        />
        <ConditionPanel
          c={c}
          r={r}
          outcomes={outcomes}
          selected={selected}
          index={index}
          writable={writable}
          hideAI={hideAI}
          onSelect={choose}
          locate={changeRef}
          onAction={act}
          undo={() =>
            selected && send({ type: 'undo', chart: c.id, finding: selected.id }, 'Decision reversed')
          }
          onNote={() => note(selected?.evidence[index])}
          onSummary={() => show('complete')}
        />
      </div>
      {dialog === 'brief' && (
        <VisitBrief
          c={c}
          close={close}
          jump={jumpFromDialog}
          canSchedule={!isLocked && actor.role !== 'Auditor'}
          plan={() => show('schedule')}
        />
      )}
      {dialog === 'risk' && <RiskDetail c={c} close={close} />}
      {dialog === 'decision' && selected && (
        <DecisionDialog
          c={c}
          f={selected}
          action={action}
          close={close}
          decide={(args) => decide(action, args)}
        />
      )}
      {dialog === 'complete' && (
        <FinalizeDialog
          c={c}
          close={close}
          outcomes={outcomes}
          finish={finish}
          select={(f) => {
            close()
            choose(f)
          }}
        />
      )}
      {dialog === 'schedule' && <ScheduleDialog c={c} close={close} />}
      {dialog === 'history' && <HistoryDialog c={c} close={close} jump={jumpFromDialog} />}
      {dialog === 'audit' && audit && (
        <AuditDialog
          c={c}
          close={close}
          audit={audit}
          done={() => {
            notify('Audit recorded')
            go('audits')
          }}
        />
      )}
      {dialog === 'startAudit' && (
        <Confirm
          title="Start a new audit"
          action="Start audit"
          onClose={close}
          reason="Reason"
          submit={async (reason) => {
            if (await send({ type: 'startAudit', chart: c.id, reason })) {
              close()
              await acquire()
            }
          }}
        >
          <p>This review will be held from new exports during audit.</p>
        </Confirm>
      )}
      {(dialog === 'route' || dialog === 'flag') && (
        <RoutingDialog
          c={c}
          close={close}
          doc={doc}
          flag={dialog === 'flag'}
          done={() => {
            notify('Chart routed for review')
            go('queue')
          }}
        />
      )}
      {dialog === 'note' && (
        <Confirm
          title="Add review note"
          onClose={close}
          action="Save note"
          reason="Internal note"
          placeholder="Add context for the review team…"
          submit={async (text) => {
            if (await send({ type: 'note', chart: c.id, text, line }, 'Review note saved')) close()
          }}
        >
          {line && <Notice>{findLine(c, line)?.line.text}</Notice>}
          <p className="muted">Use synthetic information only. Notes stay in the review history.</p>
        </Confirm>
      )}
      {dialog === 'pend' && (
        <Confirm
          title="Pend chart"
          action="Pend chart"
          onClose={close}
          reason="Reason for pending"
          placeholder="What needs follow-up?"
          submit={async (reason) => {
            if (await send({ type: 'pend', chart: c.id, reason }, 'Chart pended · Draft saved')) go('queue')
          }}
        >
          <p>Save your decisions and release {c.name}’s chart. Resume it from Pended.</p>
        </Confirm>
      )}
      {dialog === 'next' && (
        <Confirm title="Open next chart" onClose={close} action="Next chart" submit={nextPatient}>
          <p>
            Leave this chart {r.status === 'In progress' ? 'in progress' : 'in the queue'} with your decisions
            saved, and open the next available review?
          </p>
        </Confirm>
      )}
      {dialog === 'override' && (
        <Confirm
          title="Release review lock"
          danger
          onClose={close}
          action="Release lock"
          reason="Reason for releasing"
          submit={async (reason) => {
            if (await send({ type: 'override', chart: c.id, reason })) {
              close()
              await acquire()
            }
          }}
        >
          <p>The active reviewer will lose edit access. Saved decisions are retained.</p>
        </Confirm>
      )}
      {dialog === 'coverage' && (
        <Confirm
          title="Take temporary coverage"
          action="Take coverage"
          onClose={close}
          submit={async () => {
            if (await send({ type: 'assign', charts: [c.id], owner: actor.id, coverage: true })) {
              close()
              await acquire()
            }
          }}
        >
          <p>
            You’ll work this chart on behalf of {fullName(state, r.owner)}. The original assignment is retained.
          </p>
        </Confirm>
      )}
      {dialog === 'endCoverage' && (
        <Confirm
          title="End temporary coverage"
          action="End coverage"
          onClose={close}
          submit={async () => {
            if (
              (await send({ type: 'release', chart: c.id })) &&
              (await send({ type: 'endCoverage', chart: c.id }))
            )
              go('queue')
          }}
        >
          <p>Return this review and saved decisions to {fullName(state, r.owner)}.</p>
        </Confirm>
      )}
      <div className="print-sheet">
        <h1>Aster CDI · Review worksheet</h1>
        <h2>{patientName(c)}</h2>
        <p>
          {c.payer} · CY {c.year} · Total RAF {raf(risk.current.total)} · Demo only
        </p>
        {c.findings.map((f) => (
          <section key={f.id}>
            <h3>
              {f.code} · {f.label}
            </h3>
            <p>
              {outcomes[f.id]?.automatic || decisionLabel(f, outcomes[f.id]?.action) || 'Open'}{' '}
              {outcomes[f.id]?.comment}
            </p>
            {evidence(c, f).map((e) => (
              <p key={e.line.id}>
                {dateText(e.doc.date)} · {e.doc.title} — {e.line.text}
              </p>
            ))}
          </section>
        ))}
        {r.notes?.map((n) => (
          <p key={n.at}>
            {fullName(state, n.by)} — {n.body}
          </p>
        ))}
      </div>
    </div>
  )
}
