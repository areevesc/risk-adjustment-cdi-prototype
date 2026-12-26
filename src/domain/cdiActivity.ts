import { timings, type Chart, type State, type Task, type Timing } from './types'
import { activeTask, clinicalTask, taskTiming, taskDate } from './tasks'

export type CdiActivityRow = {
  id: string
  chart: Chart
  when: string
  timing: Timing
  date?: string
  reviewer: string
  activity: string
  status: string
  task?: Task
}

// A visit sign-off, a topic disposition and a provider response measure different
// work. Count each milestone once under its own actor, never under the chart owner.
export function documentationActivity(s: State, charts: Chart[]) {
  const rows: CdiActivityRow[] = []
  for (const chart of charts) {
    const r = s.reviews[chart.id]
    for (const timing of timings) {
      const done = r.documented?.[timing]
      if (done)
        rows.push({
          id: chart.id + '-' + timing,
          chart,
          when: done.at,
          timing,
          date: done.date,
          reviewer: done.by,
          activity: 'CDI review',
          status: 'Completed',
        })
    }
    for (const t of s.tasks.filter(
      (t) => t.chart === chart.id && clinicalTask(t) && t.status !== 'Cancelled',
    )) {
      const timing = taskTiming(t)
      const ref = { chart, timing, date: taskDate(t, chart, r), task: t }
      if (t.type === 'CDI review' && activeTask(t))
        rows.push({
          ...ref,
          id: t.id + '-ref',
          when: t.created,
          reviewer: t.owner,
          activity: 'Coder referral',
          status: 'Open',
        })
      if (t.screened)
        rows.push({
          ...ref,
          id: t.id + '-screen',
          when: t.screened.at,
          reviewer: t.screened.by,
          activity:
            t.screened.result === 'Dismiss'
              ? 'No question needed'
              : t.screened.result === 'Change'
                ? 'Topic changed'
                : 'Question prepared',
          status: 'Reviewed',
        })
      if (t.type === 'Provider query' || t.type === 'Prospective review')
        rows.push({
          ...ref,
          id: t.id + '-query',
          when: t.answeredAt || t.sentAt || t.created,
          reviewer: t.queuedBy || t.owner,
          activity: timing === 'Pre-visit' ? 'Visit reminder' : 'Provider query',
          status: t.status,
        })
    }
  }
  return rows.sort((a, b) => b.when.localeCompare(a.when))
}
export const activityGroups = {
  'Reviews completed': (x: CdiActivityRow) => x.activity === 'CDI review',
  'Open referrals': (x: CdiActivityRow) => x.activity === 'Coder referral',
  'Visit reminders': (x: CdiActivityRow) => x.activity === 'Visit reminder' && !!x.task?.sentAt,
  'Provider queries': (x: CdiActivityRow) => x.activity === 'Provider query' && !!x.task?.sentAt,
}
