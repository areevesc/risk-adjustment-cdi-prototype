import { useMemo, useState } from 'react'
import { Download, Info, SlidersHorizontal, X } from 'lucide-react'
import { useWorkspace } from '../session'
import {
  dateText,
  codingTiming,
  canDocument,
  formatRate,
  fullName,
  bucketLabels,
  assignee,
  visit,
  type State,
  type Chart,
} from '../domain/types'
import {
  summarize,
  rafTotals,
  groupRows,
  timeline,
  type MemberRow,
  type Metrics,
  type DecisionRow,
} from '../domain/metrics'
import { decisionLabel } from '../domain/review'
import { hccText, raf, modelDescription } from '../domain/risk'
import { downloadCSV } from '../domain/downloads'
import {
  Button,
  Field,
  Modal,
  Notice,
  PageHead,
  Select,
  StatusTag,
  Tabs,
  Empty,
  Avatar,
  Icon,
} from '../ui/primitives'
import { Sheet, Member, distinct } from '../ui/Sheet'
import { StatsCards, Activity, Donut, type Drill } from './Charts'
import { CdiActivity } from './CdiActivity'
import { Exceptions } from './Exceptions'
import { RiskDetail } from './ReviewDialogs'

const defaults = { payer: '', provider: '', reviewer: '', clinic: '' }
type Filters = typeof defaults
function FilterDialog({
  team,
  filters,
  close,
  apply,
}: {
  team: boolean
  filters: Filters
  close: () => void
  apply: (v: Filters) => void
}) {
  const { charts, state } = useWorkspace()
  const [draft, set] = useState(filters)
  return (
    <Modal
      title="Filter insights"
      onClose={close}
      footer={
        <>
          <Button className="left" variant="link" onClick={() => set(defaults)}>
            Reset filters
          </Button>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" onClick={() => apply(draft)}>
            Apply filters
          </Button>
        </>
      }
    >
      <div className="flow">
        {(['payer', 'clinic', 'provider', 'reviewer'] as const)
          .filter((k) => team || k !== 'reviewer')
          .map((key) => {
            const reviewers = distinct(
              charts.map((c) => state.reviews[c.id].completedBy || assignee(state.reviews[c.id])),
            )
            const options = key === 'reviewer' ? reviewers : distinct(charts.map((c) => c[key]))
            return (
              <Field label={key[0].toUpperCase() + key.slice(1)} key={key}>
                <Select value={draft[key]} onChange={(e) => set({ ...draft, [key]: e.target.value })}>
                  <option value="">All {key}s</option>
                  {options.map((k) => (
                    <option key={k} value={k || '-'}>
                      {key === 'reviewer' ? fullName(state, k) : k}
                    </option>
                  ))}
                </Select>
              </Field>
            )
          })}
      </div>
    </Modal>
  )
}

function MemberTable({ rows }: { rows: MemberRow[] }) {
  const { open } = useWorkspace()
  return (
    <Sheet
      label="Patient activity"
      rows={rows}
      id={(m) => m.c.id}
      compact
      size={8}
      onRow={(m) => open(m.c)}
      columns={[
        { name: 'Patient', render: (m) => <Member chart={m.c} />, sort: (m) => m.c.name },
        { name: 'Status', render: (m) => <StatusTag status={m.r.status} />, sort: (m) => m.r.status },
        { name: 'Decisions', render: (m) => Object.keys(m.r.decisions).length + ' / ' + m.c.findings.length },
        { name: 'Timing', render: (m) => codingTiming(m.c), sort: (m) => codingTiming(m.c) },
        {
          name: 'Total RAF',
          render: (m) => (m.c.concurrent ? '—' : raf(m.risk.current.total)),
          sort: (m) => m.risk.current.total,
        },
        {
          name: 'Completed',
          render: (m) => (m.reviewed ? dateText(m.reviewed) : '—'),
          sort: (m) => m.reviewed || '9999',
        },
      ]}
    />
  )
}
function DecisionTable({ rows }: { rows: DecisionRow[] }) {
  const { open } = useWorkspace()
  return (
    <Sheet
      label="Condition decisions"
      rows={rows}
      id={(m) => m.c.id + '/' + m.f.id}
      compact
      size={8}
      onRow={(m) => open(m.c, m.f.id)}
      empty={<Empty title="No decisions in this group" />}
      columns={[
        {
          name: 'Patient',
          render: (m) => <Member chart={m.c} click={() => open(m.c, m.f.id)} />,
          sort: (m) => m.c.name,
        },
        {
          name: 'ICD-10-CM',
          render: (m) => (
            <span className="inline">
              <Icon size={16} bucket={m.f.bucket} />
              {m.f.code}
            </span>
          ),
          sort: (m) => m.f.code,
        },
        {
          name: 'Suggested',
          render: (m) => decisionLabel(m.f, m.rec) || '—',
          sort: (m) => decisionLabel(m.f, m.rec) || '',
        },
        {
          name: 'Decision',
          render: (m) => (
            <>
              <strong>
                {decisionLabel(m.f, m.d.action)}
                {m.d.code && ' · ' + m.d.code}
              </strong>
              {m.d.reason && <small>{m.d.reason}</small>}
            </>
          ),
          sort: (m) => decisionLabel(m.f, m.d.action) || '',
        },
        {
          name: 'Agreement',
          render: (m) =>
            m.rec ? (
              <span className={'tag ' + (m.match ? 'validated' : 'cdi')}>{m.match ? 'Agree' : 'Disagree'}</span>
            ) : (
              'Excluded'
            ),
        },
      ]}
    />
  )
}
function Detail({ drill, close }: { drill: Drill; close: () => void }) {
  const { state, year } = useWorkspace()
  const { rows, decisions } = drill
  function download() {
    if (decisions) downloadDecisions(decisions, state, year)
    else downloadMembers(rows, state, year)
  }
  return (
    <Modal
      wide
      title={drill.title}
      onClose={close}
      footer={
        <>
          <Button className="left" icon={Download} onClick={download} disabled={!(decisions || rows).length}>
            Export list
          </Button>
          <Button onClick={close}>Done</Button>
        </>
      }
    >
      <div className="flow">
        <p className="muted">{drill.description}</p>
        {decisions ? <DecisionTable rows={decisions} /> : <MemberTable rows={rows} />}
      </div>
    </Modal>
  )
}
function Rate({ a, b }: { a: number; b: number }) {
  return (
    <div className="rate" title={a + ' of ' + b}>
      <span>{formatRate(a, b)}</span>
      {!!b && <progress aria-label={a + ' of ' + b + ' agreed'} max={b} value={a} />}
    </div>
  )
}

function Groups({
  by,
  data,
  show,
}: {
  by: 'reviewer' | 'provider' | 'payer'
  data: Metrics
  show: (d: Drill) => void
}) {
  const { state } = useWorkspace()
  const groups = groupRows(data, by, state)
  const reviewer = by === 'reviewer'
  function details(g: (typeof groups)[number]) {
    const p = g.members.length
    show({
      title: g.name,
      description:
        p +
        ' charts · ' +
        g.reviewed +
        ' completed · ' +
        g.open +
        ' open follow-up tasks. ' +
        g.pass +
        ' of ' +
        g.audit.length +
        ' graded audits passed.' +
        (g.reviewed ? ' Average review time ' + g.minutes.toFixed(1) + ' minutes.' : ''),
      rows: g.members,
    })
  }
  return (
    <Sheet
      label={reviewer ? 'Team performance' : by === 'payer' ? 'Payer trends' : 'Provider trends'}
      compact
      size={8}
      id={(g) => g.key}
      rows={groups}
      onRow={details}
      columns={[
        {
          name: reviewer ? 'Reviewer' : by === 'provider' ? 'Provider' : 'Payer',
          sort: (g) => g.name,
          render: (g) => {
            const u = state.users.find((u) => u.id === g.key)
            return (
              <button className="text-link" onClick={() => details(g)}>
                {reviewer && u && <Avatar user={u} />}
                {g.name}
              </button>
            )
          },
        },
        {
          name: reviewer ? 'Assigned' : 'Charts',
          render: (g) => g.members.length,
          sort: (g) => g.members.length,
        },
        { name: 'Completed', render: (g) => g.reviewed, sort: (g) => g.reviewed },
        {
          name: reviewer ? 'Pended' : 'Open tasks',
          render: (g) => (reviewer ? g.pended : g.open),
          sort: (g) => (reviewer ? g.pended : g.open),
        },
        {
          name: reviewer ? 'Audits' : 'Queries',
          render: (g) => (reviewer ? g.audit.length : g.queries.length),
          sort: (g) => (reviewer ? g.audit.length : g.queries.length),
        },
        {
          name: reviewer ? 'Pass rate' : 'Response',
          render: (g) => (reviewer ? g.passRate : formatRate(g.answered, g.queries.length)),
          sort: (g) => (reviewer ? g.pass / (g.audit.length || 1) : g.answered / (g.queries.length || 1)),
        },
        {
          name: 'AI agreement',
          render: (g) => <Rate a={g.matches} b={g.ai.length} />,
          sort: (g) => g.matches / (g.ai.length || 1),
        },
      ]}
    />
  )
}
const metricNames: Record<string, string> = {
  original: 'Original claims',
  demographic: 'Demographic',
  closed: 'Closed clinical',
  open: 'Open opportunity',
  current: 'Total RAF',
  possible: 'All gaps supported',
}
function RiskTable({ data }: { data: Metrics }) {
  const [selected, select] = useState<Chart>()
  return (
    <>
      <div className="risk-totals">
        {rafTotals(data.rows).map((m) => (
          <div key={m.key}>
            <span>{metricNames[m.key]}</span>
            <b>{raf(m.value)}</b>
            <small>Avg {raf(m.average)}</small>
          </div>
        ))}
      </div>
      <Notice>
        {modelDescription}. Closed clinical RAF reflects current claims and staged changes. Open RAF is the
        modeled difference if all remaining opportunities were supported. It includes prospective questions
        until follow-up closes. This view excludes unbilled encounters.
      </Notice>
      <Sheet
        rows={data.rows.filter((m) => !m.c.concurrent)}
        label="Risk by patient"
        compact
        size={8}
        id={(m) => m.c.id}
        onRow={(m) => select(m.c)}
        columns={[
          {
            name: 'Patient',
            render: (m) => <Member chart={m.c} click={() => select(m.c)} />,
            sort: (m) => m.c.name,
          },
          { name: 'Baseline', render: (m) => raf(m.risk.original.total), sort: (m) => m.risk.original.total },
          {
            name: 'Demographic',
            render: (m) => raf(m.risk.current.demographic),
            sort: (m) => m.risk.current.demographic,
          },
          { name: 'Closed', render: (m) => raf(m.risk.closed), sort: (m) => m.risk.closed },
          { name: 'Open', render: (m) => raf(m.risk.open), sort: (m) => m.risk.open },
          {
            name: 'Total RAF',
            render: (m) => <b>{raf(m.risk.current.total)}</b>,
            sort: (m) => m.risk.current.total,
          },
          { name: 'Scenario', render: (m) => raf(m.risk.possible.total), sort: (m) => m.risk.possible.total },
        ]}
      />
      {selected && <RiskDetail c={selected} close={() => select(undefined)} />}
    </>
  )
}
function downloadDecisions(rows: DecisionRow[], state: State, year: number) {
  downloadCSV('decisions-' + year, [
    [
      'Member',
      'Review year',
      'Payer',
      'Reviewer',
      'ICD-10-CM',
      'HCC',
      'Category',
      'Suggested',
      'Decision',
      'Agreement',
      'Reason',
      'Comment',
      'Changed code',
      'At',
    ],
    ...rows.map((m) => [
      m.c.memberId,
      m.c.year,
      m.c.payer,
      fullName(state, m.d.by),
      m.f.code,
      hccText(m.f.code, m.c.sex),
      bucketLabels[m.f.bucket],
      decisionLabel(m.f, m.rec),
      decisionLabel(m.f, m.d.action),
      !m.rec ? 'Not shown' : m.match ? 'Agree' : 'Disagree',
      m.d.reason,
      m.d.comment,
      m.d.code,
      m.d.at,
    ]),
  ])
}
function memberValues(rows: MemberRow[], s: State) {
  return [
    [
      'Synthetic member',
      'Year',
      'Plan',
      'Provider',
      'Clinic',
      'Reviewer',
      'Received',
      'Status',
      'Completed',
      'Review seconds',
      'Next visit',
      'Decisions',
      'Timing',
      'Demographic RAF',
      'Closed clinical RAF',
      'Open RAF',
      'Total RAF',
      'Baseline RAF',
      'All gaps supported RAF',
    ],
    ...rows.map((m) => [
      m.c.memberId,
      m.c.year,
      m.c.payer,
      m.c.provider,
      m.c.clinic,
      fullName(s, m.assigned),
      m.c.received,
      m.r.status,
      m.r.completed,
      m.r.spent,
      visit(m.c, m.r),
      Object.keys(m.r.decisions).length,
      codingTiming(m.c),
      ...(m.c.concurrent
        ? Array(6).fill('')
        : [
            raf(m.risk.current.demographic),
            raf(m.risk.closed),
            raf(m.risk.open),
            raf(m.risk.current.total),
            raf(m.risk.original.total),
            raf(m.risk.possible.total),
          ]),
    ]),
  ]
}
function downloadMembers(rows: MemberRow[], s: State, year: number) {
  downloadCSV('charts-' + year, memberValues(rows, s))
}
function report(data: Metrics, s: State, year: number, team: boolean) {
  downloadCSV((team ? 'team' : 'personal') + '-report-' + year, [
    ['Aster CDI · Synthetic data only', year, modelDescription],
    [
      'Cohort',
      'Reviews completed',
      'In review',
      'Passes',
      'Graded audits',
      'Pass rate',
      'Decisions',
      'Matching suggestions',
      'Suggestions shown',
      'Agreement',
    ],
    [
      data.rows.length,
      data.finished.length,
      data.active.length,
      data.passed.length,
      data.graded.length,
      data.passRate,
      data.decisions.length,
      data.equal.length,
      data.seen.length,
      data.agreement,
    ],
    [],
    ['RAF', 'Sum', 'Average'],
    ...rafTotals(data.rows).map((m) => [metricNames[m.key], raf(m.value), raf(m.average)]),
    [],
    ...(team
      ? (['reviewer', 'provider', 'payer'] as const).flatMap((k) => [
          [
            k,
            'Charts',
            'Completed',
            'Pended',
            'Mean minutes',
            'Pass rate',
            'Queries',
            'Responses',
            'AI agreement',
          ],
          ...groupRows(data, k, s).map((g) => [
            g.name,
            g.members.length,
            g.reviewed,
            g.pended,
            g.minutes.toFixed(1),
            g.passRate,
            g.queries.length,
            g.answered,
            g.agreement,
          ]),
          [],
        ])
      : []),
    ...memberValues(data.rows, s),
  ])
}
export function Insights({ team = false }: { team?: boolean }) {
  const { actor, state, year, charts, go } = useWorkspace()
  const [documentation, view] = useState(actor.role === 'CDI Specialist')
  const cdiOnly = !team && actor.role === 'CDI Specialist'
  const mode =
    (team || canDocument(actor)) && !cdiOnly ? (
      <div className="phase-bar">
        <div className="phase-tabs" role="group" aria-label="Activity type">
          <button aria-pressed={!documentation} onClick={() => view(false)}>
            Coding activity
          </button>
          <button aria-pressed={documentation} onClick={() => view(true)}>
            CDI activity
          </button>
        </div>
        <p>
          {documentation
            ? 'Visits, questions and follow-up by CDI reviewer.'
            : 'Concurrent and retrospective coding. RAF summaries exclude unbilled visits.'}
        </p>
      </div>
    ) : null
  const auditing = !team && actor.role === 'Auditor'
  const tabs = team
    ? ['Team performance', 'RAF summary', 'Provider trends', 'Payers', 'AI agreement', 'Review exceptions']
    : ['My activity', 'RAF summary', 'AI agreement']
  const [filters, set] = useState(defaults),
    [filtering, filter] = useState(false)
  const [drill, show] = useState<Drill>(),
    [days, change] = useState(36),
    [tab, select] = useState(tabs[0]),
    [ai, setAI] = useState('')
  const data = useMemo(
    () =>
      summarize(
        state,
        charts.filter((c) => {
          const r = state.reviews[c.id]
          return (
            (!filters.payer || c.payer === filters.payer) &&
            (!filters.clinic || c.clinic === filters.clinic) &&
            (!filters.provider || c.provider === filters.provider) &&
            (!filters.reviewer || (r.completedBy || assignee(r) || '-') === filters.reviewer)
          )
        }),
        team ? undefined : actor,
      ),
    [state, charts, actor, team, filters],
  )
  const series = timeline(data, year, days)
  const count = Object.values(filters).filter(Boolean).length
  const selected = data.seen.filter((m) => !ai || m.match === (ai === 'match'))
  if (cdiOnly || (documentation && (team || canDocument(actor)))) return <CdiActivity team={team} mode={mode} />
  return (
    <>
      <PageHead title={team ? 'Team insights' : 'My stats'}>
        <Button icon={SlidersHorizontal} onClick={() => filter(true)}>
          Filters{count > 0 ? ' (' + count + ')' : ''}
        </Button>
        <Button
          icon={Download}
          variant="primary"
          disabled={!data.rows.length}
          onClick={() => report(data, state, year, team)}
        >
          Download report
        </Button>
      </PageHead>
      {mode}
      {count > 0 && (
        <div className="insight-tags">
          {Object.entries(filters).map(
            ([k, v]) =>
              v && (
                <button key={k} className="tag add" onClick={() => set({ ...filters, [k]: '' })}>
                  {k === 'reviewer' ? fullName(state, v) : v}
                  <X size={14} />
                </button>
              ),
          )}
          <Button variant="link" onClick={() => set(defaults)}>
            Clear filters
          </Button>
        </div>
      )}
      {data.rows.length ? (
        <div className="stack stats">
          <StatsCards data={data} series={series} show={show} auditing={auditing} />
          <div className="chart-grid">
            <Activity series={series} days={days} change={change} show={show} auditing={auditing} />
            <Donut data={data} show={show} />
          </div>
          <section className="panel insight-table">
            <div className="tabs-line">
              <Tabs options={tabs} value={tab} onChange={select} />
            </div>
            {team && tab === 'Review exceptions' ? (
              <Exceptions rows={data.rows} />
            ) : tab === 'RAF summary' ? (
              <RiskTable data={data} />
            ) : tab === 'AI agreement' ? (
              <>
                <div className="tools">
                  <div className="minor">
                    {data.equal.length} of {data.seen.length} actions matched a visible simulated suggestion.
                  </div>
                  <div className="inline">
                    <Select aria-label="Agreement result" value={ai} onChange={(e) => setAI(e.target.value)}>
                      <option value="">All decisions</option>
                      <option value="match">Agree</option>
                      <option value="differ">Disagree</option>
                    </Select>
                    <Button
                      className="sm"
                      disabled={!selected.length}
                      onClick={() => downloadDecisions(selected, state, year)}
                    >
                      Export decisions
                    </Button>
                  </div>
                </div>
                <DecisionTable rows={selected} />
              </>
            ) : team ? (
              <Groups
                data={data}
                by={tab === 'Team performance' ? 'reviewer' : tab === 'Payers' ? 'payer' : 'provider'}
                show={show}
              />
            ) : (
              <MemberTable rows={data.rows} />
            )}
          </section>
          <p className="helper-line">
            <Info size={17} />
            Metrics cover the selected calendar year. The activity range changes the charts only. Select a
            metric to inspect the underlying reviews.
          </p>
        </div>
      ) : (
        <div className="panel">
          <Empty title={count ? 'No matching charts' : 'No activity yet'}>
            <p>
              {count
                ? 'Try a different payer, provider or team filter.'
                : 'Stats will appear when you take an assignment or review a chart.'}
            </p>
            <Button onClick={() => (count ? set(defaults) : go(auditing ? 'audits' : 'queue'))}>
              {count ? 'Reset filters' : auditing ? 'Open audits' : 'Open work queue'}
            </Button>
          </Empty>
        </div>
      )}
      {filtering && (
        <FilterDialog
          team={team}
          filters={filters}
          apply={(v) => {
            set(v)
            filter(false)
          }}
          close={() => filter(false)}
        />
      )}
      {drill && <Detail drill={drill} close={() => show(undefined)} />}
    </>
  )
}
