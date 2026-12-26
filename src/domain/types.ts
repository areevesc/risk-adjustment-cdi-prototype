export const buckets = ['validated', 'delete', 'add', 'cdi'] as const
export type Bucket = (typeof buckets)[number]
export const bucketLabels: Record<Bucket, string> = {
  validated: 'Validated',
  delete: 'Potential delete',
  add: 'Potential addition',
  cdi: 'CDI recapture',
}
export const bucketDescriptions: Record<Bucket, string> = {
  validated: 'On an eligible claim with supporting documentation. Keep unchanged or review the evidence.',
  delete: 'On a claim with incomplete or conflicting support. Check the full year before deletion.',
  add: 'Not captured on the claim. Review current-year evidence and source eligibility.',
  cdi: 'Recapture and suspect conditions for provider review. Prior history alone cannot establish a diagnosis.',
}
export const defaultYear = 2026
export const snapshotDay = '2026-12-26'
export const roles = ['CDI Coder', 'Auditor', 'Manager', 'Administrator'] as const
export type Role = (typeof roles)[number]
export type Staff = { id: string; name: string; role: Role; disabled?: boolean; demo?: boolean }
export const profiles: Staff[] = [
  { id: 'sarah', name: 'Sarah Chen', role: 'CDI Coder' },
  { id: 'marcus', name: 'Marcus Lee', role: 'CDI Coder' },
  { id: 'sofia', name: 'Sofia Patel', role: 'CDI Coder' },
  { id: 'jordan', name: 'Jordan Walker', role: 'CDI Coder' },
  { id: 'elena', name: 'Elena Rivera', role: 'Auditor' },
  { id: 'daniel', name: 'Daniel Kim', role: 'Manager' },
  { id: 'ava', name: 'Ava Morgan', role: 'Administrator' },
].map((s) => ({ ...s, role: s.role as Role, demo: true }))
export const categories = [
  'Notes',
  'Labs',
  'Claims',
  'Medications',
  'Vitals',
  'Imaging',
  'Pathology',
  'History',
  'HIE',
  'Registry',
  'MOR',
  'Payer',
] as const
export type Kind = (typeof categories)[number]
export type Eligibility = {
  cpt: string
  eligibleCpt: boolean
  eligibleProvider: boolean
  signed: boolean
  faceToFace: boolean
}
export type Line = { id: string; text: string; excerpt?: string; mentions?: { code: string; phrase: string }[] }
export type Section = {
  title: string
  lines: Line[]
  // Optional table heading for field-delimited clinical rows. Raw text is always searchable.
  columns?: string[]
}
export type Encounter = {
  specialty: string
  location: string
  service: string
  time: string
  vitals?: [string, string, string, string]
}
export type Source = {
  id: string
  kind: Kind
  date: string
  title: string
  author: string
  eligibility?: Eligibility
  encounter?: Encounter
  sections: Section[]
}
export type Claim = { id: string; date: string; eligible: boolean }
export const opinions = [
  'Validate',
  'Delete',
  'Send to prospective',
  'Add to claim',
  'Disagree',
  'Yes',
  'No',
  'Change',
] as const
export type Opinion = (typeof opinions)[number]
export type Finding = {
  id: string
  bucket: Bucket
  code: string
  label: string
  program?: 'Social needs' | 'Quality exclusion'
  subtype?: 'Recapture' | 'Suspect'
  acute?: boolean
  claim?: Claim
  evidence: string[]
  supported: boolean
  suggestion: Opinion
  rationale: string
}
export type Chart = {
  id: string
  name: string
  dob: string
  sex: 'F' | 'M'
  memberId: string
  payer: string
  provider: string
  clinic: string
  year: 2026 | 2025
  nextVisit?: string
  lastVisit: string
  received: string
  documents: Source[]
  findings: Finding[]
}
export const reasons = ['Not enough MEAT', 'Condition resolved', 'Conflicting evidence', 'Other'] as const
export const flagTypes = [
  'Not a risk-eligible CPT source',
  'Not a risk-eligible provider type',
  'Not a face-to-face service',
  'Invalid or missing signature',
  'Provider education',
  'Other documentation issue',
] as const
export type Decision = {
  action: Opinion
  by: string
  at: string
  reason?: string
  comment?: string
  code?: string
  aiShown: boolean
}
export type Outcome = Decision & { automatic?: string }
export type Lock = { by: string; token: string; expires: number }
export const statuses = [
  'Ready',
  'In progress',
  'Pended',
  'In audit',
  'Returned',
  'Completed',
  'Audited',
] as const
export type Status = (typeof statuses)[number]
export type Review = {
  status: Status
  owner: string
  cover?: string
  lock?: Lock
  decisions: Record<string, Decision>
  retained?: string[]
  reopened?: string[]
  note?: string
  started?: string
  completed?: string
  completedBy?: string
  nextVisit?: string
  reviewedAt?: string
  spent?: number
  bookmarks?: string[]
  notes?: { by: string; at: string; body: string; line?: string }[]
}
export type Audit = {
  id: string
  chart: string
  source: 'Escalation' | 'Random sample' | 'Manual' | 'Documentation' | 'Disagreement'
  assigned?: string
  opened: string
  reason: string
  createdBy: string
  result?: 'Passed' | 'Returned' | 'Resolved'
  feedback?: string
  by?: string
  closed?: string
  findings?: string[]
  prior?: Record<string, Decision>
  retained?: string[]
  doc?: string
  finding?: string
}
export const taskTypes = [
  'Provider query',
  'Prospective review',
  'Scheduling outreach',
  'Provider education',
  'Documentation issue',
] as const
export type Task = {
  id: string
  chart: string
  finding?: string
  type: (typeof taskTypes)[number]
  summary: string
  doc?: string
  status: 'Open' | 'Draft' | 'Queued' | 'Answered' | 'Closed' | 'Cancelled'
  owner: string
  created: string
  body?: string
  response?: string
  sentAt?: string
  closed?: string
  date?: string
  code?: string
}
export type Activity = { at: string; by: string; chart?: string; title: string; detail: string }
export type Batch = {
  id: string
  kind: 'Additions' | 'Deletions'
  payer: string
  at: string
  by: string
  keys: string[]
}
export type State = {
  revision: number
  version: 1
  reviews: Record<string, Review>
  imports: Chart[]
  users: Staff[]
  tasks: Task[]
  audits: Audit[]
  events: Activity[]
  batches: Batch[]
  settings: { sampleRate: number; ai: boolean; threshold: number }
}
export type Context = { actor: Staff; token: string; now: number; random: () => number }
export type Issue = { id: string; label: string }
export const management = (actor: Staff) => actor.role === 'Administrator' || actor.role === 'Manager'
export const canAudit = (actor: Staff) => actor.role === 'Auditor' || management(actor)
export const isFinal = (r: Review) => r.status === 'Completed' || r.status === 'Audited'
export const assignee = (r: Review) => r.cover || r.owner
export const visit = (c: Chart, r?: Review) => r?.nextVisit ?? c.nextVisit
export const fullName = (state: State, id?: string) =>
  state.users.find((u) => u.id === id)?.name || 'Unassigned'
export function dateText(x?: string, year = true) {
  if (!x) return 'Not scheduled'
  const d = new Date(x.slice(0, 10) + 'T12:00:00Z')
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(year ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(d)
}
export function timeText(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
export function dayOffset(date: string, delta: number) {
  return new Date(Date.parse(date.slice(0, 10) + 'T12:00:00Z') + delta * 86400000).toISOString().slice(0, 10)
}
export const formatRate = (n: number, total: number) => (total ? ((n / total) * 100).toFixed(1) + '%' : '—')
export const shortId = () => crypto.randomUUID()
export function safeKey(value: string) {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value) && !(value in Object.prototype)
}
