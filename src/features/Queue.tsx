import { useMemo, useState, useEffect } from 'react'
import {
  Bookmark,
  CalendarX2,
  ChevronRight,
  Info,
  LockKeyhole,
  SkipForward,
  SlidersHorizontal,
  UserRoundPlus,
  X,
} from 'lucide-react'
import { useWorkspace, hosted } from '../session'
import {
  buckets,
  canCode,
  bucketLabels,
  bucketDescriptions,
  assignee,
  visit,
  type Chart,
  type Bucket,
  statuses,
  type Review,
  isFinal,
  management,
  fullName,
  dateText,
  snapshotDay,
} from '../domain/types'
import { serviceHold } from '../domain/tasks'
import { diagnosisTerms } from '../domain/terminology'
import { currentLock, canEdit } from '../domain/review'
import {
  Button,
  Empty,
  Field,
  Icon,
  Modal,
  PageHead,
  Pagination,
  SearchBox,
  Select,
  SortLabel,
  Spark,
  StatusTag,
  Tabs,
  Notice,
} from '../ui/primitives'

const baseFilters = {
  payer: '',
  owner: '',
  status: '',
  clinic: '',
  provider: '',
  schedule: '',
  bucket: '' as Bucket | '',
  saved: false,
  assignment: '',
  source: '',
}
type Filters = typeof baseFilters
const tabs = ['All charts', 'My charts', 'Pended', 'Completed'] as const
type View = {
  filters: Filters
  tab: (typeof tabs)[number]
  search: string
  sort: string
  dir: number
  page: number
}
const blank: View = { filters: baseFilters, tab: 'All charts', search: '', sort: '', dir: 1, page: 1 }
const distinct = (values: string[]) => [...new Set(values)].sort()
const counts = (c: Chart) => buckets.map((k) => c.findings.filter((f) => f.bucket === k).length)
const savedKey = (year: number, user: string) => 'aster.queue.' + user + year
function load(year: number, user: string): View {
  try {
    return JSON.parse(sessionStorage.getItem(savedKey(year, user)) || 'null') || blank
  } catch {
    return blank
  }
}
function BucketSummary({
  records,
  filter,
  set,
}: {
  records: Chart[]
  filter: string
  set: (value: Bucket) => void
}) {
  const notes = useMemo(() => {
    const anchor = Date.parse(records[0]?.year === 2025 ? '2025-12-27' : snapshotDay)
    return buckets.map((b) => {
      const blocks = Array<number>(12).fill(0)
      let n = 0
      for (const c of records) {
        const amount = c.findings.filter((f) => f.bucket === b).length
        n += amount
        const index = 11 - Math.floor((anchor - Date.parse(c.received)) / 259200000)
        if (index >= 0 && index < 12) blocks[index] += amount
      }
      return { n, blocks }
    })
  }, [records])
  return (
    <div className="metric-grid queue-metrics">
      {buckets.map((b, i) => {
        const { n, blocks } = notes[i]
        const detail =
          bucketDescriptions[b] +
          ' Select to filter. Sparkline shows findings by intake period, oldest to newest.'
        return (
          <button
            key={b}
            title={detail}
            aria-description={detail}
            aria-pressed={b === filter}
            onClick={() => set(b)}
            className={'panel metric ' + b}
          >
            <span className="metric-title">
              <Icon bucket={b} box size={22} />
              {bucketLabels[b]}
            </span>
            <span className="metric-body">
              <span>
                <strong> {n} </strong>
                <small>{n === 1 ? 'condition' : 'conditions'}</small>
              </span>
              <Spark data={blocks} description={'Condition counts by intake period: ' + blocks.join(', ')} />
            </span>
          </button>
        )
      })}
    </div>
  )
}
function Findings({ chart }: { chart: Chart }) {
  const { open } = useWorkspace(),
    totals = counts(chart)
  return (
    <div className="findings">
      {buckets.map((b, i) => {
        const f = chart.findings.find((x) => x.bucket === b)
        const summary = totals[i] + ' ' + bucketLabels[b].toLowerCase()
        return (
          <button
            key={b}
            className={!totals[i] ? 'zero' : ''}
            aria-label={chart.name + ', ' + summary}
            title={summary}
            disabled={!f}
            onClick={(e) => {
              e.stopPropagation()
              open(chart, f?.id)
            }}
          >
            <Icon bucket={b} size={18} />
            {totals[i]}
          </button>
        )
      })}
    </div>
  )
}
function FilterDialog({
  initial,
  onClose,
  apply,
}: {
  initial: Filters
  onClose: () => void
  apply: (f: Filters) => void
}) {
  const { state, charts: all, screen } = useWorkspace()
  const concurrent = screen.id === 'concurrent'
  const charts = all.filter((c) => !!c.concurrent === concurrent)
  const [f, set] = useState(initial)
  const fields: [keyof Filters, string, (string | [string, string])[]][] = [
    ['payer', 'Payer', distinct(charts.map((c) => c.payer))],
    [
      'owner',
      'Reviewer',
      [
        ['none', 'Unassigned'],
        ...state.users
          .filter((u) => !u.disabled && (canCode(u) || management(u)))
          .map((u) => [u.id, u.name] as [string, string]),
      ],
    ],
    ['schedule', 'Next visit', ['Scheduled', 'Not scheduled']],
    ['status', 'Status', [...statuses, 'CDI hold']],
    ['clinic', 'Clinic', distinct(charts.map((c) => c.clinic))],
    ['provider', 'Provider', distinct(charts.map((c) => c.provider))],
    ['bucket', 'Findings', buckets.map((b) => [b, bucketLabels[b]])],
    ['assignment', 'Availability', ['Available to me', 'Locked', 'Temporary coverage']],
    ['source', 'Origin', ['Imported', 'Sample library']],
  ]
  return (
    <Modal
      title="Filter charts"
      onClose={onClose}
      footer={
        <>
          <div>
            <Button variant="link" onClick={() => set(baseFilters)}>
              Reset filters
            </Button>
          </div>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => apply(f)}>
            Apply filters
          </Button>
        </>
      }
    >
      <div className="fields">
        {fields
          .filter(([k]) => !concurrent || !['schedule', 'bucket'].includes(k))
          .map(([key, label, options]) => (
            <Field key={key} label={label}>
              <Select value={String(f[key])} onChange={(e) => set({ ...f, [key]: e.target.value })}>
                <option value="">All</option>
                {options.map((o) =>
                  typeof o === 'string' ? (
                    <option key={o}>{o}</option>
                  ) : (
                    <option key={o[0]} value={o[0]}>
                      {o[1]}
                    </option>
                  ),
                )}
              </Select>
            </Field>
          ))}
        <label className="bookmark-check">
          <input type="checkbox" checked={f.saved} onChange={(e) => set({ ...f, saved: e.target.checked })} />
          Bookmarked only
        </label>
      </div>
    </Modal>
  )
}
function Assign({ items, onClose }: { items: string[]; onClose: () => void }) {
  const { state, send, scope } = useWorkspace()
  const [owner, setOwner] = useState(''),
    [cover, setCover] = useState(false)
  const eligible = state.users.filter(
    (u) => !u.disabled && (!scope || !u.demo) && (canCode(u) || management(u)),
  )
  return (
    <Modal
      title={'Assign ' + items.length + ' chart' + (items.length === 1 ? '' : 's')}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!owner}
            onClick={async () => {
              if (await send({ type: 'assign', charts: items, owner, coverage: cover }, 'Assignment saved'))
                onClose()
            }}
          >
            Assign charts
          </Button>
        </>
      }
    >
      <div className="flow">
        <Field label="Reviewer">
          <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Choose a reviewer</option>
            {eligible.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} · {u.role}
              </option>
            ))}
          </Select>
        </Field>
        <label>
          <input type="checkbox" checked={cover} onChange={(e) => setCover(e.target.checked)} />
          Temporary coverage
        </label>
        {cover && (
          <Notice>
            Coverage keeps the original owner. Select charts assigned to another reviewer with no existing
            coverage.
          </Notice>
        )}
      </div>
    </Modal>
  )
}
export function Queue() {
  const { charts: all, year, actor, state, open, send, next, notify, scope, go, cloud, screen } = useWorkspace()
  const concurrent = screen.id === 'concurrent' && year === 2026
  const charts = useMemo(() => all.filter((c) => !!c.concurrent === concurrent), [all, concurrent])
  const key = scope + actor.id + (concurrent ? '.concurrent' : '')
  const [v, change] = useState(() => load(year, key))
  const [modal, set] = useState<'' | 'filters' | 'info' | 'assign'>('')
  const [selected, select] = useState<string[]>([])
  const [selecting, pick] = useState(false)
  const [showAll, setAll] = useState(false)
  const [ticks, tick] = useState(0)
  useEffect(() => {
    const handle = setInterval(() => tick((t) => t + 1), 30000)
    return () => clearInterval(handle)
  }, [])
  useEffect(() => {
    sessionStorage.setItem(savedKey(year, key), JSON.stringify(v))
  }, [key, year, v])
  const { tab, filters: f, search, sort, dir } = v
  function update(changes: Partial<View>) {
    change({ ...v, page: 1, ...changes })
    select([])
    setAll(false)
  }
  const tabCharts = useMemo(
    () =>
      charts.filter((c) => {
        const r = state.reviews[c.id]
        return (
          tab === 'All charts' ||
          (tab === 'My charts' && assignee(r) === actor.id) ||
          (tab === 'Pended' && r.status === 'Pended') ||
          (tab === 'Completed' && isFinal(r))
        )
      }),
    [charts, state, tab, actor.id],
  )
  const filtered = useMemo(
    () =>
      tabCharts.filter((c) => {
        const r = state.reviews[c.id],
          lock = currentLock(r)
        const q = search.trim().toLowerCase()
        if (
          q &&
          ![
            c.name,
            c.memberId,
            c.dob,
            c.provider,
            c.payer,
            ...c.findings.map((f) => diagnosisTerms(f.code, f.label)),
          ]
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
          return false
        return (
          (!f.payer || c.payer === f.payer) &&
          (!f.owner || (assignee(r) || 'none') === f.owner) &&
          (!f.clinic || c.clinic === f.clinic) &&
          (!f.provider || c.provider === f.provider) &&
          (!f.status || (serviceHold(state, c) ? 'CDI hold' : r.status) === f.status) &&
          (!f.saved || r.bookmarks?.includes(actor.id)) &&
          (!f.schedule || !!visit(c, r) === (f.schedule === 'Scheduled')) &&
          (!f.source || state.imports.includes(c) === (f.source === 'Imported')) &&
          (!f.assignment ||
            (f.assignment === 'Available to me'
              ? canEdit(r, actor) && !lock && !serviceHold(state, c)
              : f.assignment === 'Locked'
                ? lock
                : !!r.cover))
        )
      }),
    [tabCharts, state, search, f, actor, ticks],
  )
  const rows = filtered.filter((c) => !f.bucket || c.findings.some((x) => x.bucket === f.bucket))
  function value(c: Chart) {
    const r = state.reviews[c.id]
    switch (sort) {
      case 'Patient':
        return c.name
      case 'Payer':
        return c.payer
      case 'Status':
        return serviceHold(state, c) ? 'CDI hold' : r.status
      case 'Visit date':
      case 'Last visit':
        return c.lastVisit
      case 'Provider':
        return c.provider
      case 'Visit time':
        return c.documents.find((d) => d.id === 'note')?.encounter?.time.padStart(8, '0') || ''
      case 'Next visit':
        return visit(c, r) || '9999'
      case 'Reviewer':
        return fullName(state, assignee(r))
      default:
        return ''
    }
  }
  if (sort) rows.sort((a, b) => dir * value(a).localeCompare(value(b)))
  const limit = 8,
    max = Math.max(1, Math.ceil(rows.length / limit)),
    page = Math.min(v.page, max)
  const active = rows.slice((page - 1) * limit, page * limit)
  const activeFilters = Object.entries(f).filter(([, val]) => val)
  const close = () => set('')
  const canAssign = (r: Review) => !isFinal(r) && r.status !== 'In audit' && !currentLock(r)
  const allIds = (showAll ? rows : active).filter((c) => canAssign(state.reviews[c.id])).map((c) => c.id)
  function openNext() {
    const c = next(undefined, rows)
    if (c) open(c)
    else notify('No editable charts in this view. Try a different filter or choose a chart to view it.')
  }
  return (
    <>
      <PageHead title="Work queue" demo>
        {hosted && !scope && (
          <Button icon={UserRoundPlus} className="assignment" onClick={() => go('settings', 'teams')}>
            {cloud.teams.length ? 'Team workspaces' : 'Set up team'}
          </Button>
        )}
        {management(actor) && (
          <Button
            className="assignment"
            icon={UserRoundPlus}
            onClick={() => {
              pick(!selecting)
              select([])
            }}
          >
            {selecting ? 'Cancel' : 'Assign'}
          </Button>
        )}
        {actor.role === 'CDI Specialist' ? (
          <Button variant="primary" onClick={() => go('cdi')}>
            Open CDI review
          </Button>
        ) : (
          <Button variant="primary" icon={SkipForward} onClick={openNext}>
            Next chart
          </Button>
        )}
      </PageHead>
      <div className="phase-bar">
        <div className="phase-tabs" role="group" aria-label="Coding workflow">
          <button aria-pressed={!concurrent} onClick={() => go('queue')}>
            Retrospective <span>{all.filter((c) => !c.concurrent).length}</span>
          </button>
          {year === 2026 && (
            <button aria-pressed={concurrent} onClick={() => go('queue', 'concurrent')}>
              Concurrent <span>{all.filter((c) => c.concurrent).length}</span>
            </button>
          )}
        </div>
        <p>
          {concurrent
            ? 'Open encounters · Review signed notes before billing.'
            : 'Completed encounters · Reconcile documentation with submitted claims.'}
        </p>
      </div>
      {!concurrent && (
        <BucketSummary
          records={filtered}
          filter={f.bucket}
          set={(b) => update({ filters: { ...f, bucket: f.bucket === b ? '' : b } })}
        />
      )}
      <section className="panel queue" aria-label="Patient work queue">
        <div className="q-toolbar">
          <Tabs
            options={[...tabs, 'My stats'] as const}
            value={tab}
            counts={{ 'All charts': charts.length }}
            onChange={(t) => (t === 'My stats' ? go('stats') : update({ tab: t }))}
          />
          <div className="q-tools">
            <SearchBox
              value={search}
              onChange={(search) => update({ search })}
              placeholder="Patient, ID or diagnosis"
            />
            <Button icon={SlidersHorizontal} onClick={() => set('filters')}>
              Filters{activeFilters.length > 0 && ' (' + activeFilters.length + ')'}
            </Button>
          </div>
        </div>
        {activeFilters.length > 0 && (
          <div className="chips">
            {activeFilters.map(([k, val]) => (
              <button
                key={k}
                onClick={() => update({ filters: { ...f, [k]: baseFilters[k as keyof Filters] } })}
              >
                {k === 'owner'
                  ? fullName(state, String(val))
                  : k === 'bucket'
                    ? bucketLabels[val as Bucket]
                    : k === 'saved'
                      ? 'Bookmarked'
                      : val}
                <X size={14} />
              </button>
            ))}
            <Button variant="link" onClick={() => update({ filters: baseFilters })}>
              Clear filters
            </Button>
          </div>
        )}
        {selecting && (
          <div className="selection">
            <label>
              <input
                type="checkbox"
                checked={!!allIds.length && allIds.every((id) => selected.includes(id))}
                onChange={(e) =>
                  select(
                    e.target.checked
                      ? [...new Set([...selected, ...allIds])]
                      : selected.filter((id) => !allIds.includes(id)),
                  )
                }
              />
              {selected.length} selected
            </label>
            <Button
              variant="link"
              onClick={() => {
                setAll(!showAll)
                select(!showAll ? rows.filter((c) => canAssign(state.reviews[c.id])).map((c) => c.id) : [])
              }}
            >
              {showAll ? 'Clear selection' : 'Select all available'}
            </Button>
            <Button variant="primary" className="sm" disabled={!selected.length} onClick={() => set('assign')}>
              Choose reviewer
            </Button>
          </div>
        )}
        <div
          className={'patient-table ' + (management(actor) ? 'managing' : '')}
          role="table"
          aria-label="Patient charts"
        >
          <div className="q-header q-grid" role="row">
            <span role="columnheader" aria-label="Bookmark" />
            {[
              'Patient',
              'Payer',
              management(actor) ? 'Reviewer' : concurrent ? 'Provider' : 'Last visit',
              concurrent ? 'Visit time' : 'Next visit',
              'Status',
            ].map((k) => (
              <div
                key={k}
                role="columnheader"
                aria-sort={sort === k ? (dir > 0 ? 'ascending' : 'descending') : 'none'}
              >
                <SortLabel
                  name={k}
                  sort={sort}
                  dir={dir}
                  click={(key) =>
                    update({
                      sort: sort === key && dir === -1 ? '' : key,
                      dir: sort === key && dir === 1 ? -1 : 1,
                    })
                  }
                />
              </div>
            ))}
            <div role="columnheader">
              <button className="findings-help" onClick={() => set('info')}>
                {concurrent ? 'Coding review' : 'Findings'} <Info size={15} />
              </button>
            </div>
            <span role="columnheader" aria-label="Open" />
          </div>
          {active.map((c) => {
            const r = state.reviews[c.id],
              d = visit(c, r),
              mark = r.bookmarks?.includes(actor.id),
              lock = currentLock(r)
            return (
              <div role="row" key={c.id} className="q-grid q-row" onClick={() => open(c)}>
                <div className="mark" role="cell" onClick={(e) => e.stopPropagation()}>
                  {selecting ? (
                    <input
                      aria-label={'Select ' + c.name}
                      type="checkbox"
                      checked={selected.includes(c.id)}
                      disabled={!canAssign(r)}
                      onChange={(e) =>
                        select(e.target.checked ? [...selected, c.id] : selected.filter((id) => id !== c.id))
                      }
                    />
                  ) : (
                    <button
                      className={mark ? 'marked' : ''}
                      aria-pressed={!!mark}
                      aria-label={'Bookmark ' + c.name}
                      onClick={() =>
                        send({ type: 'bookmark', chart: c.id }, mark ? 'Bookmark removed' : 'Chart bookmarked')
                      }
                    >
                      <Bookmark size={18} strokeWidth={1.75} fill={mark ? 'currentColor' : 'none'} />
                    </button>
                  )}
                </div>
                <div role="cell" className="patient">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      open(c)
                    }}
                  >
                    {c.name}
                  </button>
                  <small>
                    {c.memberId}
                    <span className="mobile-only"> · {c.payer}</span>
                  </small>
                </div>
                <div role="cell" className="payer q-desktop" title={c.payer}>
                  {c.payer}
                </div>
                <div role="cell" className="last q-desktop">
                  {management(actor) ? (
                    <span title={r.cover ? 'Covering ' + fullName(state, r.owner) : 'Assigned reviewer'}>
                      {fullName(state, assignee(r))}
                      {r.cover ? ' *' : ''}
                    </span>
                  ) : concurrent ? (
                    c.provider
                  ) : (
                    dateText(c.lastVisit)
                  )}
                </div>
                <div role="cell" className={'visit ' + (!concurrent && !d && year === 2026 ? 'missing' : '')}>
                  {concurrent ? (
                    <span>{c.documents.find((d) => d.id === 'note')?.encounter?.time}</span>
                  ) : year === 2025 ? (
                    '—'
                  ) : d ? (
                    <>
                      <span className="mobile-only">Next visit </span>
                      {dateText(d)}
                    </>
                  ) : (
                    <>
                      <CalendarX2 size={15} />
                      Not scheduled
                    </>
                  )}
                </div>
                <div
                  role="cell"
                  className="q-status"
                  title={
                    lock
                      ? 'Locked by ' + fullName(state, lock.by)
                      : 'Assigned to ' + fullName(state, assignee(r))
                  }
                >
                  {lock ? (
                    <span className="tag">
                      <LockKeyhole size={13} />
                      Locked
                    </span>
                  ) : (
                    <StatusTag status={serviceHold(state, c) ? 'CDI hold' : r.status} />
                  )}
                </div>
                <div role="cell" className="q-finds">
                  {concurrent ? (
                    <span className={'tag' + (!c.findings[0].supported ? ' caution' : '')}>
                      {!c.findings[0].supported
                        ? 'Clarify documentation'
                        : r.clarification
                          ? 'Signed addendum'
                          : 'Signed note'}
                    </span>
                  ) : (
                    <Findings chart={c} />
                  )}
                </div>
                <div role="cell" className="row-arrow">
                  <ChevronRight size={17} />
                </div>
              </div>
            )
          })}
        </div>
        {!rows.length ? (
          <Empty title="No matching charts">
            <p>Try a different patient, member ID, or filter.</p>
            <Button onClick={() => update(blank)}>Reset view</Button>
          </Empty>
        ) : (
          <Pagination
            page={page}
            count={rows.length}
            onPage={(p) => {
              change({ ...v, page: p })
              document.querySelector('.queue')?.scrollIntoView({ block: 'nearest' })
            }}
          />
        )}
      </section>
      {modal === 'info' && (
        <Modal title="Chart findings" onClose={close}>
          <div className="flow">
            <p>
              Each icon counts conditions identified before review. Select a count to open that category in the
              chart.
            </p>
            {buckets.map((b) => (
              <div className="inline legend-row" key={b}>
                <Icon bucket={b} box />
                <div>
                  <h3>{bucketLabels[b]}</h3>
                  <p className="muted">{bucketDescriptions[b]}</p>
                </div>
              </div>
            ))}
            <Notice>
              Totals reflect the current tab and search. Each line shows counts received in three-day intervals
              over the last 36 days of the demo period, oldest to newest.
            </Notice>
          </div>
        </Modal>
      )}
      {modal === 'filters' && (
        <FilterDialog
          initial={f}
          onClose={close}
          apply={(filters) => {
            update({ filters })
            close()
          }}
        />
      )}
      {modal === 'assign' && (
        <Assign
          items={selected}
          onClose={() => {
            select([])
            pick(false)
            close()
          }}
        />
      )}
    </>
  )
}
