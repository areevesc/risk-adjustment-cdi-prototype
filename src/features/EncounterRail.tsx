import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  Blend,
  Brain,
  ChevronDown,
  ChevronRight,
  Circle,
  Droplet,
  Eye,
  FileText,
  HeartPulse,
  Hospital,
  SlidersHorizontal,
  Stethoscope,
  X,
} from 'lucide-react'
import { dateText, type Chart, type Source } from '../domain/types'
import { issueLabels } from '../domain/review'

const symbol: Record<string, typeof FileText> = {
  'Primary care': Stethoscope,
  'Family medicine': Stethoscope,
  Cardiology: HeartPulse,
  Endocrinology: Droplet,
  Pulmonology: Activity,
  Ophthalmology: Eye,
  Neurology: Brain,
  Rheumatology: Blend,
  'Behavioral health': Brain,
  Nephrology: Circle,
  'Physical medicine': Activity,
  Consultation: Hospital,
}
function Lungs() {
  return (
    <svg
      aria-hidden="true"
      width="23"
      height="23"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      strokeWidth="1.65"
    >
      <path d="M12 2v8m0 0c-1.5 1.5-3 2.5-4.5 3M12 10c1.5 1.5 3 2.5 4.5 3" />
      <path d="M9.5 8c0-3-2-3-3.5-1C4 9.7 2 15 2 18c0 3 1.5 3.5 4 3l2-.5c1-.3 1.5-1.3 1.5-2.5V8zm5 0c0-3 2-3 3.5-1 2 2.7 4 8 4 11 0 3-1.5 3.5-4 3l-2-.5c-1-.3-1.5-1.3-1.5-2.5V8z" />
    </svg>
  )
}
function shortAuthor(d: Source) {
  const p = d.author.match(/^([A-Z])\S+ (.+, (?:MD|DO|NP|PA))$/)
  return p ? p[1] + '. ' + p[2] : d.author
}
const modes = ['All encounters', 'Review year', 'Prior years', 'Eligibility issues'] as const
type Mode = (typeof modes)[number]
const included = (d: Source, m: Mode, year: number) =>
  m === 'All encounters' ||
  (m === 'Review year' && d.date.startsWith(String(year))) ||
  (m === 'Prior years' && Number(d.date.slice(0, 4)) < year) ||
  (m === 'Eligibility issues' && d.eligibility && issueLabels(d).length > 0)
export function EncounterRail({ chart, doc, pick }: { chart: Chart; doc: Source; pick: (d: Source) => void }) {
  const [closed, setClosed] = useState<string[]>([])
  const [filters, show] = useState(false)
  const [mode, change] = useState<Mode>('All encounters')
  const container = useRef<HTMLDivElement>(null)
  const visits = chart.documents
    .filter((d) => (d.kind === 'Notes' || d.kind === 'HIE') && included(d, mode, chart.year))
    .sort((a, b) => b.date.localeCompare(a.date))
  const years = [...new Set(visits.map((d) => d.date.slice(0, 4)))]
  const current = doc.date.slice(0, 4)
  useEffect(() => {
    setClosed((old) => (old.includes(current) ? old.filter((x) => x !== current) : old))
    if (!included(doc, mode, chart.year)) change('All encounters')
    show(false)
  }, [doc.id])
  useEffect(() => {
    const el = container.current
    const selected = el?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!el || !selected) return
    const top = selected.getBoundingClientRect().top - el.getBoundingClientRect().top
    if (top < 0 || top + selected.offsetHeight > el.clientHeight) el.scrollTop += top - el.clientHeight / 3
  }, [doc.id, closed, mode])
  return (
    <aside
      className="encounter-rail"
      aria-label="Encounter history"
      onKeyDown={(e) => {
        if (e.key === 'Escape') show(false)
      }}
    >
      <div className="encounter-title">
        <h3>Encounters</h3>
        <button
          aria-label="Filter encounters"
          title="Filter encounters"
          aria-expanded={filters}
          className={mode !== 'All encounters' ? 'filtered' : ''}
          onClick={() => show(!filters)}
        >
          <SlidersHorizontal size={17} />
        </button>
        {filters && (
          <>
            <button className="dismiss-menu" aria-label="Close encounter filters" onClick={() => show(false)} />
            <div className="menu filter-encounters">
              {modes.map((m) => (
                <button
                  key={m}
                  aria-pressed={m === mode}
                  onClick={() => {
                    change(m)
                    setClosed([])
                    show(false)
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {mode !== 'All encounters' && (
        <button className="encounter-filter" onClick={() => change('All encounters')}>
          {mode}
          <X size={13} />
        </button>
      )}
      <div className="visit-list" ref={container}>
        {!years.length && (
          <div className="no-encounters">
            No matching visits. <button onClick={() => change('All encounters')}>Show all</button>
          </div>
        )}
        {years.map((year) => {
          const expanded = !closed.includes(year)
          return (
            <div className="visit-year" key={year}>
              <button
                className="year-toggle"
                aria-expanded={expanded}
                onClick={() => setClosed(expanded ? [...closed, year] : closed.filter((k) => k !== year))}
              >
                {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                {year}
              </button>
              {expanded &&
                visits
                  .filter((d) => d.date.startsWith(year))
                  .map((d) => {
                    const name =
                      d.encounter?.service === 'Addendum'
                        ? 'Signed addendum'
                        : d.encounter?.specialty || d.title
                    const Icon = name === 'Pulmonology' ? Lungs : (symbol[name] ?? FileText)
                    const issues = d.eligibility ? issueLabels(d) : []
                    return (
                      <button
                        key={d.id}
                        title={d.title + ' • ' + d.author + ' • ' + dateText(d.date)}
                        className="encounter-item"
                        aria-current={d.id === doc.id ? 'true' : undefined}
                        onClick={() => pick(d)}
                      >
                        <Icon size={21} aria-hidden="true" />
                        <span>
                          <time dateTime={d.date}>{dateText(d.date)}</time>
                          <strong>{name}</strong>
                          <span>{shortAuthor(d)}</span>
                          {!!issues.length && <small className="problem">{issues[0]}</small>}
                          {d.kind === 'HIE' && <small>Outside record</small>}
                        </span>
                      </button>
                    )
                  })}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
