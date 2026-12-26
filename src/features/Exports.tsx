import { useState } from 'react'
import { Download, FileCheck, Files, History, Info, PackageCheck } from 'lucide-react'
import { useWorkspace } from '../session'
import { dateText, timeText, fullName, type Batch } from '../domain/types'
import { exportable } from '../domain/review'
import { hccText } from '../domain/risk'
import { downloadBatch, formatFor, serviceDate, type ExportRow } from '../domain/exports'
import {
  Button,
  Field,
  Modal,
  Notice,
  PageHead,
  SearchBox,
  Select,
  Tabs,
  Empty,
  Details,
} from '../ui/primitives'
import { Sheet, Member, matches, distinct } from '../ui/Sheet'
import { downloadCSV } from '../domain/downloads'
const tabs = ['Additions', 'Deletions', 'Non-payment', 'Batch history'] as const
type Section = (typeof tabs)[number]
function section(row: ExportRow): Section {
  return row.f.program ? 'Non-payment' : row.kind
}
function fileType(row: ExportRow) {
  return row.f.program ? 'Supplemental' : row.kind === 'Additions' ? 'ASM addition' : 'CRR deletion'
}

function Prepare({
  rows,
  existing,
  close,
}: {
  rows: ExportRow[]
  existing?: Batch
  close: (done?: boolean) => void
}) {
  const { state, year, send, notify } = useWorkspace()
  const [payer, choose] = useState(rows[0].c.payer),
    [checked, confirm] = useState(false),
    [busy, wait] = useState(false)
  const [exclude, skip] = useState<string[]>([])
  const options = distinct(rows.map((m) => m.c.payer))
  const candidates = rows.filter((m) => m.c.payer === payer)
  const selected = candidates.filter((m) => !exclude.includes(m.key))
  const plan = formatFor(payer)
  const format =
    plan.name +
    ' · ' +
    (plan.delimiter === ',' ? 'CSV' : 'Pipe-delimited') +
    ' · ' +
    (plan.compact ? 'YYYYMMDD' : 'YYYY-MM-DD')
  const isHistory = !!existing
  async function download() {
    if (busy || !selected.length) return
    wait(true)
    try {
      if (existing) {
        downloadBatch(state, existing, rows)
        close()
        return
      }
      const result = await send({
        type: 'batch',
        year,
        kind: rows[0].kind,
        payer,
        keys: selected.map((m) => m.key),
      })
      if (!result) return
      downloadBatch(result, result.batches[0], rows)
      notify('Batch saved in history · Download prepared')
      close(true)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Unable to prepare export', true)
    } finally {
      wait(false)
    }
  }
  return (
    <Modal
      title={
        isHistory ? 'Export batch' : `Prepare ${rows[0].f.program ? 'supplemental' : fileType(rows[0])} file`
      }
      wide
      onClose={() => close()}
      footer={
        <>
          <Button onClick={() => close()}>{isHistory ? 'Close' : 'Cancel'}</Button>
          <Button
            variant="primary"
            icon={Download}
            onClick={download}
            disabled={busy || !selected.length || (!isHistory && !checked)}
          >
            {isHistory ? 'Download again' : 'Create & download'}
          </Button>
        </>
      }
    >
      <div className="flow">
        {existing ? (
          <div>
            <b>
              {payer} · {fileType(rows[0])}
            </b>
            <p className="minor">
              {existing.id} · {fullName(state, existing.by)} · {timeText(existing.at)}
            </p>
          </div>
        ) : (
          <Field label="Payer">
            <Select
              value={payer}
              onChange={(e) => {
                choose(e.target.value)
                confirm(false)
                skip([])
              }}
            >
              {options.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </Field>
        )}
        <div className="spread">
          <span className="minor">{format}</span>
          <b>
            {selected.length} {selected.length === 1 ? 'record' : 'records'}
          </b>
        </div>
        <Sheet
          compact
          size={5}
          rows={candidates}
          id={(m) => m.key}
          label="Selected records"
          columns={[
            {
              name: 'Member ID',
              render: (m) =>
                isHistory ? (
                  m.c.memberId
                ) : (
                  <label>
                    <input
                      type="checkbox"
                      checked={!exclude.includes(m.key)}
                      onChange={(e) => {
                        confirm(false)
                        skip(e.target.checked ? exclude.filter((k) => k !== m.key) : [...exclude, m.key])
                      }}
                    />
                    {m.c.memberId}
                  </label>
                ),
            },
            { name: 'Service date', render: (m) => dateText(serviceDate(m)) },
            { name: 'ICD-10-CM', render: (m) => <b>{m.f.code}</b> },
            { name: 'Reference', render: (m) => m.f.claim?.id || m.c.id },
          ]}
        />
        <Notice tone="warning">
          Synthetic staging file only. Payer specifications and submission identifiers require validation before
          a live integration. No records are transmitted.
        </Notice>
        {!isHistory && (
          <label>
            <input type="checkbox" checked={checked} onChange={(e) => confirm(e.target.checked)} />
            {selected.length === 1
              ? 'I reviewed this record. Save the batch and remove it from the ready list.'
              : 'I reviewed these records. Save the batch and remove them from the ready list.'}
          </label>
        )}
      </div>
    </Modal>
  )
}
export function Exports() {
  const { state, charts, year, open } = useWorkspace()
  const [view, show] = useState<Section>('Additions'),
    [payer, choose] = useState(''),
    [q, search] = useState('')
  const [preview, set] = useState<ExportRow[]>([]),
    [batch, inspect] = useState<Batch>()
  const all = exportable(state, year)
  const ready = all.filter((row) => !row.batch)
  const waiting = charts.filter(
    (c) => state.reviews[c.id].status === 'In audit' && state.reviews[c.id].completed,
  )
  const batches = state.batches.filter((b) => all.some((m) => b.keys.includes(m.key)))
  const history = view === 'Batch history'
  const manifest = batches.filter(
    (b) =>
      (!payer || b.payer === payer) &&
      [b.payer, b.id, b.kind, fullName(state, b.by)].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  const rows = ready.filter(
    (row) =>
      section(row) === view &&
      (!payer || payer === row.c.payer) &&
      matches(row.c, q, row.f.code + ' ' + row.f.label + ' ' + row.f.claim?.id),
  )
  const counts = Object.fromEntries(
    tabs.map((k) => [k, k === 'Batch history' ? batches.length : ready.filter((m) => section(m) === k).length]),
  )
  function report() {
    downloadCSV('batch-history-' + year, [
      ['Batch ID', 'Payer', 'Type', 'Records', 'Prepared by', 'Prepared at'],
      ...manifest.map((b) => [
        b.id,
        b.payer,
        fileType(all.find((m) => b.keys.includes(m.key))!),
        b.keys.length,
        fullName(state, b.by),
        b.at,
      ]),
    ])
  }
  function detail(b: Batch) {
    set(all.filter((m) => b.keys.includes(m.key)))
    inspect(b)
  }
  return (
    <div className="stack">
      <div>
        <PageHead title="Exports" demo>
          {history ? (
            <Button icon={Download} disabled={!manifest.length} onClick={report}>
              Export history
            </Button>
          ) : (
            <Button variant="primary" icon={PackageCheck} disabled={!rows.length} onClick={() => set(rows)}>
              Prepare file
            </Button>
          )}
        </PageHead>
        <section className="panel">
          <div className="tabs-line">
            <Tabs
              value={view}
              options={tabs}
              counts={counts}
              onChange={(s) => {
                show(s)
                search('')
                choose('')
              }}
            />
          </div>
          <div className="tools">
            <SearchBox
              value={q}
              onChange={search}
              placeholder={history ? 'Search batch or payer' : 'Search patient, claim or code'}
            />
            <Select value={payer} onChange={(e) => choose(e.target.value)} aria-label="Payer">
              <option value="">All payers</option>
              {distinct(all.map((m) => m.c.payer)).map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </div>
          {history ? (
            <Sheet
              label="Batch history"
              rows={manifest}
              id={(b) => b.id}
              onRow={detail}
              unit="batches"
              empty={
                <Empty icon={History} title="No matching batches">
                  <p>Completed downloads appear here for review and reissue.</p>
                </Empty>
              }
              columns={[
                {
                  name: 'Batch',
                  render: (b) => (
                    <button className="text-link" onClick={() => detail(b)}>
                      {b.id}
                    </button>
                  ),
                },
                { name: 'Payer', render: (b) => b.payer, sort: (b) => b.payer },
                { name: 'Type', render: (b) => fileType(all.find((m) => b.keys.includes(m.key))!) },
                {
                  name: 'Prepared',
                  render: (b) => (
                    <>
                      {dateText(b.at)}
                      <small>{fullName(state, b.by)}</small>
                    </>
                  ),
                  sort: (b) => b.at,
                },
                { name: 'Records', render: (b) => b.keys.length, sort: (b) => b.keys.length },
                {
                  name: 'Action',
                  className: 'buttons',
                  render: (b) => (
                    <Button className="sm" icon={Files} onClick={() => detail(b)}>
                      View batch
                    </Button>
                  ),
                },
              ]}
            />
          ) : (
            <Sheet
              label="Export worklist"
              rows={rows}
              id={(m) => m.key}
              onRow={(m) => open(m.c, m.f.id)}
              empty={
                <Empty icon={FileCheck} title="No matching records ready">
                  <p>Check filters or review the batch history. Active audit holds are excluded.</p>
                </Empty>
              }
              columns={[
                {
                  name: 'Patient',
                  render: (m) => <Member chart={m.c} click={() => open(m.c, m.f.id)} />,
                  sort: (m) => m.c.name,
                },
                { name: 'Payer', render: (m) => m.c.payer, sort: (m) => m.c.payer },
                {
                  name: 'Service date',
                  render: (m) => (
                    <>
                      {dateText(serviceDate(m))}
                      <small>{m.f.claim?.id || m.c.provider}</small>
                    </>
                  ),
                  sort: serviceDate,
                },
                {
                  name: 'Diagnosis',
                  render: (m) => (
                    <>
                      <b>{m.f.code}</b>
                      <small className="subline" title={m.f.label}>
                        {m.f.label}
                      </small>
                    </>
                  ),
                  sort: (m) => m.f.code,
                },
                {
                  name: 'Category',
                  render: (m) => (
                    <span className={'tag ' + m.f.bucket}>{m.f.program || hccText(m.f.code, m.c.sex)}</span>
                  ),
                },
                {
                  name: 'Reviewer',
                  render: (m) => fullName(state, m.d.by),
                  sort: (m) => fullName(state, m.d.by),
                },
                {
                  name: 'Action',
                  className: 'buttons',
                  render: (m) => (
                    <Button className="sm" onClick={() => open(m.c, m.f.id)}>
                      Review
                    </Button>
                  ),
                },
              ]}
            />
          )}
        </section>
      </div>
      <p className="helper-line">
        <Info size={17} />
        {waiting.length} completed {waiting.length === 1 ? 'review is' : 'reviews are'} on audit hold. Exports
        are demonstration files only. Aster never sends data to plans or CMS.
      </p>
      <Details title="What’s in a staging file?">
        <div className="flow">
          <p>
            Additions use an alternate submission method (ASM) example with member, service, provider,
            diagnosis, evidence and review identifiers. Deletions include the original claim reference for a
            linked chart review record (CRR). Non-payment items are separated from risk-adjusting diagnoses.
          </p>
          <p>
            Each payer is batched separately. The sample layouts illustrate delimiter, date and diagnosis
            formatting. A production implementation needs the payer’s companion guide, verified source
            identifiers and acceptance testing. These files cannot be submitted as 837 transactions.
          </p>
          <a
            href="https://www.csscoperations.com/internet/csscw3_files.nsf/F2/ED_Submission_Processing_Guide_20221130_v5.1.pdf/%24FILE/ED_Submission_Processing_Guide_20221130_v5.1.pdf#page=21"
            target="_blank"
            rel="noreferrer"
          >
            Encounter Data Submission and Processing Guide (PDF)
          </a>
        </div>
      </Details>
      {!!preview.length && (
        <Prepare
          rows={preview}
          existing={batch}
          close={(done) => {
            set([])
            inspect(undefined)
            if (done) {
              show('Batch history')
              choose('')
              search('')
            }
          }}
        />
      )}
    </div>
  )
}
