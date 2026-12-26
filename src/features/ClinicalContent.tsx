import { type ReactNode } from 'react'
import { StickyNote } from 'lucide-react'
import type { Chart, Finding, Line, Section } from '../domain/types'

type Props = {
  chart: Chart
  section: Section
  selected?: Finding
  focus: string
  term: string
  canEdit: boolean
  onNote: (line?: string) => void
  onCondition: (finding: Finding, line: string) => void
}
function mark(text: string, q: string): ReactNode {
  if (!q) return text
  const hits: ReactNode[] = []
  const val = text.toLowerCase(),
    term = q.toLowerCase()
  let start = 0
  for (let pos = val.indexOf(term); pos >= 0; pos = val.indexOf(term, start)) {
    hits.push(
      text.slice(start, pos),
      <mark key={pos} className="match">
        {text.slice(pos, pos + q.length)}
      </mark>,
    )
    start = pos + q.length
  }
  return hits.length ? (
    <>
      {hits}
      {text.slice(start)}
    </>
  ) : (
    text
  )
}
function Annotation({ item, position, props }: { item: Line; position: number; props: Props }) {
  return props.canEdit ? (
    <button
      className="line-note"
      title="Attach a review note"
      aria-label={'Annotate ' + props.section.title + ' line ' + (position + 1)}
      onClick={() => props.onNote(item.id)}
    >
      <StickyNote size={15} />
    </button>
  ) : null
}
function focusData(l: Line, p: Props) {
  const related = p.chart.findings.filter((f) => f.evidence.includes(l.id))
  const f = related.find((x) => x.id === p.selected?.id) || related[0]
  const hit = l.id === p.focus
  const css = 'note-line ' + (f?.bucket ?? '') + (hit ? ' located' : '')
  return { related, f, hit, css }
}
function linked(f: Finding, item: Line, p: Props, content: ReactNode) {
  return (
    <button
      className={'linked-text ' + f.bucket}
      title={'View ' + (f.code || f.label) + ' in condition review'}
      onClick={() => p.onCondition(f, item.id)}
    >
      {content}
    </button>
  )
}
function prose(l: Line, j: number, p: Props) {
  const { related, f, hit } = focusData(l, p)
  const term = p.term
  if (!f) return mark(l.text, term)
  if (l.mentions?.length) {
    const references = l.mentions
      .map(({ code, phrase }) => ({
        match: related.find((x) => x.code === code),
        index: l.text.indexOf(phrase),
        phrase,
      }))
      .sort((a, b) => a.index - b.index)
    const result: ReactNode[] = []
    let at = 0
    for (const { index, match, phrase } of references) {
      if (index < at || !match) continue
      result.push(
        mark(l.text.slice(at, index), term),
        <span key={index}>{linked(match, l, p, <span className="diagnosis">{mark(phrase, term)}</span>)}</span>,
      )
      at = index + phrase.length
    }
    if (result.length)
      return (
        <>
          {result}
          {mark(l.text.slice(at), term)}
        </>
      )
  }
  const split = p.section.title === 'Assessment & plan' ? l.text.indexOf(' — ') : -1
  const quote = l.excerpt
  const text = split > 0 ? l.text.slice(split + 3) : l.text
  const pos = quote ? text.indexOf(quote) : -1
  return linked(
    f,
    l,
    p,
    <>
      {split > 0 && (
        <>
          <span className="ordinal">{j + 1}.</span>{' '}
          <b className="diagnosis">{mark(l.text.slice(0, split), term)}</b> —{' '}
        </>
      )}
      {quote && pos >= 0 ? (
        <>
          {mark(text.slice(0, pos), term)}
          <span className={hit || split < 0 ? 'source-phrase' : ''}>{mark(quote, term)}</span>
          {mark(text.slice(pos + quote.length), term)}
        </>
      ) : (
        <span className={split < 0 ? 'source-phrase' : ''}>{mark(text, term)}</span>
      )}
    </>,
  )
}
function ResultTable(p: Props) {
  const { columns, lines, title } = p.section
  return (
    <div className="flow-table">
      <table aria-label={title} className={'results cols-' + columns?.length}>
        <thead>
          <tr>
            {columns!.map((col, j) => (
              <th key={j} scope="col">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((l, j) => {
            const { f, css } = focusData(l, p)
            const cells = l.text.split(' | ')
            return (
              <tr className={css} key={l.id} data-line={l.id}>
                {cells.map((v, n) => {
                  const Cell = n === 0 ? 'th' : 'td'
                  const warning = /\d [HL]$/.test(v)
                  return (
                    <Cell key={n} scope={n === 0 ? 'row' : undefined} data-heading={columns![n]}>
                      {n === 0 && f ? (
                        linked(f, l, p, mark(v, p.term))
                      ) : warning ? (
                        <strong className="exception-value">{mark(v, p.term)}</strong>
                      ) : (
                        mark(v, p.term)
                      )}
                      {n === cells.length - 1 && <Annotation item={l} position={j} props={p} />}
                    </Cell>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
export function ClinicalSection(p: Props) {
  const { section } = p
  const ap = section.title === 'Assessment & plan'
  const narrative = section.title === 'History of present illness'
  return (
    <section className={section.columns ? 'record-results' : narrative ? 'record-narrative' : ''}>
      <h3 tabIndex={-1}>{section.title}</h3>
      {section.columns ? (
        <ResultTable {...p} />
      ) : (
        section.lines.map((l, j) => {
          const { css } = focusData(l, p)
          return (
            <div key={l.id} className={css + (ap ? ' ap' : '')} data-line={l.id}>
              {prose(l, j, p)} <Annotation item={l} position={j} props={p} />
            </div>
          )
        })
      )}
    </section>
  )
}
