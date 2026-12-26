import { useState } from 'react'
import { ClipboardCheck, Download, Shuffle, ShieldCheck, ArrowUpRight, Info } from 'lucide-react'
import { useWorkspace } from '../session'
import {
  assignee,
  bucketLabels,
  buckets,
  canAudit,
  dateText,
  fullName,
  timeText,
  type Audit,
} from '../domain/types'
import { serviceHold } from '../domain/tasks'
import { lookup, independent, decisionLabel, currentLock } from '../domain/review'
import { downloadCSV } from '../domain/downloads'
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
} from '../ui/primitives'
import { Sheet, Member, matches, distinct } from '../ui/Sheet'

type Close = { close: () => void }
function Sampling({ close }: Close) {
  const { state, actor, charts, send, scope } = useWorkspace()
  const candidates = state.users.filter((u) => canAudit(u) && !u.disabled && (!scope || !u.demo))
  const [auditor, assign] = useState(candidates.find((u) => u.role === 'Auditor')?.id || actor.id)
  const [payer, filter] = useState(''),
    [bucket, select] = useState(''),
    [reviewer, choose] = useState('')
  const [amount, input] = useState('1'),
    [rate, useRate] = useState(false),
    [busy, update] = useState(false)
  const completed = charts.filter(
    (c) =>
      state.reviews[c.id].status === 'Completed' &&
      !currentLock(state.reviews[c.id]) &&
      !serviceHold(state, c) &&
      !state.batches.some((b) => b.keys.some((k) => k.startsWith(c.id + '/'))),
  )
  const eligible = completed.filter(
    (c) =>
      independent(state.reviews[c.id], auditor) &&
      (!bucket || c.findings.some((f) => f.bucket === bucket)) &&
      (!payer || c.payer === payer) &&
      (!reviewer || state.reviews[c.id].completedBy === reviewer),
  )
  const max = rate ? 100 : eligible.length,
    count = rate ? Math.ceil((eligible.length * Number(amount)) / 100) : Number(amount)
  const okay =
    Number.isInteger(+amount) && +amount >= 1 && +amount <= max && count <= eligible.length && count > 0
  async function request() {
    update(true)
    if (
      await send(
        { type: 'sample', charts: eligible.map((c) => c.id), count, auditor },
        count + (count === 1 ? ' chart' : ' charts') + ' routed to audit',
      )
    )
      close()
    update(false)
  }
  return (
    <Modal
      title="Create random sample"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" icon={Shuffle} disabled={!okay || busy} onClick={request}>
            Create sample
          </Button>
        </>
      }
    >
      <div className="flow">
        <div className="fields">
          <Field label="Payer">
            <Select value={payer} onChange={(e) => filter(e.target.value)}>
              <option value="">All payers</option>
              {distinct(completed.map((c) => c.payer)).map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </Field>
          <Field label="Finding category">
            <Select value={bucket} onChange={(e) => select(e.target.value)}>
              <option value="">All categories</option>
              {buckets.map((k) => (
                <option key={k} value={k}>
                  {bucketLabels[k]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Reviewer">
            <Select value={reviewer} onChange={(e) => choose(e.target.value)}>
              <option value="">All reviewers</option>
              {distinct(completed.map((c) => state.reviews[c.id].completedBy!)).map((u) => (
                <option key={u} value={u}>
                  {fullName(state, u)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Assigned auditor">
            <Select value={auditor} onChange={(e) => assign(e.target.value)}>
              {candidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sample by">
            <Select
              value={rate ? 'rate' : 'count'}
              onChange={(e) => {
                useRate(e.target.value === 'rate')
                input(e.target.value === 'rate' ? '10' : '1')
              }}
            >
              <option value="count">Chart count</option>
              <option value="rate">Percentage</option>
            </Select>
          </Field>
          <Field label={rate ? 'Percent of pool' : 'Charts to select'}>
            <input
              type="number"
              min={1}
              max={max}
              step={1}
              value={amount}
              onChange={(e) => input(e.target.value)}
            />
          </Field>
        </div>
        <Notice tone={okay ? 'info' : 'warning'}>
          {eligible.length
            ? okay
              ? count + ' of ' + eligible.length + ' eligible reviews will be selected without replacement.'
              : 'Enter a whole number from 1 to ' + max + '.'
            : 'No completed reviews meet these criteria.'}
        </Notice>
        <p className="minor">
          Only completed, unexported charts are eligible. The assigned auditor’s own reviews are excluded. A
          selected chart is held from exports until it passes audit.
        </p>
      </div>
    </Modal>
  )
}
function Detail({ a, close }: Close & { a: Audit }) {
  const { state, open, actor } = useWorkspace()
  const c = lookup(state, a.chart),
    r = state.reviews[c.id]
  return (
    <Modal
      title="Audit record"
      wide
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Close</Button>
          <Button variant="primary" icon={ArrowUpRight} onClick={() => open(c)}>
            {canAudit(actor) && !a.result ? 'Review chart' : 'Open chart'}
          </Button>
        </>
      }
    >
      <div className="flow">
        <div className="dialog-context">
          <div>
            <h3>{c.name}</h3>
            <small>
              {c.memberId} · {c.payer}
            </small>
          </div>
          <StatusTag status={a.result || 'Open'} />
        </div>
        <div>
          <h4>{a.source}</h4>
          <p className="readable">{a.reason}</p>
          <small>
            {timeText(a.opened)} · {fullName(state, a.createdBy)}
          </small>
        </div>
        {a.result ? (
          <Notice tone={a.result === 'Returned' ? 'warning' : 'success'}>
            <b>{a.result}</b> · {a.feedback}
            <p className="minor">
              {fullName(state, a.by)} · {timeText(a.closed!)}
            </p>
          </Notice>
        ) : (
          <Notice>
            Assigned to {fullName(state, a.assigned)} ·{' '}
            {r.completed
              ? 'Independent validation required.'
              : 'Review the escalation before coding can resume.'}
          </Notice>
        )}
        <div>
          <h4>Decisions when opened</h4>
          <div className="decision-list">
            {c.findings.map((f) => {
              const d = a.prior?.[f.id]
              return (
                <button key={f.id} onClick={() => open(c, f.id)}>
                  <span>
                    <b>{f.code}</b> {f.label}
                    {d && (
                      <small>
                        {fullName(state, d.by)} · {d.reason || d.comment || dateText(d.at)}
                      </small>
                    )}
                  </span>
                  <strong>
                    {a.findings?.includes(f.id)
                      ? 'Reopened'
                      : a.retained?.includes(f.id)
                        ? 'Kept unchanged'
                        : decisionLabel(f, d?.action) || 'No decision'}
                  </strong>
                  <ArrowUpRight size={16} />
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </Modal>
  )
}
const auditTabs = ['Open audits', 'Returned', 'History'] as const
export function Audits() {
  const { state, charts, year, actor, open, scope, switcher } = useWorkspace()
  const auditor = canAudit(actor)
  const [sample, show] = useState(false),
    [q, search] = useState(''),
    [tab, choose] = useState<(typeof auditTabs)[number]>('Open audits')
  const [reason, filter] = useState(''),
    [mine, onlyMine] = useState(false),
    [id, select] = useState('')
  const history = state.audits
    .filter(
      (a) =>
        charts.some((c) => a.chart === c.id) &&
        (auditor ||
          a.createdBy === actor.id ||
          assignee(state.reviews[a.chart]) === actor.id ||
          Object.values(a.prior || {}).some((d) => d.by === actor.id)),
    )
    .sort((a, b) => (b.closed || b.opened).localeCompare(a.closed || a.opened))
  const groups = {
    'Open audits': history.filter((a) => !a.result),
    Returned: history.filter((a) => a.result === 'Returned'),
    History: history.filter((a) => !!a.result),
  }
  const rows = groups[tab].filter(
    (a) =>
      matches(
        lookup(state, a.chart),
        q,
        a.reason + ' ' + a.feedback + ' ' + fullName(state, a.by || a.assigned),
      ) &&
      (!reason || a.source === reason) &&
      (!mine || actor.id === (a.by || a.assigned)),
  )
  const current = history.find((a) => a.id === id)
  const active = tab === 'Open audits'
  function download() {
    downloadCSV('audits-' + year, [
      [
        'Synthetic member',
        'Payer',
        'Source',
        'Reason',
        'Opened',
        'Requested by',
        'Assigned',
        'Outcome',
        'Reviewer',
        'Closed',
        'Feedback',
        'Reopened ICD-10-CM',
      ],
      ...rows.map((a) => {
        const c = lookup(state, a.chart)
        return [
          c.memberId,
          c.payer,
          a.source,
          a.reason,
          a.opened,
          fullName(state, a.createdBy),
          fullName(state, a.assigned),
          a.result || 'Open',
          a.by && fullName(state, a.by),
          a.closed,
          a.feedback,
          c.findings
            .filter((f) => a.findings?.includes(f.id))
            .map((f) => f.code)
            .join(', '),
        ]
      }),
    ])
  }
  return (
    <div className="stack">
      <div>
        <PageHead title="Audits" demo>
          <Button icon={Download} onClick={download} disabled={!rows.length}>
            Export list
          </Button>
          {auditor ? (
            <Button icon={Shuffle} variant="primary" onClick={() => show(true)}>
              Random sample
            </Button>
          ) : (
            !scope && (
              <Button icon={ShieldCheck} variant="primary" onClick={() => switcher('audits')}>
                Switch role
              </Button>
            )
          )}
        </PageHead>
        <section className="panel">
          <div className="tabs-line">
            <Tabs
              options={auditTabs}
              value={tab}
              onChange={choose}
              counts={{
                'Open audits': groups['Open audits'].length,
                Returned: groups.Returned.length,
                History: groups.History.length,
              }}
            />
          </div>
          <div className="tools">
            <SearchBox value={q} onChange={search} placeholder="Search patient or audit reason" />
            <div className="inline">
              <Select aria-label="Audit source" value={reason} onChange={(e) => filter(e.target.value)}>
                <option value="">All sources</option>
                {distinct(history.map((a) => a.source)).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
              {auditor && (
                <Select
                  aria-label="Audit assignment"
                  value={mine ? 'mine' : 'all'}
                  onChange={(e) => onlyMine(e.target.value === 'mine')}
                >
                  <option value="all">All auditors</option>
                  <option value="mine">My audits</option>
                </Select>
              )}
            </div>
          </div>
          <Sheet
            rows={rows}
            label="Audit worklist"
            unit="audits"
            id={(a) => a.id}
            onRow={(a) => select(a.id)}
            empty={
              <Empty title="No matching audits" icon={ClipboardCheck}>
                <p>
                  {auditor
                    ? 'Try a different filter or review year.'
                    : 'Your escalations and quality checks will appear here.'}
                </p>
              </Empty>
            }
            columns={[
              {
                name: 'Patient',
                render: (a) => <Member chart={lookup(state, a.chart)} click={() => select(a.id)} />,
                sort: (a) => lookup(state, a.chart).name,
              },
              {
                name: 'Source',
                className: 'col-title',
                render: (a) => (
                  <>
                    <button className="text-link" onClick={() => select(a.id)}>
                      {a.source}
                    </button>
                    <small className="subline" title={a.reason}>
                      {a.feedback || a.reason}
                    </small>
                  </>
                ),
                sort: (a) => a.source,
              },
              {
                name: active ? 'Opened' : 'Closed',
                render: (a) => dateText(a.closed || a.opened),
                sort: (a) => a.closed || a.opened,
              },
              {
                name: 'Auditor',
                render: (a) => fullName(state, a.by || a.assigned),
                sort: (a) => fullName(state, a.by || a.assigned),
              },
              {
                name: active ? 'Reviewer' : 'Outcome',
                render: (a) =>
                  active ? fullName(state, assignee(state.reviews[a.chart])) : <StatusTag status={a.result!} />,
                sort: (a) => a.result || fullName(state, assignee(state.reviews[a.chart])),
              },
              {
                name: 'Action',
                className: 'buttons',
                render: (a) => (
                  <Button
                    className="sm"
                    variant={active && auditor ? 'soft' : 'secondary'}
                    onClick={() => (active && auditor ? open(lookup(state, a.chart)) : select(a.id))}
                  >
                    {active && auditor ? 'Review chart' : 'View audit'}
                  </Button>
                ),
              },
            ]}
          />
        </section>
      </div>
      <p className="helper-line">
        <Info size={17} />
        {auditor
          ? 'Completed reviews use a ' +
            state.settings.sampleRate +
            '% automatic sampling rate. Auditors can also sample by category or start an audit from a completed chart.'
          : 'Only your escalations and audits are shown. An auditor, manager or administrator can record dispositions.'}
      </p>
      {sample && (
        <Sampling
          close={() => {
            show(false)
            choose('Open audits')
            search('')
            filter('')
            onlyMine(false)
          }}
        />
      )}
      {current && <Detail a={current} close={() => select('')} />}
    </div>
  )
}
