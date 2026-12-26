import { useId, useState } from 'react'
import { ClipboardCheck, Clock3, ShieldCheck, Sparkles } from 'lucide-react'
import { bucketLabels, buckets, dateText, formatRate, type Bucket } from '../domain/types'
import type { DecisionRow, Metrics, Series, MemberRow } from '../domain/metrics'
import { Spark, Select } from '../ui/primitives'

export type Drill = { title: string; description: string; rows: MemberRow[]; decisions?: DecisionRow[] }
type Show = (d: Drill) => void
export function StatsCards({
  data,
  series,
  show,
  auditing,
}: {
  data: Metrics
  series: Series
  show: Show
  auditing: boolean
}) {
  const tiles = [
    {
      label: auditing ? 'Charts audited' : 'Charts completed',
      icon: ClipboardCheck,
      color: 'add',
      value: data.finished.length,
      trend: 'done' as const,
      rows: data.finished,
      description: auditing
        ? 'Unique charts you have audited.'
        : 'Signed reviews, including those awaiting a quality check. Returned reviews are excluded.',
    },
    {
      label: auditing ? 'Awaiting audit' : 'In review',
      icon: Clock3,
      color: 'waiting',
      value: data.active.length,
      trend: 'active' as const,
      rows: data.active,
      description: auditing
        ? 'Charts assigned to you for audit.'
        : 'Charts in progress, pended or returned for correction. The trend counts them by original intake date.',
    },
    {
      label: 'Audit pass rate',
      icon: ShieldCheck,
      color: 'validated',
      value: data.passRate,
      trend: 'pass' as const,
      rows: data.rows.filter((m) => m.audits.some((a) => a.result === 'Passed' || a.result === 'Returned')),
      description:
        data.passed.length +
        ' of ' +
        data.graded.length +
        ' graded reviews passed. The denominator includes passes and returns, excluding resolved questions. Each chart is listed once.',
    },
    {
      label: 'AI agreement',
      icon: Sparkles,
      color: 'cdi',
      value: data.agreement,
      trend: 'agreement' as const,
      rows: data.rows,
      decisions: data.seen,
      description:
        data.equal.length +
        ' of ' +
        data.seen.length +
        ' visible simulated suggestions matched the reviewer’s last recorded action. Automatic decisions and hidden suggestions are excluded. Agreement is not a measure of accuracy.',
    },
  ]
  return (
    <div className="metric-grid stats-cards">
      {tiles.map((m) => (
        <button
          key={m.label}
          className={'panel metric ' + m.color}
          onClick={() =>
            show({ title: m.label, rows: m.rows, description: m.description, decisions: m.decisions })
          }
        >
          <div className="metric-title">
            <span className="box icon">
              <m.icon size={21} />
            </span>
            {m.label}
          </div>
          <div className="metric-body">
            <strong>{m.value}</strong>
            <Spark description={'Running trend for ' + m.label} data={series.map((p) => p[m.trend])} />
          </div>
        </button>
      ))}
    </div>
  )
}

function curve(points: number[][]) {
  let d = 'M' + points[0].join(',')
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      [x0, y0] = points[i - 1],
      mid = (x + x0) / 2
    d += ' C' + [mid, y0, mid, y, x, y].join(',')
  }
  return d
}
function period({ start, end }: Series[number]) {
  return start === end ? dateText(start) : dateText(start, false) + ' – ' + dateText(end)
}
export function Activity({
  series,
  days,
  change,
  show,
  auditing,
}: {
  series: Series
  days: number
  change: (n: number) => void
  show: Show
  auditing: boolean
}) {
  const [hover, set] = useState(-1)
  const grad = 'area' + useId().replaceAll(':', '')
  const counts = series.map((p) => p.members.length)
  const max = Math.max(...counts, 4),
    step = Math.ceil(max / 5),
    ticks = Math.ceil(max / step),
    ceiling = step * ticks
  const x = (i: number) => (i / (series.length - 1)) * 100
  const y = (v: number) => 100 - (v / ceiling) * 100
  const path = curve(counts.map((v, i) => [x(i) * 6, y(v) * 2]))
  const selected = series[hover]
  const stride = series.length <= 7 ? 1 : 2
  return (
    <section className="panel trend-card">
      <div className="spread">
        <h2>Review activity</h2>
        <Select
          aria-label="Chart range"
          value={days}
          onChange={(e) => {
            set(-1)
            change(Number(e.target.value))
          }}
        >
          {[7, 14, 36, 84].map((n) => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
        </Select>
      </div>
      <p className="minor">
        Charts {auditing ? 'audited' : 'completed'}{' '}
        {days > 14 ? 'per ' + (days === 36 ? '3-day period' : 'week') : 'per day'}
      </p>
      <div className="graph" aria-label="Completed chart counts" onMouseLeave={() => set(-1)}>
        {Array.from({ length: ticks + 1 }, (_, i) => (
          <div key={i} className="tick" style={{ top: y(i * step) + '%' }}>
            <span>{i * step}</span>
          </div>
        ))}
        <svg
          role="img"
          aria-label={'Charts by period. ' + series.map((b, i) => period(b) + ' — ' + counts[i]).join(', ')}
          viewBox="0 0 600 200"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={grad} x2="0" y2="1">
              <stop offset="0" stopColor="#306ff6" stopOpacity=".38" />
              <stop offset="1" stopColor="#347aff" stopOpacity=".045" />
            </linearGradient>
          </defs>
          <path d={path + 'L600,200 L0,200 Z'} fill={'url(#' + grad + ')'} />
          <path
            d={path}
            stroke="#1558eb"
            fill="none"
            strokeWidth="2.7"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {series.map((s, i) => (
          <div key={s.end}>
            {((i % stride === 0 && i < series.length - 2) || i === series.length - 1) && (
              <span style={{ left: x(i) + '%' }} className="x-label">
                {dateText(s.end, false)}
              </span>
            )}
            <button
              aria-label={period(s) + ' · ' + counts[i] + ' completed charts'}
              className={'graph-hit ' + (hover === i ? 'hover' : '')}
              style={{ left: x(i) + '%', width: 100 / (series.length - 1) + '%' }}
              onFocus={() => set(i)}
              onBlur={() => set(-1)}
              onMouseMove={() => set(i)}
              onClick={() =>
                show({
                  title: period(s),
                  description: 'Completed reviews in the selected time interval.',
                  rows: s.members,
                })
              }
            >
              <i style={{ top: y(counts[i]) + '%' }} />
            </button>
          </div>
        ))}
        {selected && (
          <div
            className="graph-tip"
            style={{
              left: Math.max(22, Math.min(78, x(hover))) + '%',
              top: y(counts[hover]) > 45 ? '2%' : '60%',
            }}
          >
            <strong>
              {counts[hover]} {counts[hover] === 1 ? 'chart' : 'charts'}
            </strong>{' '}
            · {period(selected)}
          </div>
        )}
      </div>
    </section>
  )
}

const colors = { validated: '#0ca86d', delete: '#f25335', add: '#2379f8', cdi: '#9151ec' }
export function Donut({ data, show }: { data: Metrics; show: Show }) {
  const total = data.decisions.length
  let start = 0
  const segments = buckets.map((k) => {
    const rows = data.decisions.filter((m) => m.f.bucket === k)
    const pct = total ? (rows.length / total) * 100 : 0
    const segment = { k, rows, pct, start }
    start += pct
    return segment
  })
  const [hover, set] = useState<Bucket>()
  function open(k?: Bucket) {
    show({
      title: k ? bucketLabels[k] : 'All condition decisions',
      description:
        'Manual decisions grouped by the original finding category, including active drafts. Select a patient to see the source evidence.',
      rows: data.rows,
      decisions: k ? segments.find((s) => s.k === k)?.rows : data.decisions,
    })
  }
  return (
    <section className="panel donut-card">
      <h2>Condition decisions</h2>
      <div className="ring-detail">
        <button className="ring" title="View all condition decisions" onClick={() => open()}>
          <svg viewBox="0 0 120 120" aria-hidden>
            {!total && <circle cx="60" cy="60" r="47" fill="none" stroke="#e5ebf2" strokeWidth={22} />}
            {segments
              .filter((s) => s.pct)
              .map((s) => (
                <circle
                  cx="60"
                  cy="60"
                  r="47"
                  key={s.k}
                  pathLength="100"
                  fill="none"
                  stroke={colors[s.k]}
                  strokeWidth={hover === s.k ? 25 : 22}
                  strokeDasharray={Math.max(0.05, s.pct - (s.pct === 100 ? 0 : 0.42)) + ' 100'}
                  strokeDashoffset={-s.start}
                  transform="rotate(-90 60 60)"
                  opacity={hover && hover !== s.k ? 0.5 : 1}
                />
              ))}
          </svg>
          <span>
            <b>{total.toLocaleString('en-US')} </b>Total
          </span>
        </button>
        <div className="ring-key">
          {segments.map(({ k, rows }) => (
            <button
              key={k}
              onMouseEnter={() => set(k)}
              onMouseLeave={() => set(undefined)}
              onClick={() => open(k)}
            >
              <i style={{ background: colors[k] }} />
              <span>{bucketLabels[k]}</span>
              <strong>{rows.length}</strong>
              <span>{formatRate(rows.length, total)}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
