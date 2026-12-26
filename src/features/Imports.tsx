import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  CloudUpload,
  Download,
  FileJson2,
  Files,
  Pause,
  Play,
  Radio,
  ShieldCheck,
  SkipForward,
  Upload,
} from 'lucide-react'
import { useWorkspace } from '../session'
import { dateText, timeText, fullName, visit, snapshotDay, dayOffset, type Chart } from '../domain/types'
import { saveFile, csv } from '../domain/downloads'
import { readCharts, duplicates, readSchedule, type Intake } from '../domain/imports'
import { packet } from '../domain/validation'
import { allCharts, lookup } from '../domain/review'
import { feedCharts } from '../fixtures/charts'
import { mockExample, fhirExample } from '../fixtures/examples'
import {
  Button,
  Field,
  Modal,
  Notice,
  PageHead,
  SearchBox,
  Select,
  StatusTag,
  Tabs,
  Empty,
  Details,
} from '../ui/primitives'
import { Sheet, Member, PanelTitle } from '../ui/Sheet'

const sections = ['Chart files', 'Schedule', 'Simulated feed'] as const
type Mode = (typeof sections)[number]
type Preview = { filename: string } & (
  { kind: 'charts'; data: Intake } | { kind: 'schedule'; data: ReturnType<typeof readSchedule> }
)
function Feed({ remaining }: { remaining: Chart[] }) {
  const { send, go, setYear } = useWorkspace()
  const [running, start] = useState(false),
    [busy, wait] = useState(false),
    [seconds, change] = useState(15)
  const ref = useRef(false)
  const item = remaining[0]
  async function take() {
    if (!item || busy || ref.current) return
    wait(true)
    ref.current = true
    try {
      const result = await send(
        { type: 'ingest', source: 'Feed', packet: packet([item]) },
        item.name + ' added to the work queue',
      )
      if (!result || remaining.length === 1) start(false)
    } finally {
      ref.current = false
      wait(false)
    }
  }
  useEffect(() => {
    if (!running || !item || busy) return
    const timer = setTimeout(() => void take(), seconds * 1000)
    return () => clearTimeout(timer)
  }, [running, item, seconds, busy])
  return (
    <div className="intake-grid">
      <div className="feed-card">
        <span className={'intake-icon ' + (running ? 'running' : '')}>
          <Radio size={28} />
        </span>
        <h2>{running ? 'Feed running' : item ? 'Simulated chart feed' : 'Feed complete'}</h2>
        <p className="muted">
          {remaining.length} of {feedCharts.length} cases remaining. Records enter the CY 2026 queue unassigned.
          The simulation stops when you leave this tab.
        </p>
        {item ? (
          <div className="inline">
            <Button
              variant="primary"
              icon={running ? Pause : Play}
              disabled={busy}
              onClick={() => start(!running)}
            >
              {running ? 'Pause feed' : 'Start feed'}
            </Button>
            <Button icon={SkipForward} onClick={take} disabled={busy}>
              Import one now
            </Button>
          </div>
        ) : (
          <Button
            variant="primary"
            onClick={() => {
              setYear(2026)
              go('queue')
            }}
          >
            Open work queue
          </Button>
        )}
      </div>
      <div className="intake-side flow">
        <h3>Feed settings</h3>
        <Field label="Delivery interval">
          <Select value={seconds} disabled={busy} onChange={(e) => change(+e.target.value)}>
            <option value="5">5 seconds</option>
            <option value="15">15 seconds</option>
            <option value="30">30 seconds</option>
            <option value="60">1 minute</option>
          </Select>
        </Field>
        {item && (
          <div className="soft-block">
            <small>Next chart</small>
            <h4>{item.name}</h4>
            <p className="minor">
              {item.payer} · {item.findings.length} findings
            </p>
          </div>
        )}
        <p className="minor">
          This feed replays authored training charts. There is no connection to a live EHR or payer.
        </p>
      </div>
    </div>
  )
}
function Approval({ item, close, done }: { item: Preview; close: () => void; done: (year: number) => void }) {
  const { state, send, scope } = useWorkspace()
  const [synthetic, confirm] = useState(false),
    [busy, wait] = useState(false)
  const schedule = item.kind === 'schedule'
  const list = allCharts(state)
  const rows = schedule ? [] : item.data.packet.charts
  const duplicate = duplicates(rows, state)
  const current = list.filter((c) => c.year === 2026)
  const tooMany = rows.length + state.imports.length > 60
  async function submit() {
    if (busy || !synthetic || tooMany || duplicate.length) return
    wait(true)
    const result = schedule
      ? await send({ type: 'schedule', appointments: item.data }, 'Schedule updated')
      : await send(
          { type: 'ingest', ...item.data },
          rows.length === 1 ? 'Chart imported' : rows.length + ' charts imported',
        )
    wait(false)
    if (result) done(schedule ? 2026 : rows[0].year)
  }
  return (
    <Modal
      title={schedule ? 'Check appointments' : 'Check charts'}
      wide
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            icon={Upload}
            disabled={busy || !synthetic || !!duplicate.length || tooMany}
            onClick={submit}
          >
            {schedule ? 'Apply schedule' : 'Confirm import'}
          </Button>
        </>
      }
    >
      <div className="flow">
        <p>
          <b>{item.filename}</b> ·{' '}
          {item.data instanceof Array
            ? item.data.length + ' appointments'
            : item.data.source + ' · ' + rows.length + ' charts'}
        </p>
        {schedule ? (
          <Sheet
            rows={item.data}
            id={(m) => m.memberId}
            label="Appointment matches"
            compact
            size={5}
            columns={[
              { name: 'Member ID', render: (m) => m.memberId },
              { name: 'Patient', render: (m) => current.find((c) => c.memberId === m.memberId)?.name },
              {
                name: 'Existing visit',
                render: (m) => {
                  const c = current.find((c) => c.memberId === m.memberId)!
                  return dateText(visit(c, state.reviews[c.id]))
                },
              },
              { name: 'New visit', render: (m) => <strong>{dateText(m.date)}</strong> },
            ]}
          />
        ) : (
          <Sheet
            rows={rows}
            id={(m) => m.id + '/' + rows.indexOf(m)}
            label="Incoming charts"
            compact
            size={5}
            columns={[
              {
                name: 'Patient',
                render: (m) => (
                  <>
                    <b>{m.name}</b>
                    <small>{m.memberId}</small>
                  </>
                ),
              },
              { name: 'Year', render: (m) => m.year },
              { name: 'Documents', render: (m) => m.documents.length },
              { name: 'Findings', render: (m) => m.findings.length },
              {
                name: 'Check',
                render: (m) => <StatusTag status={duplicate.includes(m) ? 'Duplicate' : 'Ready'} />,
              },
            ]}
          />
        )}
        {duplicate.length > 0 ? (
          <Notice tone="danger">
            A chart ID or member and year already exists in the workspace or file. No changes will be made.
            Correct the file and try again.
          </Notice>
        ) : tooMany ? (
          <Notice tone="danger">This file exceeds the limit of 60 imported charts. Try a smaller file.</Notice>
        ) : (
          <>
            <Notice>
              {schedule
                ? 'Matching outreach will close. Prospective tasks will become draft queries.'
                : item.data.source === 'Chart file'
                  ? 'These charts will enter the queue unassigned. Reviewers must verify the supplied classifications and eligibility indicators.'
                  : 'No payer claims were supplied. Only recognized chronic codes are staged as prospective questions. No additions or deletions are inferred.'}
            </Notice>
            <label>
              <input type="checkbox" checked={synthetic} onChange={(e) => confirm(e.target.checked)} />I confirm
              all records are synthetic and safe to store{' '}
              {scope ? 'in the shared team demo' : 'in this browser'}.
            </label>
          </>
        )}
      </div>
    </Modal>
  )
}

export function Imports() {
  const { screen, go, setYear, state, open, scope } = useWorkspace()
  const [mode, switchMode] = useState<Mode>(screen.id === 'schedule' ? 'Schedule' : 'Chart files')
  const [drag, over] = useState(false),
    [error, report] = useState(''),
    [preview, show] = useState<Preview>()
  const [example, select] = useState('Aster chart packet'),
    [q, search] = useState('')
  const [reading, set] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const remaining = feedCharts.filter(
    (c) =>
      !Object.hasOwn(state.reviews, c.id) &&
      !state.imports.some((m) => m.memberId === c.memberId && m.year === c.year),
  )
  const next = remaining[0]
  const schedule = mode === 'Schedule'
  const noVisit = allCharts(state).filter((c) => c.year === 2026 && !visit(c, state.reviews[c.id]))
  function parse(filename: string, raw: string) {
    report('')
    try {
      show(
        schedule
          ? { filename, kind: 'schedule', data: readSchedule(raw, state) }
          : { filename, kind: 'charts', data: readCharts(raw) },
      )
    } catch (e) {
      report(e instanceof Error ? e.message : 'The file could not be read.')
    }
  }
  async function receive(file?: File) {
    if (!file || reading) return
    if (!file.name.toLowerCase().endsWith(schedule ? '.csv' : '.json')) {
      report('Choose a ' + (schedule ? 'schedule CSV' : 'chart JSON') + ' file.')
      return
    }
    if (file.size > (schedule ? 100000 : 1000000)) {
      report('This demo accepts files up to ' + (schedule ? '100 KB' : '1 MB') + '.')
      return
    }
    set(true)
    try {
      parse(file.name, await file.text())
    } catch {
      report('The file could not be opened.')
    } finally {
      set(false)
    }
  }
  function sample(download: boolean) {
    const alias = schedule
      ? 'schedule'
      : example === 'Aster chart packet'
        ? 'packet'
        : example === 'Mock EMR patient'
          ? 'mock-emr'
          : 'fhir-r4'
    const filename = 'Aster-sample-' + alias + (schedule ? '.csv' : '.json')
    const rows = noVisit.length
      ? noVisit.slice(0, 5)
      : allCharts(state)
          .filter((c) => c.year === 2026)
          .slice(0, 3)
    const data = schedule
      ? csv([['memberId', 'date'], ...rows.map((c, i) => [c.memberId, dayOffset(snapshotDay, 3 + i)])])
      : JSON.stringify(
          alias === 'packet'
            ? packet([next || feedCharts[0]])
            : alias === 'mock-emr'
              ? mockExample
              : fhirExample,
          null,
          2,
        )
    if (download) saveFile(filename, data, schedule ? 'text/csv' : 'application/json')
    else parse(filename, data)
  }
  const log = state.events
    .filter((e) => e.chart && e.title === (schedule ? 'Visit scheduled' : 'Chart imported'))
    .map((e) => ({ ...e, c: lookup(state, e.chart!) }))
    .filter((m) => [m.c.name, m.c.memberId, m.detail].join(' ').toLowerCase().includes(q.toLowerCase().trim()))
  return (
    <div className="stack">
      <div>
        <PageHead title="Data imports" year={false} demo>
          <Button icon={Files} onClick={() => go('queue')}>
            Open work queue
          </Button>
        </PageHead>
        <section className="panel">
          <div className="tabs-line">
            <Tabs
              options={sections}
              value={mode}
              onChange={(s) => {
                switchMode(s)
                search('')
                report('')
                over(false)
              }}
            />
          </div>
          {mode === 'Simulated feed' ? (
            <Feed remaining={remaining} />
          ) : (
            <>
              <div className="intake-grid">
                <div
                  className={'dropzone ' + (drag ? 'dropping' : '')}
                  onDragOver={(e) => {
                    e.preventDefault()
                    over(true)
                  }}
                  onDragLeave={() => over(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    over(false)
                    if (e.dataTransfer.files.length !== 1) report('Choose one file at a time.')
                    else void receive(e.dataTransfer.files[0])
                  }}
                >
                  <span className="intake-icon">
                    {schedule ? <CalendarDays size={27} /> : <CloudUpload size={29} />}
                  </span>
                  <h2>{schedule ? 'Import a schedule' : 'Import synthetic charts'}</h2>
                  <p>Drop a {schedule ? 'CSV' : 'JSON'} file here or choose it from your device.</p>
                  <Button
                    icon={Upload}
                    variant="primary"
                    disabled={reading}
                    onClick={() => input.current?.click()}
                  >
                    {reading ? 'Checking file…' : 'Choose file'}
                  </Button>
                  <input
                    hidden
                    ref={input}
                    type="file"
                    aria-label={schedule ? 'Schedule file' : 'Chart file'}
                    accept={schedule ? '.csv,text/csv' : '.json,application/json'}
                    onChange={(e) => {
                      void receive(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <small>{schedule ? 'Up to 200 visits · 100 KB' : 'Up to 12 charts per packet · 1 MB'}</small>
                </div>
                <div className="intake-side flow">
                  <div>
                    <h3>{schedule ? 'Schedule template' : 'Sample files'}</h3>
                    <p className="minor">
                      {schedule
                        ? 'Match CY 2026 members using the memberId and date columns. Dates use YYYY-MM-DD.'
                        : 'Try a prepared training record or download an example to see the file structure.'}
                    </p>
                  </div>
                  {schedule ? (
                    <div className="soft-block">
                      <strong>{noVisit.length} members without a visit</strong>
                      <small> · CY 2026</small>
                    </div>
                  ) : (
                    <Field label="Format">
                      <Select icon={FileJson2} value={example} onChange={(e) => select(e.target.value)}>
                        <option>Aster chart packet</option>
                        <option>Mock EMR patient</option>
                        <option>FHIR R4 bundle</option>
                      </Select>
                    </Field>
                  )}
                  <div className="sample-actions">
                    <Button icon={Download} onClick={() => sample(true)}>
                      Download
                    </Button>
                    <Button variant="soft" onClick={() => sample(false)}>
                      Try sample
                      <ArrowRight size={16} />
                    </Button>
                  </div>
                </div>
              </div>
              {error && (
                <div role="alert">
                  <Notice tone="danger">{error}</Notice>
                </div>
              )}
              <div className="intake-warning">
                <ShieldCheck size={18} />
                <span>
                  <strong>Synthetic data only.</strong> Never upload real patient records or protected health
                  information.{' '}
                  {scope
                    ? 'Confirmed imports are visible to this team.'
                    : 'Files are processed and stored in this browser.'}
                </span>
              </div>
            </>
          )}
        </section>
      </div>
      <section className="panel">
        <PanelTitle
          title={schedule ? 'Schedule updates' : 'Import history'}
          info={
            schedule
              ? 'Current-year appointment matches'
              : state.imports.length + ' of 60 imported chart slots used'
          }
        >
          {!!(log.length || q) && <SearchBox value={q} onChange={search} />}
        </PanelTitle>
        <Sheet
          label="Imported records"
          rows={log}
          id={(m) => m.at + m.c.id}
          compact
          size={6}
          onRow={(m) => open(m.c)}
          columns={[
            { name: 'Patient', render: (m) => <Member chart={m.c} />, sort: (m) => m.c.name },
            { name: schedule ? 'Appointment' : 'Source', render: (m) => m.detail },
            { name: 'Imported by', render: (m) => fullName(state, m.by) },
            { name: 'Time', render: (m) => timeText(m.at), sort: (m) => m.at },
            { name: 'Chart status', render: (m) => <StatusTag status={state.reviews[m.c.id].status} /> },
          ]}
          empty={
            <Empty
              icon={schedule ? CalendarDays : Files}
              title={q ? 'No matches' : schedule ? 'No schedule updates yet' : 'No files imported yet'}
            >
              <p>
                {q
                  ? 'Try a different patient or member ID.'
                  : schedule
                    ? 'Visits entered in a chart and imported appointments will appear here.'
                    : 'Confirmed files and charts received from the simulated feed will appear here.'}
              </p>
            </Empty>
          }
        />
      </section>
      {preview && (
        <Approval
          item={preview}
          close={() => show(undefined)}
          done={(y) => {
            setYear(y)
            show(undefined)
            search('')
          }}
        />
      )}
      <Details title="Supported files and validation">
        <div className="flow">
          <p>
            <b>Aster chart packet</b> · JSON with format aster-cdi/1, synthetic set to true and one to twelve
            reconciled charts. Each claim needs an eligible date, source flags and linked evidence. Unknown or
            duplicate records prevent the entire import.
          </p>
          <p>
            <b>Mock EMR</b> · A single exported Patient object with a current-year encounter. The importer reads
            the problem list, assessments, medications, labs, vitals and imaging. Only chronic codes in the
            training catalog can become prospective findings.
          </p>
          <p>
            <b>FHIR R4 subset</b> · A synthetic collection Bundle with the HTEST security label, one Patient and
            a finished Encounter. Use confirmed, active ICD-10-CM Condition entries. Observation and Appointment
            are optional. Other resource types are not supported.
          </p>
          <p>
            <b>Scope</b> · Ages 65–115 at Feb 1, 2026. Use the Dec 26, 2026 census for record dates.
            Appointments must fall between Dec 27, 2026 and Dec 31, 2027. Every member ID and review year must
            be unique.
          </p>
        </div>
      </Details>
    </div>
  )
}
