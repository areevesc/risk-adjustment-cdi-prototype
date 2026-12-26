import { useState, type ReactNode } from 'react'
import { ClipboardCheck, Inbox, CalendarDays, MessageSquare, Download } from 'lucide-react'
import { useWorkspace } from '../session'
import { documentationActivity, activityGroups, type CdiActivityRow } from '../domain/cdiActivity'
import { dateText, fullName, timings } from '../domain/types'
import { phaseAvailable } from '../domain/documentation'
import { downloadCSV } from '../domain/downloads'
import { PageHead, Button, Select, SearchBox, StatusTag, Empty } from '../ui/primitives'
import { Member, Sheet, matches, distinct } from '../ui/Sheet'

export function CdiActivity({ team, mode }: { team: boolean; mode: ReactNode }) {
  const { actor, charts, state, go, year } = useWorkspace()
  const [filter, set] = useState<keyof typeof activityGroups>()
  const [time, setTime] = useState(''),
    [who, choose] = useState(''),
    [q, search] = useState('')
  const all = documentationActivity(state, charts)
  const subset = all.filter(
    (x) =>
      (team ? !who || x.reviewer === who : x.reviewer === actor.id) &&
      (!time || x.timing === time) &&
      matches(x.chart, q, x.activity + ' ' + x.task?.summary),
  )
  const items = filter ? subset.filter(activityGroups[filter]) : subset
  const launch = (x: CdiActivityRow) => {
    if (phaseAvailable(x.chart, state.reviews[x.chart.id], x.timing))
      go('review', x.chart.id, 'cdi', x.task?.finding, x.timing)
    else go('follow-up', 'outreach')
  }
  const download = () =>
    downloadCSV('documentation-' + year, [
      [
        'Synthetic member',
        'CDI reviewer',
        'Timing',
        'Visit date',
        'Provider',
        'Activity',
        'Status',
        'Recorded',
        'Internal topic',
        'Queued',
        'Provider reply',
        'Closed',
      ],
      ...items.map((x) => [
        x.chart.memberId,
        fullName(state, x.reviewer),
        x.timing,
        x.date,
        x.chart.provider,
        x.activity,
        x.status,
        x.when,
        x.task?.summary,
        x.task?.sentAt,
        x.task?.answeredAt,
        x.task?.closed,
      ]),
    ])
  const icons = [ClipboardCheck, Inbox, CalendarDays, MessageSquare]
  const colors = ['validated', 'waiting', 'cdi', 'add']
  const keys = Object.keys(activityGroups) as Array<keyof typeof activityGroups>
  return (
    <>
      <PageHead title={team ? 'Team insights' : 'My stats'}>
        <Button variant="primary" disabled={!items.length} onClick={download} icon={Download}>
          Download report
        </Button>
      </PageHead>
      {mode}
      <div className="stack stats">
        <div className="metric-grid stats-cards">
          {keys.map((k, i) => {
            const Icon = icons[i]
            return (
              <button
                key={k}
                className={'panel metric ' + colors[i]}
                aria-pressed={filter === k}
                onClick={() => set(filter === k ? undefined : k)}
              >
                <div className="metric-title">
                  <span className={'icon box ' + colors[i]}>
                    <Icon size={19} />
                  </span>
                  {k}
                </div>
                <div className="metric-body">
                  <span>
                    <strong>{subset.filter(activityGroups[k]).length}</strong>
                    <small>
                      {
                        [
                          'Visits signed off by CDI',
                          'Awaiting CDI review',
                          'Queued for upcoming visits',
                          'Concurrent or retrospective',
                        ][i]
                      }
                    </small>
                  </span>
                </div>
              </button>
            )
          })}
        </div>
        <section className="panel cdi-work">
          <div className="tools">
            <div className="cdi-copy">
              <h2>{filter || 'CDI activity'}</h2>
              <p>
                {filter
                  ? 'Select the active metric again to show all activity.'
                  : 'Review sign-off, topic decisions and questions are shown separately.'}
              </p>
            </div>
            <div className="inline">
              <SearchBox value={q} onChange={search} placeholder="Search patient or topic" />
              <Select aria-label="Review timing" value={time} onChange={(e) => setTime(e.target.value)}>
                <option value="">All periods</option>
                {timings.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
              {team && (
                <Select aria-label="CDI reviewer" value={who} onChange={(e) => choose(e.target.value)}>
                  <option value="">All reviewers</option>
                  {distinct(all.map((x) => x.reviewer))
                    .filter(Boolean)
                    .map((id) => (
                      <option key={id} value={id}>
                        {fullName(state, id)}
                      </option>
                    ))}
                </Select>
              )}
            </div>
          </div>
          <Sheet
            rows={items}
            label="CDI activity"
            id={(x) => x.id}
            onRow={launch}
            unit="entries"
            empty={
              <Empty title="No matching CDI activity">
                <p>Adjust the filters or start a documentation review.</p>
                <Button variant="link" onClick={() => go('cdi')}>
                  Open CDI review
                </Button>
              </Empty>
            }
            columns={[
              {
                name: 'Patient',
                sort: (x) => x.chart.name,
                render: (x) => <Member chart={x.chart} click={() => launch(x)} />,
              },
              {
                name: 'Timing',
                sort: (x) => x.timing,
                render: (x) => (
                  <>
                    {x.timing}
                    <small>{dateText(x.date)}</small>
                  </>
                ),
              },
              {
                name: 'Activity',
                sort: (x) => x.activity,
                render: (x) => (
                  <div className="cdi-topic">
                    {x.activity}
                    <small>{x.task?.summary || x.chart.provider}</small>
                  </div>
                ),
              },
              {
                name: 'CDI reviewer',
                render: (x) => fullName(state, x.reviewer),
                sort: (x) => fullName(state, x.reviewer),
              },
              { name: 'Status', sort: (x) => x.status, render: (x) => <StatusTag status={x.status} /> },
              { name: 'Recorded', render: (x) => dateText(x.when), sort: (x) => x.when },
            ]}
          />
        </section>
        <p className="minor">
          Each completed review counts once per patient and review period. Questions count when queued and
          remain in the totals after a response. Cancelled tasks are excluded.
        </p>
      </div>
    </>
  )
}
