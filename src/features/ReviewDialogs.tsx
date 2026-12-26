import diagnosesPath from '../domain/diagnoses.json?url'
import { useState, useEffect } from 'react'
import { CalendarPlus, Check, ChevronRight } from 'lucide-react'
import { Button, Field, Icon, Modal, Notice, SearchBox, Select } from '../ui/primitives'
import {
  dateText,
  flagTypes,
  fullName,
  reasons,
  snapshotDay,
  timeText,
  visit,
  type Audit,
  type Chart,
  type Finding,
  type Opinion,
  type Outcome,
  type Source,
} from '../domain/types'
import { ageAt, hccText, modelDescription, normalize, raf, scoreReview } from '../domain/risk'
import { destination } from '../domain/review'
import { useWorkspace } from '../session'

type Close = { close: () => void }
type Input = Close & { c: Chart }
export function RiskDetail({ c, close }: Input) {
  const { state } = useWorkspace()
  const { current, original, possible } = scoreReview(c, state.reviews[c.id], state.tasks)
  return (
    <Modal title="RAF breakdown" onClose={close} footer={<Button onClick={close}>Done</Button>}>
      <div className="flow">
        <div>
          <strong>{modelDescription}</strong>
          <p className="muted">
            {c.name} · {c.sex} · Age {ageAt(c.dob)} at Feb 1, 2026
          </p>
        </div>
        <div className="value-stack">
          {current.parts.map((p) => (
            <div key={p.key}>
              <span>
                {p.key.startsWith('HCC') ? p.key.replace('HCC', 'HCC ') + ' · ' : ''}
                {p.label}
              </span>
              <strong>{raf(p.factor)}</strong>
            </div>
          ))}
          <div>
            <b>Total RAF</b>
            <b>{raf(current.total)}</b>
          </div>
        </div>
        {current.suppressed.map((s) => (
          <Notice key={s.n}>
            HCC {s.higher} takes precedence over HCC {s.n}. Only the higher category contributes to this score.
          </Notice>
        ))}
        <div className="value-stack">
          <div>
            <span>Before review</span>
            <strong>{raf(original.total)}</strong>
          </div>
          <div>
            <span>If all remaining gaps were supported</span>
            <strong>{raf(possible.total)}</strong>
          </div>
        </div>
        <p className="muted">
          Total RAF includes demographics, eligible claims, staged additions and deletions, interactions and
          disease-count factors. Category amounts show individual changes against the original claim set. They
          can overlap and should not be added together. Prospective questions remain open until follow-up
          closes.
        </p>
        <Notice>
          Illustrative raw score. Both review years use the 2026 community non-dual aged model, with no original
          disability. No payment adjustment or normalization is applied.
        </Notice>
      </div>
    </Modal>
  )
}
function CodeSearch({
  f,
  sex,
  value,
  onChange,
}: {
  f: Finding
  sex: Chart['sex']
  value: string
  onChange: (v: string) => void
}) {
  const [list, set] = useState<Record<string, string>>({})
  const [q, query] = useState(f.code.slice(0, 3))
  const [error, fail] = useState(false)
  useEffect(() => {
    const ctrl = new AbortController()
    void fetch(diagnosesPath, { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw Error('Dictionary unavailable')
        return r.json()
      })
      .then(set)
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [])
  const phrase = q.toLowerCase().trim()
  const matched = Object.entries(list)
    .filter(
      ([icd, text]) => icd !== f.code && (icd.includes(normalize(q)) || text.toLowerCase().includes(phrase)),
    )
    .slice(0, 28)
  return (
    <div className="flow tight">
      <SearchBox
        value={q}
        onChange={(v) => {
          query(v)
          onChange('')
        }}
        placeholder="Search ICD-10-CM or condition"
      />
      <div className="code-search">
        {matched.map(([code, name]) => (
          <button key={code} className={value === code ? 'chosen' : ''} onClick={() => onChange(code)}>
            <strong>{code}</strong>
            <span>
              {name}
              <small>{hccText(code, sex)}</small>
            </span>
            {value === code && <Check size={17} />}
          </button>
        ))}
        {!matched.length && (
          <p className="muted">
            {error
              ? 'Could not load the code list. Close and reopen this window to retry.'
              : Object.keys(list).length
                ? 'No matching V28 codes.'
                : 'Loading code list…'}
          </p>
        )}
      </div>
    </div>
  )
}
export function DecisionDialog({
  c,
  f,
  close,
  action,
  decide,
}: Input & {
  f: Finding
  action: Opinion
  decide: (args: { reason?: (typeof reasons)[number]; code?: string; comment?: string }) => Promise<void>
}) {
  const [reason, select] = useState<(typeof reasons)[number]>()
  const [code, change] = useState(''),
    [comment, write] = useState(''),
    [confirmed, set] = useState(false)
  const { state } = useWorkspace()
  const mandatory = action === 'Change' || (action === 'Disagree' && reason === 'Other')
  const valid =
    (!mandatory || comment.trim()) &&
    (action !== 'Change' || code) &&
    (action !== 'Disagree' || reason) &&
    (action !== 'Delete' || confirmed)
  const route = destination(c, state.reviews[c.id], { action, reason, at: '', by: '', aiShown: false })
  return (
    <Modal
      title={
        action === 'Delete'
          ? 'Review deletion'
          : action === 'Change'
            ? 'Change proposed code'
            : action === 'No'
              ? 'Decline prospective review'
              : 'Disagree with addition'
      }
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            disabled={!valid}
            variant={action === 'Delete' ? 'danger' : 'primary'}
            onClick={() =>
              decide({
                reason,
                code: code || undefined,
                comment:
                  comment.trim() ||
                  (action === 'Delete'
                    ? 'Calendar-year review complete. No supporting documentation found.'
                    : undefined),
              })
            }
          >
            {action === 'Delete' ? 'Stage deletion' : reason === 'Other' ? 'Send to audit' : 'Save decision'}
          </Button>
        </>
      }
    >
      <div className="flow">
        <strong>
          {f.code} · {f.label}
        </strong>
        {action === 'Delete' && (
          <>
            <Notice tone="warning">
              The claim will be staged for a deletion export at completion. No data is submitted to a payer.
            </Notice>
            <label>
              <input type="checkbox" checked={confirmed} onChange={(e) => set(e.target.checked)} />I checked the{' '}
              {c.year} record and found no qualifying support for this condition.
            </label>
          </>
        )}
        {action === 'Disagree' && (
          <fieldset className="choices">
            <legend>Reason for disagreement</legend>
            {reasons.map((k) => (
              <label key={k}>
                <input type="radio" name="reason" checked={reason === k} onChange={() => select(k)} />
                {k}
              </label>
            ))}
          </fieldset>
        )}
        {action === 'Change' && (
          <>
            <p className="muted">
              Choose a mapped alternative for the treating clinician to evaluate. This does not add the code to
              a claim.
            </p>
            <CodeSearch value={code} onChange={change} f={f} sex={c.sex} />
          </>
        )}
        {action === 'No' && (
          <p>The condition will stay in the review history. No provider task will be created.</p>
        )}
        <Field label={mandatory ? 'Comments required' : 'Comments (optional)'}>
          <textarea
            value={comment}
            maxLength={2000}
            onChange={(e) => write(e.target.value)}
            placeholder="Document the rationale for your decision…"
            rows={3}
          />
        </Field>
        {(reason || action === 'Change') && (
          <Notice>
            {route === 'Audits'
              ? 'This chart will go to an auditor for review.'
              : route === 'Record only'
                ? 'No further action will be created.'
                : 'At completion this will create a ' + route.toLowerCase() + ' task.'}
          </Notice>
        )}
      </div>
    </Modal>
  )
}
export function RoutingDialog({
  close,
  c,
  doc,
  flag,
  done,
}: Input & { doc: Source; flag: boolean; done: () => void }) {
  const { send } = useWorkspace()
  const [to, choose] = useState<'Auditor' | 'Manager'>('Auditor')
  const [reason, set] = useState<(typeof flagTypes)[number]>(flagTypes[0])
  const [comment, write] = useState('')
  const required = !flag || ['Provider education', 'Other documentation issue'].includes(reason)
  async function submit() {
    const result = flag
      ? await send({ type: 'flag', chart: c.id, doc: doc.id, reason, comment: comment.trim() || undefined, to })
      : await send({ type: 'escalate', chart: c.id, reason: comment.trim(), to })
    if (result) done()
  }
  return (
    <Modal
      title={flag ? 'Flag documentation' : 'Send to audit'}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={required && !comment.trim()} onClick={submit}>
            {flag ? 'Flag and route' : 'Send to audit'}
          </Button>
        </>
      }
    >
      <div className="flow">
        <p>
          {c.name} · {flag ? doc.title + ' · ' + dateText(doc.date) : c.memberId}
        </p>
        {flag && (
          <Field label="Documentation issue">
            <Select value={reason} onChange={(e) => set(e.target.value as typeof reason)}>
              {flagTypes.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Route to">
          <Select value={to} onChange={(e) => choose(e.target.value as typeof to)}>
            <option>Auditor</option>
            <option>Manager</option>
          </Select>
        </Field>
        <Field label={required ? 'Review instructions' : 'Comments (optional)'}>
          <textarea
            rows={4}
            maxLength={2000}
            placeholder="What should the reviewer check?"
            value={comment}
            onChange={(e) => write(e.target.value)}
          />
        </Field>
        <Notice>
          The chart will pause in the audit queue. All current decisions and evidence links are retained.
        </Notice>
      </div>
    </Modal>
  )
}
export function FinalizeDialog({
  c,
  close,
  select,
  finish,
  outcomes,
}: Input & {
  select: (f: Finding) => void
  finish: (next: boolean) => void
  outcomes: Record<string, Outcome>
}) {
  const { state, next } = useWorkspace()
  const r = state.reviews[c.id]
  const remaining = c.findings.filter((f) => !outcomes[f.id])
  const ready = !remaining.length
  return (
    <Modal
      title={ready ? 'Complete review' : 'Review remaining conditions'}
      onClose={close}
      wide
      footer={
        ready ? (
          <>
            <Button onClick={close}>Back</Button>
            {next(c.id) && <Button onClick={() => finish(true)}>Complete & next</Button>}
            <Button variant="primary" onClick={() => finish(false)} icon={Check}>
              Confirm completion
            </Button>
          </>
        ) : (
          <>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" onClick={() => select(remaining[0])}>
              Review next finding
            </Button>
          </>
        )
      }
    >
      <div className="flow">
        <div>
          <strong>
            {c.name} · {c.year}
          </strong>
          <p className="muted">
            {ready
              ? 'Confirm the decisions below to finalize this chart.'
              : remaining.length + ' of ' + c.findings.length + ' findings still need a decision.'}
          </p>
        </div>
        <div className="decision-list">
          {c.findings.map((f) => {
            const d = outcomes[f.id]
            return (
              <button key={f.id} onClick={() => select(f)}>
                <Icon bucket={f.bucket} />
                <span>
                  <b>{f.code}</b> {f.label}
                  {d && (
                    <small>{d.automatic || destination(c, r, d) + (d.comment ? ' · ' + d.comment : '')}</small>
                  )}
                </span>
                <strong>{d ? (d.automatic ? 'Rule applied' : d.action) : 'Open'}</strong>
                <ChevronRight size={16} />
              </button>
            )
          })}
        </div>
        {ready && (
          <Notice>
            Completion locks this review for coding. Eligible changes enter worklists for follow-up or export.
            Nothing is sent outside this demo.
          </Notice>
        )}
      </div>
    </Modal>
  )
}
export function AuditDialog({ c, audit, close, done }: Input & { audit: Audit; done: () => void }) {
  const { state, send, actor } = useWorkspace()
  const r = state.reviews[c.id]
  const [result, choose] = useState<Audit['result']>(r.completed ? 'Passed' : 'Resolved')
  const [text, write] = useState(''),
    [selected, mark] = useState<string[]>([])
  const independent = r.completedBy !== actor.id
  return (
    <Modal
      title="Audit disposition"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!text.trim() || !result || (result === 'Passed' && !independent)}
            onClick={async () => {
              if (
                result &&
                (await send({
                  type: 'audit',
                  chart: c.id,
                  audit: audit.id,
                  result,
                  feedback: text,
                  findings: result === 'Returned' ? selected : [],
                }))
              )
                done()
            }}
          >
            Save audit
          </Button>
        </>
      }
    >
      <div className="flow">
        <Notice>
          {audit.source} · {audit.reason}
        </Notice>
        <Field label="Outcome">
          <Select value={result} onChange={(e) => choose(e.target.value as Audit['result'])}>
            {r.completed ? (
              <option value="Passed">Pass review</option>
            ) : (
              <option value="Resolved">Resolve and resume coding</option>
            )}
            <option value="Returned">Return for correction</option>
          </Select>
        </Field>
        {!independent && result === 'Passed' && (
          <Notice tone="warning">A different person must sign off on this review.</Notice>
        )}
        {result === 'Returned' && (
          <fieldset className="choices">
            <legend>Reopen decisions for correction</legend>
            {c.findings
              .filter((f) => r.decisions[f.id])
              .map((f) => (
                <label key={f.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(f.id)}
                    onChange={(e) =>
                      mark(e.target.checked ? [...selected, f.id] : selected.filter((x) => x !== f.id))
                    }
                  />
                  {f.code} · {f.label}
                </label>
              ))}
            <small>Unchecked decisions are preserved. The prior review remains in audit history.</small>
          </fieldset>
        )}
        <Field label="Feedback">
          <textarea
            value={text}
            maxLength={2200}
            onChange={(e) => write(e.target.value)}
            rows={4}
            placeholder="Summarize your evidence check or requested corrections…"
          />
        </Field>
      </div>
    </Modal>
  )
}
export function HistoryDialog({ c, close, jump }: Input & { jump: (line: string) => void }) {
  const { state } = useWorkspace()
  const r = state.reviews[c.id]
  return (
    <Modal title="Notes & history" onClose={close} wide>
      <div className="flow">
        <p className="muted">
          {c.name} · {c.memberId} · {c.year}
        </p>
        {r.note && <Notice>{r.note}</Notice>}
        {!!r.notes?.length && (
          <>
            <h3>Review notes</h3>
            {r.notes.map((n) => (
              <div key={n.at} className="annotation">
                <p>{n.body}</p>
                <small>
                  {fullName(state, n.by)} · {timeText(n.at)}
                </small>
                {n.line && (
                  <Button variant="link" onClick={() => jump(n.line!)}>
                    Locate evidence
                  </Button>
                )}
              </div>
            ))}
          </>
        )}
        <h3>Activity</h3>
        <div className="activity">
          {state.events
            .filter((e) => e.chart === c.id)
            .map((e, i) => (
              <div key={i}>
                <b>{e.title}</b>
                <p>{e.detail}</p>
                <small>
                  {fullName(state, e.by)} · {timeText(e.at)}
                </small>
              </div>
            ))}
          <div>
            <b>Chart received</b>
            <p>
              {c.clinic} · {c.payer}
            </p>
            <small>{dateText(c.received)}</small>
          </div>
        </div>
      </div>
    </Modal>
  )
}
export function ScheduleDialog({ c, close }: Input) {
  const { send, state } = useWorkspace()
  const [date, change] = useState(visit(c, state.reviews[c.id]) || '')
  return (
    <Modal
      title="Schedule a visit"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            icon={CalendarPlus}
            disabled={date <= snapshotDay || date > '2027-12-31'}
            onClick={async () => {
              if (
                await send(
                  { type: 'schedule', appointments: [{ memberId: c.memberId, date }] },
                  'Visit scheduled',
                )
              )
                close()
            }}
          >
            Save visit
          </Button>
        </>
      }
    >
      <div className="flow">
        <p>
          <strong>{c.name}</strong> · {c.memberId}
          <br />
          {c.clinic} · {c.provider}
        </p>
        <Field label="Appointment date">
          <input
            type="date"
            value={date}
            min="2026-12-27"
            max="2027-12-31"
            onChange={(e) => change(e.target.value)}
          />
        </Field>
        <Notice>
          Dates follow the Dec 26, 2026 demo snapshot. Scheduling here closes outreach and turns prospective
          holds into query drafts. No appointment is booked externally.
        </Notice>
      </div>
    </Modal>
  )
}
