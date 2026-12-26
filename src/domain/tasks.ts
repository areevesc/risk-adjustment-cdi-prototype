import { type Task, type Timing, type Chart, type State, type Review, visit } from './types'
export const activeTask = (t: Task) => t.status !== 'Closed' && t.status !== 'Cancelled'
export const clinicalTask = (t: Task) => ['Provider query', 'Prospective review', 'CDI review'].includes(t.type)
export const taskTiming = (t: Task): Timing => t.timing || 'Pre-visit'
export const taskLabel = (t: Task) =>
  t.type === 'Provider query' && taskTiming(t) === 'Pre-visit' ? 'Visit reminder' : t.type
export const taskDate = (t: Task, c: Chart, r: Review) =>
  taskTiming(t) === 'Pre-visit' ? t.date || visit(c, r) : t.date || c.lastVisit
export const serviceHold = (s: State, c: Chart) =>
  s.tasks.find((t) => t.chart === c.id && clinicalTask(t) && taskTiming(t) !== 'Pre-visit' && activeTask(t))
