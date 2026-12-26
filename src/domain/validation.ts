import { z } from './schema'
import {
  buckets,
  categories,
  defaultYear,
  flagTypes,
  opinions,
  reasons,
  roles,
  timings,
  safeKey,
  snapshotDay,
  type Chart,
} from './types'
import { ageAt, hccs } from './risk'
import { selectableCode } from './terminology'
import { actions, claimSupport } from './review'
const id = z.string().min(1).max(100).refine(safeKey, 'Invalid identifier')
const label = z.string().trim().min(1).max(180)
const body = z.string().trim().min(1).max(4000)
const date = z.iso.date()
const source = z.object({
  id,
  kind: z.enum(categories),
  date,
  title: label,
  author: label,
  encounter: z
    .object({
      specialty: label,
      location: label,
      service: label,
      time: label,
      vitals: z.tuple([label, label, label, label]).optional(),
    })
    .optional(),
  eligibility: z
    .object({
      cpt: label,
      eligibleCpt: z.boolean(),
      eligibleProvider: z.boolean(),
      signed: z.boolean(),
      faceToFace: z.boolean(),
    })
    .optional(),
  sections: z
    .array(
      z.object({
        title: label,
        columns: z.array(label).min(2).max(6).optional(),
        lines: z
          .array(
            z
              .object({
                id,
                text: body,
                excerpt: body.optional(),
                mentions: z
                  .array(z.object({ code: label, phrase: label }))
                  .max(10)
                  .optional(),
              })
              .refine(
                (l) => !l.excerpt || l.text.includes(l.excerpt),
                'The excerpt must be part of the original text.',
              ),
          )
          .min(1)
          .max(120),
      }),
    )
    .min(1)
    .max(40),
})
const code = z.string().regex(/^[A-Z][0-9][A-Z0-9](?:\.[0-9A-Z]{1,4})?$/, 'Use a dotted ICD-10-CM code.')
const finding = z.object({
  id,
  bucket: z.enum(buckets),
  code,
  label,
  program: z.enum(['Social needs', 'Quality exclusion']).optional(),
  subtype: z.enum(['Recapture', 'Suspect']).optional(),
  acute: z.boolean().optional(),
  claim: z.object({ id, date, eligible: z.boolean() }).optional(),
  evidence: z
    .array(id)
    .min(1)
    .max(50)
    .refine((ids) => new Set(ids).size === ids.length, 'Duplicate evidence reference.'),
  supported: z.boolean(),
  suggestion: z.enum(opinions),
  rationale: body,
})
const chart = z
  .object({
    id,
    name: label,
    dob: date,
    sex: z.enum(['F', 'M']),
    memberId: label,
    payer: label,
    provider: label,
    clinic: label,
    year: z.union([z.literal(2026), z.literal(2025)]),
    nextVisit: date.optional(),
    lastVisit: date,
    received: date,
    documents: z.array(source).min(1).max(80),
    findings: z.array(finding).min(1).max(100),
  })
  .superRefine((c, ctx) => {
    function fail(message: string) {
      ctx.addIssue({ code: 'custom', message })
    }
    if (ageAt(c.dob) < 65 || ageAt(c.dob) > 115)
      fail('Only synthetic members aged 65–115 on Feb 1, 2026 are supported.')
    if (!c.lastVisit.startsWith(String(c.year)) || c.lastVisit > c.received || c.received > snapshotDay)
      fail('Check visit, review year and receipt dates.')
    if (c.nextVisit && (c.nextVisit <= snapshotDay || c.nextVisit > '2027-12-31'))
      fail('The next appointment must follow the demo census date.')
    for (const document of c.documents)
      for (const section of document.sections) {
        if (
          section.columns &&
          section.lines.some((l) => l.text.split(' | ').length !== section.columns!.length)
        )
          fail('A structured result row must match the section headings.')
        for (const line of section.lines)
          for (const m of line.mentions || []) {
            if (
              !line.text.includes(m.phrase) ||
              !c.findings.some((f) => f.code === m.code && f.evidence.includes(line.id))
            )
              fail('Highlighted terms must match the source and linked finding.')
          }
      }
    const lines = c.documents.flatMap((d) => d.sections.flatMap((s) => s.lines.map((l) => l.id)))
    for (const keys of [lines, c.documents.map((d) => d.id), c.findings.map((f) => f.id)])
      if (new Set(keys).size !== keys.length) fail('Duplicate document, evidence or finding ID.')
    if (c.documents.some((d) => d.date > c.received)) fail('A document is dated after receipt.')
    for (const f of c.findings) {
      if (f.bucket !== 'cdi' && !selectableCode(f.code, f.claim?.date || c.lastVisit))
        fail('Code ' + f.code + ' is no longer reportable on the source date. Check the ICD-10-CM release.')
      if (!actions(f).includes(f.suggestion))
        fail('The recommendation for ' + f.code + ' is outside its review category.')
      if (f.program && (hccs(f.code, c.sex).length || f.claim))
        fail('Non-payment entries must be unclaimed and outside the V28 payment map.')
      if (!hccs(f.code, c.sex).length && !f.program)
        fail(f.code + ' is outside the supported V28 mapping. Specify a non-payment program if appropriate.')
      if (f.evidence.some((e) => !lines.includes(e))) fail('Missing evidence for ' + f.code)
      if (f.bucket === 'cdi' && (c.year !== defaultYear || f.acute))
        fail('Prospective findings require a current, non-acute review.')
      if (
        f.bucket === 'cdi' &&
        f.evidence.some((line) =>
          c.documents.some(
            (d) =>
              Number(d.date.slice(0, 4)) < c.year - 3 &&
              d.sections.some((s) => s.lines.some((l) => l.id === line)),
          ),
        )
      )
        fail('Historical evidence exceeds the three-year lookback.')
      if (f.bucket === 'add' && f.acute) fail('Acute conditions require claim review.')
      if (!!f.claim !== ['validated', 'delete'].includes(f.bucket))
        fail('Claim and category mismatch for ' + f.code)
      if (
        f.claim &&
        (!f.claim.eligible || !f.claim.date.startsWith(String(c.year)) || f.claim.date > c.received)
      )
        fail('Claim must be eligible and in the review year.')
      if (f.bucket === 'validated' && !claimSupport(c, f)) fail('Validated claims require linked support.')
    }
  })
export const importPacket = z.object({
  format: z.literal('aster-cdi/1'),
  synthetic: z.literal(true),
  charts: z.array(chart).min(1).max(12),
})
export function packet(charts: Chart[]) {
  return { format: 'aster-cdi/1' as const, synthetic: true as const, charts }
}
export const scheduleSchema = z
  .array(
    z.object({
      memberId: label,
      date: date.refine(
        (v) => v > snapshotDay && v <= '2027-12-31',
        'Choose an upcoming appointment through 2027.',
      ),
    }),
  )
  .min(1)
  .max(200)
const basic = { chart: id }
const auditBase = { ...basic, audit: id }
export const command = z.discriminatedUnion('type', [
  z.object({ type: z.literal('acquire'), ...basic, timing: z.enum(timings).optional() }),
  z.object({ type: z.literal('requestCdi'), ...basic, finding: id, reason: body }),
  z.object({
    type: z.literal('screenCdi'),
    ...basic,
    timing: z.enum(timings),
    finding: id,
    result: z.enum(['Prepare', 'Dismiss', 'Change']),
    code: code.optional(),
    reason: body,
    text: body.optional(),
    aiShown: z.boolean().optional(),
  }),
  z.object({ type: z.literal('finishCdi'), ...basic, timing: z.enum(timings), note: body }),
  z.object({ type: z.literal('simulateClarification'), ...basic, task: id }),
  z.object({ type: z.literal('release'), ...basic }),
  z.object({ type: z.literal('renew'), ...basic }),
  z.object({ type: z.literal('override'), ...basic, reason: body }),
  z.object({ type: z.literal('bookmark'), ...basic }),
  z.object({
    type: z.literal('decide'),
    ...basic,
    finding: id,
    action: z.enum(opinions),
    code: code.optional(),
    reason: z.enum(reasons).optional(),
    comment: body.optional(),
    checkedCalendarYear: z.boolean().optional(),
    aiShown: z.boolean(),
  }),
  z.object({ type: z.literal('undo'), ...basic, finding: id }),
  z.object({ type: z.literal('note'), ...basic, text: body, line: id.optional() }),
  z.object({
    type: z.literal('flag'),
    ...basic,
    doc: id,
    reason: z.enum(flagTypes),
    comment: body.optional(),
    to: z.enum(['Auditor', 'Manager']),
  }),
  z.object({ type: z.literal('pend'), ...basic, reason: body }),
  z.object({ type: z.literal('escalate'), ...basic, reason: body, to: z.enum(['Auditor', 'Manager']) }),
  z.object({ type: z.literal('complete'), ...basic }),
  z.object({
    type: z.literal('assign'),
    charts: z.array(id).min(1).max(200),
    owner: id,
    coverage: z.boolean().optional(),
  }),
  z.object({ type: z.literal('endCoverage'), ...basic }),
  z.object({
    type: z.literal('sample'),
    charts: z.array(id).min(1).max(200),
    count: z.number().int().min(1).max(200),
    auditor: id,
  }),
  z.object({ type: z.literal('startAudit'), ...basic, reason: body }),
  z.object({
    type: z.literal('audit'),
    ...auditBase,
    result: z.enum(['Passed', 'Returned', 'Resolved']),
    feedback: body,
    findings: z.array(id),
  }),
  z.object({
    type: z.literal('followup'),
    ...basic,
    task: id,
    step: z.enum(['Draft', 'Queued', 'Answered', 'Closed', 'Cancelled']),
    text: body.optional(),
  }),
  z.object({ type: z.literal('outreach'), ...basic }),
  z.object({ type: z.literal('schedule'), appointments: scheduleSchema }),
  z.object({
    type: z.literal('ingest'),
    packet: importPacket,
    source: z.enum(['Feed', 'Chart file', 'Mock EMR', 'FHIR R4']),
  }),
  z.object({
    type: z.literal('batch'),
    payer: label,
    kind: z.enum(['Deletions', 'Additions']),
    year: z.number().int(),
    keys: z.array(z.string().max(250)).min(1).max(500),
  }),
  z.object({ type: z.literal('settings'), ai: z.boolean(), sampleRate: z.number().int().min(0).max(100) }),
  z.object({ type: z.literal('member'), user: id, role: z.enum(roles), disabled: z.boolean() }),
  z.object({ type: z.literal('reset') }),
])
export type Command = z.infer<typeof command>
export function parsePacket(input: unknown) {
  const r = importPacket.safeParse(input)
  if (!r.success) {
    const issue = r.error.issues[0]
    throw Error(issue.path.join('.') + ' — ' + issue.message)
  }
  return r.data
}
