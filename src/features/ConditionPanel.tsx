import { useRef, useEffect, useState } from 'react'
import {
  Check,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CircleMinus,
  FileText,
  NotebookPen,
  PenLine,
  Plus,
  Sparkles,
  Undo2,
  X,
  ShieldCheck,
  SquareArrowOutUpRight,
} from 'lucide-react'
import {
  type Chart,
  type Finding,
  type Review,
  type Opinion,
  type Outcome,
  type Bucket,
  dateText,
  fullName,
} from '../domain/types'
import {
  actions,
  blocked,
  categoryName,
  destination,
  evidence,
  issueLabels,
  suggested,
  mayRetain,
} from '../domain/review'
import { hccText } from '../domain/risk'
import { useWorkspace } from '../session'
import { Button, Icon, Notice } from '../ui/primitives'
const actionIcons = {
  Validate: Check,
  Delete: CircleMinus,
  'Send to prospective': SquareArrowOutUpRight,
  'Add to claim': Plus,
  Disagree: X,
  Yes: Check,
  No: X,
  Change: PenLine,
}
export const groups: { title: string; buckets: Bucket[] }[] = [
  { title: 'Codes on claim', buckets: ['validated', 'delete'] },
  { title: 'Codes not on claim', buckets: ['add'] },
  { title: 'CDI prospective review', buckets: ['cdi'] },
]
type Props = {
  c: Chart
  r: Review
  outcomes: Record<string, Outcome>
  selected?: Finding
  index: number
  writable: boolean
  hideAI: boolean
  onSelect: (f?: Finding) => void
  locate: (n: number, jump?: boolean) => void
  onAction: (a: Opinion) => void
  undo: () => void
  onNote: () => void
  onSummary: () => void
}
function Condition({ props, f }: { props: Props; f: Finding }) {
  const { c, r, selected, outcomes, index, writable, hideAI, onSelect, locate, onAction, undo, onNote } = props
  const { state } = useWorkspace()
  const [why, showWhy] = useState(false)
  const [sources, showSources] = useState(false)
  const active = selected === f,
    resolved = outcomes[f.id],
    mapped = hccText(f.code, c.sex)
  const ai = state.settings.ai && !hideAI
  const refs = active ? evidence(c, f) : []
  const position = Math.min(index, refs.length - 1)
  const ref = refs[position]
  const rec = suggested(f, c)
  const blockedAction = blocked(
    c,
    f,
    f.bucket === 'add' ? 'Add to claim' : f.bucket === 'delete' ? 'Delete' : 'Validate',
  )
  const op = actions(f)
  const retainable = writable && !resolved && mayRetain(c, r, f)
  const actionLabel = (a: Opinion) => (a === 'Add to claim' && f.program ? 'Add to list' : a)
  return (
    <article
      className={['condition', f.bucket, active ? 'active' : '', resolved ? 'resolved' : ''].join(' ')}
      data-finding={f.id}
    >
      <button
        className="condition-summary"
        aria-expanded={active}
        onClick={() => onSelect(active ? undefined : f)}
      >
        {resolved ? (
          <span className="done-icon">
            <Check size={15} strokeWidth={2.4} />
          </span>
        ) : (
          <Icon bucket={f.bucket} size={21} />
        )}
        <span className="condition-name">
          <strong>{f.code}</strong>
          <span>{f.label}</span>
        </span>
        {resolved && !active ? (
          <span className="tag decision-tag" title={resolved.automatic || resolved.action}>
            {r.retained?.includes(f.id)
              ? 'Kept'
              : resolved.automatic
                ? 'Rule applied'
                : actionLabel(resolved.action)}
          </span>
        ) : (
          <span className="hcc">{mapped || f.program || 'Non-payment'}</span>
        )}
        {active ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
      </button>
      {active && (
        <div className="condition-detail">
          <div className="badges">
            <span className={'tag claim ' + (f.claim ? 'on' : 'off')}>
              {f.claim ? 'On claim' : 'Not on claim'}
            </span>
            <span className="category-label">
              <Icon bucket={f.bucket} size={16} />
              {categoryName(f)}
            </span>
            {f.program && <span className="program-name">{f.program} · Non-payment</span>}
            {f.claim && (
              <span className="claim-id">
                {f.claim.id} · {dateText(f.claim.date, false)}
              </span>
            )}
            {writable && (
              <Button
                variant="plain"
                className="sm"
                icon={NotebookPen}
                aria-label="Add review note"
                title="Add a note to this evidence"
                onClick={onNote}
              />
            )}
          </div>
          <div className="evidence-label">
            <button
              aria-expanded={sources}
              title="See all sources and eligibility"
              onClick={() => showSources(!sources)}
            >
              <span>
                {f.bucket === 'delete'
                  ? 'Claim review'
                  : f.bucket === 'cdi'
                    ? 'Historical evidence'
                    : 'Supporting evidence'}
              </span>
              {sources ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {refs.length > 0 && (
              <small>
                {position + 1} of {refs.length}
              </small>
            )}
          </div>
          {sources && (
            <ol className="evidence-trail" aria-label="Source details">
              {refs.map(({ doc, section, line }, n) => {
                const eligible = doc.kind === 'Notes' && !issueLabels(doc).length
                const issues = issueLabels(doc)
                const historical = !doc.date.startsWith(String(c.year))
                const claimDay = f.claim && doc.date === f.claim.date
                const status = historical
                  ? 'Prior year'
                  : eligible
                    ? f.claim
                      ? claimDay
                        ? 'Eligible source · Claim date'
                        : 'Eligible source · Other date'
                      : 'Eligible source'
                    : doc.kind === 'Claims'
                      ? 'Claim record'
                      : issues.join(' · ')
                return (
                  <li key={line.id + '-' + n}>
                    <button
                      onClick={() => {
                        locate(n, true)
                        showSources(false)
                      }}
                      aria-current={position === n ? 'true' : undefined}
                    >
                      <span>{n + 1}</span>
                      <span>
                        <b>
                          {dateText(doc.date)} · {doc.title}
                        </b>
                        <small>
                          {doc.author} · {section}
                        </small>
                        <small
                          className={
                            doc.eligibility && issues.length
                              ? 'issue'
                              : eligible && !historical
                                ? 'eligible'
                                : ''
                          }
                        >
                          {status}
                          {historical && doc.eligibility && issues.length ? ' · ' + issues.join(' · ') : ''}
                        </small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
          {ref ? (
            <div className="evidence">
              <button className="excerpt" title="Show evidence in chart" onClick={() => locate(position, true)}>
                “{ref.line.excerpt ?? ref.line.text.replaceAll(' | ', ' • ')}”
              </button>
              <div className="citation">
                <button title={ref.doc.title} onClick={() => locate(position, true)}>
                  <FileText size={15} />
                  <span>{ref.doc.encounter?.service || ref.doc.kind}</span>
                  <time dateTime={ref.doc.date}>· {dateText(ref.doc.date)}</time>
                </button>
                {refs.length > 1 && (
                  <div className="reference-pages" role="group" aria-label="Evidence sources">
                    {refs.map(({ doc, line }, n) => {
                      const id = 'Evidence ' + (n + 1) + ' • ' + doc.title + ' • ' + dateText(doc.date)
                      if (refs.length > 6 && Math.abs(n - position) > 1 && n !== 0 && n !== refs.length - 1)
                        return null
                      return (
                        <button
                          key={n + '-' + line.id}
                          aria-label={id}
                          title={id}
                          aria-pressed={n === position}
                          onClick={() => locate(n)}
                        >
                          {n + 1}
                        </button>
                      )
                    })}
                  </div>
                )}
                {refs.length > 1 && (
                  <Button variant="link" onClick={() => locate((position + 1) % refs.length)}>
                    Next evidence
                    <ChevronRight size={15} />
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <Notice tone="warning">No linked documentation. Escalate this chart before proceeding.</Notice>
          )}
          {ref?.doc.eligibility && issueLabels(ref.doc).length > 0 && (
            <small className="problem">{issueLabels(ref.doc).join(' · ')}</small>
          )}
          {f.bucket === 'cdi' && (
            <p className="question">Should the treating clinician review this condition at the next visit?</p>
          )}
          {resolved ? (
            <div className="result">
              <div className="spread">
                <strong>
                  {resolved.automatic
                    ? 'Rule applied'
                    : actionLabel(resolved.action) + (resolved.code ? ' · ' + resolved.code : '')}
                </strong>
                {writable && !resolved.automatic && (
                  <Button icon={Undo2} variant="link" onClick={undo}>
                    Undo
                  </Button>
                )}
              </div>
              {resolved.automatic ? (
                <p>{resolved.automatic}</p>
              ) : (
                <>
                  <span>
                    {fullName(state, resolved.by)} · {dateText(resolved.at)} · {destination(c, r, resolved, f)}
                  </span>
                  {resolved.reason && <p>{resolved.reason}</p>}
                  {resolved.comment && <p>{resolved.comment}</p>}
                </>
              )}
            </div>
          ) : (
            <>
              {ai && (
                <div className="recommend">
                  <button onClick={() => showWhy(!why)} aria-expanded={why}>
                    <Sparkles size={17} />
                    Suggested<span className="tag">{rec ? actionLabel(rec) : 'Auditor review'}</span>
                    <ChevronDown size={14} />
                  </button>
                  {retainable && <span className="keep-claim">No change required</span>}
                </div>
              )}
              {!ai && retainable && (
                <p className="reason">No change required. This claim can be retained at completion.</p>
              )}
              {r.reopened?.includes(f.id) && (
                <p className="reason">Returned for correction. An explicit decision is required.</p>
              )}
              {ai && why && <p className="reason">{f.rationale}</p>}
              {blockedAction && f.bucket !== 'cdi' && <p className="reason">{blockedAction}</p>}
              {writable && (
                <div className="decision-actions">
                  {op.map((action) => {
                    const reason = blocked(c, f, action)
                    const primary = ai ? rec === action : op[0] === action
                    return (
                      <span key={action} title={reason || undefined}>
                        <Button
                          disabled={!!reason}
                          icon={actionIcons[action]}
                          variant={primary ? 'primary' : 'secondary'}
                          onClick={() => onAction(action)}
                        >
                          {actionLabel(action)}
                        </Button>
                      </span>
                    )
                  })}
                </div>
              )}
              {writable && f.claim && c.year !== 2026 && (
                <span className="minor">Retrospective year · Prospective routing unavailable</span>
              )}
            </>
          )}
        </div>
      )}
    </article>
  )
}
export function ConditionPanel(props: Props) {
  const { c, outcomes, selected, onSummary, writable, hideAI } = props
  const { state } = useWorkspace()
  const count = Object.keys(outcomes).length
  const canKeep = c.findings.filter((f) => !outcomes[f.id] && mayRetain(c, props.r, f)).length
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const pane = list.current
    if (!pane || !selected) return
    const el = Array.from(pane.querySelectorAll<HTMLElement>('[data-finding]')).find(
      (e) => e.dataset.finding === selected.id,
    )
    if (el) {
      const top = el.getBoundingClientRect().top - pane.getBoundingClientRect().top
      if (top < 0 || top + el.offsetHeight > pane.clientHeight) pane.scrollTop += top - 6
    }
  }, [selected])
  return (
    <section className="panel split-panel conditions" aria-label="Condition review">
      <div className="condition-head">
        <div className="split-heading">
          <h2>Condition review</h2>
          {state.settings.ai && !hideAI && (
            <span
              className="tag simulated"
              title="Prewritten recommendations and deterministic rules. No model or external service is connected."
            >
              <Sparkles size={15} />
              Simulated AI
            </span>
          )}
        </div>
        <div className="review-progress">
          <span>
            {count} of {c.findings.length} reviewed
          </span>
          <progress max={c.findings.length} value={count} aria-label="Conditions reviewed" />
        </div>
      </div>
      <div className="scroll-pane condition-list" ref={list}>
        {groups.map((g) => {
          const rows = c.findings.filter((f) => g.buckets.includes(f.bucket))
          if (!rows.length) return null
          return (
            <section key={g.title}>
              <h3>{g.title}</h3>
              {rows.map((f) => (
                <Condition key={f.id} f={f} props={props} />
              ))}
            </section>
          )
        })}
      </div>
      {count + canKeep === c.findings.length && writable && (
        <div className="all-resolved">
          <span>
            <ShieldCheck size={18} />
            {canKeep ? 'Ready to complete' : 'All findings addressed'}
          </span>
          <Button variant="primary" className="sm" onClick={onSummary}>
            Review decisions
          </Button>
        </div>
      )}
    </section>
  )
}
