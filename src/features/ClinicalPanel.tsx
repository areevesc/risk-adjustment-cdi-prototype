import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  BadgeCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Flag,
  Search,
  ShieldAlert,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react'
import { EncounterRail } from './EncounterRail'
import { ClinicalSection } from './ClinicalContent'
import type { Chart, Finding, Source, Kind } from '../domain/types'
import { dateText } from '../domain/types'
import { issueLabels } from '../domain/review'
import { Button, Notice, SearchBox, Select } from '../ui/primitives'

type Props = {
  c: Chart
  doc: Source
  selected?: Finding
  focus: { line: string; stamp: number }
  canEdit: boolean
  navigate: (d: Source, line?: string) => void
  onFlag: () => void
  onNote: (line?: string) => void
  showRecord: () => void
  onCondition: (f: Finding, line: string) => void
  expanded: boolean
  expand: (value: boolean) => void
}
const docName = (d: Source) =>
  d.kind === 'Notes' ? (d.title.endsWith('follow-up') ? 'Progress note' : d.title) : d.title
export function ClinicalPanel({
  c,
  doc,
  selected,
  focus,
  canEdit,
  navigate,
  onFlag,
  onNote,
  onCondition,
  showRecord,
  expanded,
  expand,
}: Props) {
  const body = useRef<HTMLDivElement>(null),
    input = useRef<HTMLDivElement>(null)
  const [search, showSearch] = useState(false),
    [term, setTerm] = useState(''),
    [index, setIndex] = useState(0),
    [source, showSource] = useState(false)

  const [more, showMore] = useState(false)
  const tabs: Kind[] = ['Notes', 'Labs', 'Medications', 'Vitals', 'Claims']
  const clinical = doc.kind === 'Notes' || doc.kind === 'HIE'
  const encounter = doc.encounter
  const withVitals = encounter?.vitals
  const relatedVitals = c.documents.find((d) => d.kind === 'Vitals' && d.date === doc.date)
  const same = c.documents.filter((d) => d.kind === doc.kind)
  const types = [...new Set(c.documents.map((d) => d.kind))]
  const extra = types.filter((t) => !tabs.includes(t))
  const issues = issueLabels(doc)
  const results = useMemo(() => {
    const q = term.trim().toLowerCase()
    return q
      ? c.documents.flatMap((d) =>
          d.sections.flatMap((s) =>
            s.lines.filter((l) => l.text.toLowerCase().includes(q)).map((l) => ({ d, l })),
          ),
        )
      : []
  }, [term, c])
  function goTo(i: number) {
    if (!results.length) return
    const at = (i + results.length) % results.length
    setIndex(at)
    navigate(results[at].d, results[at].l.id)
  }
  useEffect(() => {
    if (results.length) goTo(0)
  }, [term])
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    if (source || !focus.line) {
      el.scrollTop = 0
      return
    }
    const row = Array.from(el.querySelectorAll<HTMLElement>('[data-line]')).find(
      (e) => e.dataset.line === focus.line,
    )
    if (!row) return
    // Keep the signed encounter in view and reveal the selected evidence, even
    // on a short laptop screen. Preserve the section title whenever it fits.
    function reveal() {
      if (!el || !row || !el.clientHeight || window.innerWidth <= 900) return
      const y = el.getBoundingClientRect().top
      const top = row.getBoundingClientRect().top - y
      const section = (row.closest('section')?.getBoundingClientRect().top ?? y) - y
      if (top < 8 || top + row.offsetHeight > el.clientHeight - 10) {
        const space = el.clientHeight - row.offsetHeight - 20
        el.scrollTop += top - section <= space ? section - 10 : top - Math.max(12, space * 0.37)
      }
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(el)
    observer.observe(el.querySelector('article')!)
    return () => observer.disconnect()
  }, [doc.id, focus, search, source, expanded])
  useEffect(() => {
    showSource(false)
    showMore(false)
  }, [doc.id, focus])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        showMore(false)
        showSource(false)
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        showRecord()
        showSearch(true)
        requestAnimationFrame(() => input.current?.querySelector('input')?.focus())
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    if (!expanded) return
    function close(event: KeyboardEvent) {
      if (event.key === 'Escape' && !search && !source && !more && !document.querySelector('dialog[open]'))
        expand(false)
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [expanded, search, source, more, expand])
  function closeSearch() {
    showSearch(false)
    setTerm('')
  }
  function pickDoc(d: Source) {
    navigate(d)
    showMore(false)
  }
  return (
    <section className="panel split-panel record" aria-label="Clinical record">
      <div className="split-heading">
        <h2>Patient chart</h2>
        <div className="inline">
          <Button
            icon={search ? X : Search}
            variant={search ? 'soft' : 'plain'}
            aria-label={search ? 'Close chart search' : 'Search chart'}
            title="Search across the chart (Ctrl/⌘ F)"
            onClick={() => {
              if (search) closeSearch()
              else {
                showSearch(true)
                requestAnimationFrame(() => input.current?.querySelector('input')?.focus())
              }
            }}
          />
          {canEdit && (
            <Button icon={Flag} className="sm" onClick={onFlag}>
              Flag note
            </Button>
          )}
          <Button
            className="sm record-size"
            icon={expanded ? Minimize2 : Maximize2}
            title={expanded ? 'Restore split view' : 'Expand patient chart'}
            aria-label={expanded ? 'Restore split view' : 'Expand patient chart'}
            onClick={() => expand(!expanded)}
          />
        </div>
      </div>
      {search && (
        <div
          ref={input}
          className="chart-search"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              goTo(index + (e.shiftKey ? -1 : 1))
            }
            if (e.key === 'Escape') closeSearch()
          }}
        >
          <SearchBox value={term} onChange={setTerm} placeholder="Search all documents" />
          <small aria-live="polite">
            {term.trim()
              ? results.length
                ? index + 1 + ' / ' + results.length
                : 'No matches'
              : c.documents.length + ' files'}
          </small>
          <Button
            variant="plain"
            icon={ChevronLeft}
            className="sm"
            aria-label="Previous match"
            disabled={!results.length}
            onClick={() => goTo(index - 1)}
          />
          <Button
            variant="plain"
            icon={ChevronRight}
            className="sm"
            aria-label="Next match"
            disabled={!results.length}
            onClick={() => goTo(index + 1)}
          />
        </div>
      )}
      <div className="chart-tabs">
        <div className="tabs">
          {tabs
            .filter((t) => types.includes(t))
            .map((t) => (
              <button
                key={t}
                aria-pressed={doc.kind === t}
                className={doc.kind === t ? 'active' : ''}
                onClick={() => pickDoc(c.documents.find((d) => d.kind === t)!)}
              >
                {t === 'Medications' ? 'Meds' : t}
              </button>
            ))}
          {!!extra.length && (
            <button
              className={extra.includes(doc.kind) ? 'active' : ''}
              aria-expanded={more}
              onClick={() => showMore(!more)}
            >
              {extra.includes(doc.kind) ? doc.kind : 'More'}
              <ChevronDown size={15} />
            </button>
          )}
        </div>
        {more && (
          <>
            <button
              className="dismiss-menu"
              aria-label="Close document types"
              onClick={() => showMore(false)}
            />
            <div className="menu doc-menu">
              {extra.map((t) => (
                <button key={t} onClick={() => pickDoc(c.documents.find((d) => d.kind === t)!)}>
                  {t === 'Medications' ? 'Meds' : t}
                  <small>{c.documents.filter((d) => d.kind === t).length}</small>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className={'record-workspace ' + (clinical ? 'with-rail' : '')}>
        {clinical && <EncounterRail chart={c} doc={doc} pick={pickDoc} />}
        <div className="document-view">
          {(clinical || same.length > 1) && (
            <Select
              className={'document-select ' + (clinical ? 'encounter-picker' : '')}
              icon={FileText}
              aria-label="Chart document"
              value={doc.id}
              onChange={(e) => pickDoc(c.documents.find((d) => d.id === e.target.value)!)}
            >
              {c.documents
                .filter((d) => (clinical ? d.kind === 'Notes' || d.kind === 'HIE' : d.kind === doc.kind))
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {dateText(d.date)} · {d.encounter?.specialty || docName(d)} · {d.author}
                  </option>
                ))}
            </Select>
          )}
          <div className="note-context">
            <div className="note-heading">
              <div>
                <div className="source-title">
                  <h2>
                    {encounter?.service || doc.title} <span>•</span> {dateText(doc.date)}
                  </h2>
                  {doc.eligibility && (
                    <button
                      className={issues.length ? 'problem' : 'signed'}
                      onClick={() => showSource(!source)}
                      aria-expanded={source}
                    >
                      {issues.length ? <ShieldAlert size={16} /> : <BadgeCheck size={16} />}
                      {issues[0] || 'Signed'}
                      <ChevronDown size={14} />
                    </button>
                  )}
                </div>
                <div className="doc-byline">
                  {encounter && <span>{encounter.location}</span>}
                  <span>{doc.author}</span>
                  {!doc.eligibility && (
                    <button onClick={() => showSource(!source)} aria-expanded={source}>
                      Context only
                      <ChevronDown size={13} />
                    </button>
                  )}
                </div>
              </div>
              {doc.sections.length > 1 && (
                <Select
                  className="jump-section"
                  aria-label="Jump to document section"
                  value=""
                  onChange={(e) => {
                    const section = body.current?.querySelectorAll('article > section')[Number(e.target.value)]
                    if (section && body.current) {
                      if (window.innerWidth <= 900) section.scrollIntoView({ block: 'start' })
                      else
                        body.current.scrollTop +=
                          section.getBoundingClientRect().top - body.current.getBoundingClientRect().top - 8
                      section.querySelector('h3')?.focus({ preventScroll: true })
                    }
                  }}
                >
                  <option value="" disabled>
                    Sections
                  </option>
                  {doc.sections.map((s, i) => (
                    <option value={i} key={i}>
                      {s.title}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          </div>
          <div className="scroll-pane note-body" ref={body} tabIndex={0}>
            <article>
              {source && (
                <div className="eligibility">
                  {doc.eligibility ? (
                    <>
                      <strong>Encounter eligibility</strong>
                      <p>
                        {doc.title} · {doc.author} · {dateText(doc.date)} {encounter?.time}
                      </p>
                      <ul>
                        {[
                          ['CPT ' + doc.eligibility.cpt, doc.eligibility.eligibleCpt],
                          ['Eligible provider type', doc.eligibility.eligibleProvider],
                          ['Valid signature', doc.eligibility.signed],
                          ['Face-to-face service', doc.eligibility.faceToFace],
                        ].map(([label, valid]) => (
                          <li key={String(label)}>
                            {label}
                            <b className={valid ? 'signed' : 'problem'}>{valid ? 'Yes' : 'No'}</b>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <>
                      This source provides context. It cannot independently establish a diagnosis for a claim.
                    </>
                  )}
                </div>
              )}
              {doc.eligibility && !!issues.length && (
                <Notice tone="warning">This note cannot support a claim action. {issues.join(' · ')}</Notice>
              )}
              {withVitals && (
                <button
                  className="reading-ribbon"
                  type="button"
                  disabled={!relatedVitals}
                  title={relatedVitals ? 'View vital sign history' : undefined}
                  onClick={() => relatedVitals && pickDoc(relatedVitals)}
                >
                  <strong>Vitals</strong>
                  <span>
                    BP <b>{withVitals[0]}</b> <small>mmHg</small>
                  </span>
                  <span>
                    Pulse <b>{withVitals[1]}</b> <small>bpm</small>
                  </span>
                  <span>
                    SpO₂ <b>{withVitals[2]}</b>
                  </span>
                  <span>
                    BMI <b>{withVitals[3]}</b> <small>kg/m²</small>
                  </span>
                </button>
              )}
              {doc.sections.map((s, i) => (
                <ClinicalSection
                  key={doc.id + '-' + i}
                  chart={c}
                  section={s}
                  focus={focus.line}
                  term={term.trim()}
                  selected={selected}
                  canEdit={canEdit}
                  onNote={onNote}
                  onCondition={onCondition}
                />
              ))}
              <small className="record-end">
                Synthetic record · {c.memberId} · {dateText(doc.date)}
              </small>
            </article>
          </div>
        </div>
      </div>
    </section>
  )
}
