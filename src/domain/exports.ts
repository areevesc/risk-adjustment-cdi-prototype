import { type State, type Batch, fullName } from './types'
import { eligibleDocs, exportable } from './review'
import { hccText } from './risk'
import { saveFile, csv } from './downloads'
export type ExportRow = ReturnType<typeof exportable>[number]
export type PlanFormat = { name: string; delimiter: '|' | ','; compact: boolean }
export function formatFor(payer: string): PlanFormat {
  // Demonstration layouts only. Never infer a production companion guide from a payer name.
  switch (payer) {
    case 'Humana Gold Plus':
      return { name: 'Demo layout A', delimiter: '|', compact: true }
    case 'Aetna Medicare':
      return { name: 'Demo layout B', delimiter: ',', compact: true }
    case 'UHC Medicare':
      return { name: 'Demo layout C', delimiter: '|', compact: false }
    default:
      return { name: 'Standard demo', delimiter: ',', compact: false }
  }
}
export function serviceDate(row: ExportRow) {
  return row.f.claim?.date || eligibleDocs(row.c, row.f)[0]?.doc.date || row.c.lastVisit
}
export function fileRows(s: State, b: Batch, rows: ExportRow[]) {
  const selected = rows.filter((x) => b.keys.includes(x.key))
  if (selected.length !== b.keys.length)
    throw Error('Some source decisions are no longer available. Refresh before downloading.')
  const format = formatFor(b.payer)
  const date = (d: string) => (format.compact ? d.replaceAll('-', '') : d)
  const header = [
    'usage',
    'batch_id',
    'payer',
    'action',
    'year',
    'member_id',
    'dob',
    'sex',
    'service_date',
    'provider',
    'service_code',
    'icd10_cm',
    'hcc_v28',
    'claim_reference',
    'chart_id',
    'document_reference',
    'reviewer',
    'decision_at',
    'reason',
  ]
  return [
    header,
    ...b.keys.map((key) => {
      const row = selected.find((x) => x.key === key)!
      const { c, f, d } = row
      const source =
        eligibleDocs(c, f)[0]?.doc || c.documents.find((v) => v.kind === 'Notes' && v.date === serviceDate(row))
      return [
        'DEMO_ONLY',
        b.id,
        b.payer,
        f.program ? 'NON_PAYMENT' : b.kind === 'Additions' ? 'ASM_ADD' : 'CRR_DELETE',
        String(c.year),
        c.memberId,
        date(c.dob),
        c.sex,
        date(serviceDate(row)),
        source?.author || c.provider,
        source?.eligibility?.cpt || '',
        format.compact ? f.code.replace('.', '') : f.code,
        hccText(f.code, c.sex),
        f.claim?.id || '',
        c.id,
        source?.id || '',
        fullName(s, d.by),
        d.at,
        d.comment || '',
      ]
    }),
  ]
}
export function renderBatch(s: State, b: Batch, rows: ExportRow[]) {
  const format = formatFor(b.payer)
  const data = fileRows(s, b, rows)
  if (format.delimiter === ',') return csv(data)
  return (
    data
      .map((row) =>
        row
          .map((cell) => {
            const value = cell.replace(/[|\r\n]/g, ' ')
            return /^[\s\uFEFF]*[=+@-]/.test(value) ? "'" + value : value
          })
          .join('|'),
      )
      .join('\r\n') + '\r\n'
  )
}
export function downloadBatch(s: State, b: Batch, rows: ExportRow[]) {
  const format = formatFor(b.payer)
  const extension = format.delimiter === ',' ? 'csv' : 'txt'
  const name = b.payer.replace(/[^A-Za-z0-9_-]/g, '-')
  const prefix = b.keys.every((k) => rows.find((row) => row.key === k)?.f.program) ? 'Supplemental' : b.kind
  saveFile(
    ['DEMO', prefix, name, b.id].join('-') + '.' + extension,
    renderBatch(s, b, rows),
    extension === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8',
  )
}
