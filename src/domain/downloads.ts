import { type Chart, type State, fullName, bucketLabels } from './types'
import { derived, evidence, routeLabel, decisionLabel } from './review'
import { hccText } from './risk'
export function saveFile(name: string, data: string, mime: string) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 20000)
}
export function csv(rows: unknown[][]) {
  const clean = (v: unknown) => {
    let s = String(v ?? '')
    if (typeof v === 'string' && /^[\s\uFEFF]*[=+@-]/.test(s)) s = "'" + s
    return '"' + s.replaceAll('"', '""') + '"'
  }
  return '\uFEFF' + rows.map((row) => row.map(clean).join(',')).join('\r\n') + '\r\n'
}
export function downloadCSV(name: string, rows: unknown[][]) {
  saveFile('Aster-demo-' + name + '.csv', csv(rows), 'text/csv;charset=utf-8')
}
export function downloadReview(c: Chart, state: State) {
  const r = state.reviews[c.id],
    results = derived(c, r, state.settings.threshold)
  downloadCSV('review-' + c.memberId, [
    [
      'Synthetic member',
      'Year',
      'Payer',
      'ICD-10-CM',
      'Description',
      'HCC',
      'Category',
      'Decision',
      'Proposed code',
      'Reason',
      'Rationale',
      'Reviewer',
      'Date',
      'Route',
      'Evidence',
      'Review notes',
    ],
    ...c.findings.map((f) => {
      const d = results[f.id]
      return [
        c.memberId,
        c.year,
        c.payer,
        f.code,
        f.label,
        hccText(f.code, c.sex),
        c.concurrent ? 'Pre-bill worksheet' : bucketLabels[f.bucket],
        d?.automatic || decisionLabel(f, d?.action) || 'Open',
        d?.code,
        d?.reason,
        d?.comment,
        d && fullName(state, d.by),
        d?.at,
        d && !d.automatic ? routeLabel(state, c, d, f) : '',
        evidence(c, f)
          .map((e) => e.doc.date + ' ' + e.doc.title + ' — ' + e.line.text)
          .join('\n'),
        r.notes
          ?.filter((n) => !n.line || f.evidence.includes(n.line))
          .map((n) => n.body)
          .join('\n'),
      ]
    }),
  ])
}
