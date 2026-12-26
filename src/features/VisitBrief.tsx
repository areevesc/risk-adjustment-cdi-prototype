import { CalendarDays, ChevronRight, FileText } from 'lucide-react'
import { useWorkspace } from '../session'
import { type Chart, type Line, type Source, dateText, visit } from '../domain/types'
import { derived, destination, evidence } from '../domain/review'
import { Button, Modal, Notice } from '../ui/primitives'

type Props = {
  c: Chart
  close: () => void
  jump: (line: string) => void
  plan: () => void
  canSchedule: boolean
}

// Review aid only. Render chart excerpts with their provenance. Do not draft a
// diagnosis from tests, a historical code or the simulated recommendation.
export function VisitBrief({ c, close, jump, plan, canSchedule }: Props) {
  const { state } = useWorkspace()
  const r = state.reviews[c.id]
  const latest = [...c.documents].sort((a, b) => b.date.localeCompare(a.date))
  const note = latest.find((d) => d.kind === 'Notes' && d.eligibility?.signed)
  const test = latest.find((d) => d.kind === 'Labs')
  const medications = latest.find((d) => d.kind === 'Medications')
  const meds = medications?.sections.find((s) => s.title === 'Current medications')?.lines
  const allergy = medications?.sections.find((s) => s.title === 'Allergies & intolerances')?.lines[0]
  const purpose =
    note?.sections.find((s) => s.title === 'Chief complaint')?.lines[0] || note?.sections[0].lines[0]
  const follow = note?.sections.find((s) => s.title === 'Follow-up')?.lines[0]
  const abnormal =
    test?.sections
      .flatMap((s) => (s.columns?.at(-1) === 'Reference' ? s.lines : []))
      .flatMap((l) => {
        const cells = l.text.split(' | ')
        const [name, value] = cells
        const range = cells.at(-1)
        return /\d [HL]$/.test(value)
          ? [{ line: l, reading: name + ' · ' + value + ' (ref ' + range + ')' }]
          : []
      }) || []
  const outcomes = derived(c, r, state.settings.threshold)
  const appointment = visit(c, r)
  const topics = c.findings.flatMap((f) => {
    const d = outcomes[f.id]
    const route = d ? destination(c, r, d, f) : ''
    const t = state.tasks.find(
      (t) =>
        t.chart === c.id &&
        t.finding === f.id &&
        ['Provider query', 'Prospective review'].includes(t.type) &&
        !['Cancelled', 'Closed'].includes(t.status),
    )
    if (
      d?.automatic ||
      (r.completed && !t) ||
      (!d && f.bucket !== 'cdi') ||
      (d && !['Provider query', 'Prospective review'].includes(route))
    )
      return []
    const x = evidence(c, f).find(
      (x) =>
        !['Registry', 'Payer', 'MOR', 'Claims'].includes(x.doc.kind) &&
        (x.doc.kind !== 'Notes' || x.doc.eligibility?.signed),
    )
    return [
      {
        f,
        x,
        label: t
          ? t.type === 'Provider query'
            ? t.status + ' question'
            : 'Needs appointment'
          : d
            ? 'Pending completion'
            : 'Needs reviewer decision',
      },
    ]
  })
  function source(doc: Source, l: Line) {
    return (
      <button className="text-link" onClick={() => jump(l.id)}>
        <FileText size={14} />
        {doc.title} · {dateText(doc.date)}
        <ChevronRight size={14} />
      </button>
    )
  }
  return (
    <Modal
      wide
      title="Pre-visit brief"
      onClose={close}
      description={c.name + ' · ' + c.memberId + ' · ' + c.provider}
      footer={
        <>
          {!appointment && canSchedule && (
            <Button icon={CalendarDays} onClick={plan}>
              Schedule visit
            </Button>
          )}
          <Button variant="primary" onClick={close}>
            Done
          </Button>
        </>
      }
    >
      <div className="flow visit-brief">
        <div className="soft-block">
          <b>{appointment ? 'Next visit · ' + dateText(appointment) : 'No upcoming visit'}</b>
          <p className="minor">
            {c.clinic} · Last visit {dateText(c.lastVisit)}
          </p>
        </div>
        {topics.length > 0 && (
          <section>
            <h3>Questions for review</h3>
            <p className="minor">
              These items need clinical clarification. Historical findings may have changed.
            </p>
            {topics.map(({ f, x, label }) => (
              <div className="past-record" key={f.id}>
                <div className="spread">
                  <b>{f.label}</b>
                  <span className="tag">{label}</span>
                </div>
                {x ? (
                  <>
                    <p>“{x.line.text.replaceAll(' | ', ' • ')}”</p>
                    {source(x.doc, x.line)}
                  </>
                ) : (
                  <p className="muted">No signed clinical excerpt is linked. Review the source history.</p>
                )}
              </div>
            ))}
          </section>
        )}
        {note && purpose && (
          <section>
            <h3>Latest signed encounter</h3>
            <p>{purpose.text}</p>
            {follow && <p>{follow.text}</p>}
            {source(note, purpose)}
          </section>
        )}
        {medications && (
          <section>
            <h3>Medication reconciliation</h3>
            {meds && <p>{meds.map((l) => l.text.split(' | ')[0]).join(', ')}</p>}
            {allergy && (
              <p>
                <strong>Allergies</strong> · {allergy.text}
              </p>
            )}
            {source(medications, meds?.[0] || medications.sections[0].lines[0])}
          </section>
        )}
        {test && (
          <section>
            <h3>{abnormal.length ? 'Flagged lab results' : 'Latest lab results'}</h3>
            {abnormal.map(({ line, reading }) => (
              <button className="text-link" key={line.id} onClick={() => jump(line.id)}>
                {reading}
                <ChevronRight size={14} />
              </button>
            ))}
            {source(test, abnormal[0]?.line || test.sections[0].lines[0])}
          </section>
        )}
        <Notice>
          Selected excerpts for internal preparation. Verify the full record and the clinician’s assessment.
          Nothing is sent to the care team.
        </Notice>
      </div>
    </Modal>
  )
}
