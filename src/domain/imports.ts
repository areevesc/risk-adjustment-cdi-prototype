import { diagnosisTitle } from '../domain/terminology'
import { z } from './schema'
import { type Chart, type Source, type Kind, type Finding, type State, snapshotDay, defaultYear } from './types'
import { normalize } from './risk'
import { parsePacket, packet, scheduleSchema } from './validation'
import { catalog } from '../fixtures/clinical'
import { allCharts } from './review'

const day = z.iso.date()
const text = z.string().trim().min(1).max(180)
const list = z.array(z.string().max(3500)).max(60)
const mock = z.object({
  firstName: text,
  lastName: text,
  mrn: z.string().regex(/^[0-9]{6,15}$/),
  dob: day,
  gender: z.enum(['Female', 'Male']),
  provider: text,
  scenarioId: text,
  scenarioName: text,
  problems: z
    .array(
      z.object({
        diagnosis: text,
        code: text,
        status: z.enum(['Active', 'Chronic', 'Resolved']),
        dateAdded: day,
      }),
    )
    .max(60),
  encounters: z
    .array(
      z.object({
        date: day,
        type: text,
        provider: text,
        quality: z.enum(['good', 'fair', 'poor']),
        chiefComplaint: z.string(),
        hpi: z.string(),
        reviewOfSystems: list,
        physicalExam: z.array(z.object({ system: text, text: z.string() })),
        assessmentPlan: z.array(z.object({ problem: text, code: z.string().optional(), detail: z.string() })),
        signatureTime: text,
        billingCode: text,
        contradictions: list,
      }),
    )
    .min(1)
    .max(24),
  labs: z
    .array(
      z.object({
        date: day,
        name: text,
        results: z.array(
          z.object({
            component: text,
            value: z.string(),
            unit: z.string(),
            referenceRange: z.string(),
            flag: text,
          }),
        ),
      }),
    )
    .max(48),
  medications: z
    .array(
      z.object({ name: text, dose: z.string(), frequency: z.string(), route: z.string(), prescriber: text }),
    )
    .max(50),
  vitals: z
    .array(
      z.object({
        date: day,
        systolic: z.number(),
        diastolic: z.number(),
        bmi: z.number(),
        heartRate: z.number(),
        oxygenSaturation: z.number(),
      }),
    )
    .max(24),
  imaging: z
    .array(z.object({ type: text, date: day, indication: z.string(), findings: z.string(), impression: list }))
    .max(18),
  pastMedicalHistory: list,
})
const ref = z.object({ reference: z.string().optional(), display: z.string().optional() })
const concept = z.object({
  coding: z
    .array(
      z.object({ system: z.string().optional(), code: z.string().optional(), display: z.string().optional() }),
    )
    .optional(),
  text: z.string().optional(),
})
const fhir = z.object({
  resourceType: z.literal('Bundle'),
  type: z.literal('collection'),
  meta: z.object({ security: z.array(z.object({ system: z.string(), code: z.string() })) }),
  entry: z
    .array(
      z.object({
        resource: z.discriminatedUnion('resourceType', [
          z.object({
            resourceType: z.literal('Patient'),
            id: z.string().regex(/^[A-Za-z0-9.-]{1,64}$/),
            name: z.array(z.object({ family: text, given: z.array(text).min(1) })).min(1),
            birthDate: day,
            gender: z.enum(['male', 'female']),
          }),
          z.object({
            resourceType: z.literal('Condition'),
            subject: ref,
            code: concept,
            clinicalStatus: concept,
            verificationStatus: concept.optional(),
            recordedDate: z.string(),
            note: z.array(z.object({ text: z.string() })).optional(),
          }),
          z.object({
            resourceType: z.literal('Encounter'),
            status: z.string(),
            subject: ref,
            period: z.object({ start: z.string() }),
            serviceProvider: ref.optional(),
            participant: z.array(z.object({ individual: ref.optional() })).optional(),
            reasonCode: z.array(concept).optional(),
          }),
          z.object({
            resourceType: z.literal('Observation'),
            subject: ref,
            status: z.string(),
            code: concept,
            effectiveDateTime: z.string(),
            valueQuantity: z.object({ value: z.number(), unit: z.string().optional() }).optional(),
            valueString: z.string().optional(),
          }),
          z.object({
            resourceType: z.literal('Appointment'),
            status: z.string(),
            start: z.string(),
            participant: z.array(z.object({ actor: ref.optional() })),
          }),
        ]),
      }),
    )
    .min(3)
    .max(80),
})

// No unstructured inference. External records without payer reconciliation can
// generate only prospective questions for known chronic diagnoses.
// Keep imported tables aligned with the viewer without manufacturing values or
// eligibility. If any source field contains a reserved separator, keep the row
// as a single, searchable text line so the original content is preserved.
function resultTable(doc: Source, columns: string[], rows: string[][]) {
  const section = doc.sections[0]
  if (!section || rows.length !== section.lines.length || rows.some((r) => r.some((v) => v.includes(' | '))))
    return
  section.columns = columns
  section.lines.forEach((line, i) => {
    line.text = rows[i].map((x) => x.trim() || '—').join(' | ')
  })
}

function external(
  input: Pick<
    Chart,
    'id' | 'memberId' | 'name' | 'sex' | 'provider' | 'clinic' | 'dob' | 'nextVisit' | 'lastVisit'
  >,
) {
  const documents: Source[] = [],
    findings: Finding[] = []
  const c: Chart = {
    ...input,
    documents,
    findings,
    payer: 'Unverified demo plan',
    received: snapshotDay,
    year: defaultYear,
  }
  let serial = 0
  function doc(kind: Kind, date: string, title: string, author: string, sections: [string, string[]][]) {
    const d: Source = {
      kind,
      title,
      id: 'd' + documents.length,
      date,
      author,
      sections: sections
        .map(([title, lines]) => ({
          title,
          lines: lines.filter((v) => v.trim()).map((text) => ({ id: 'l' + serial++, text })),
        }))
        .filter((s) => s.lines.length),
    }
    if (d.sections.length) documents.push(d)
    return d
  }
  function candidate(original: string, date: string, line?: string) {
    if (!line || date < '2023-01-01' || date > snapshotDay) return
    const code = normalize(original)
    const item = Object.values(catalog).find((x) => x.code === code)
    if (!item || item.program || item.acute) return
    const prior = findings.find((f) => f.code === code)
    if (prior) {
      if (!prior.evidence.includes(line)) prior.evidence.push(line)
      return
    }
    findings.push({
      id: 'f' + findings.length,
      bucket: 'cdi',
      subtype: 'Suspect',
      code,
      label: diagnosisTitle(item.code, item.name),
      suggestion: 'Yes',
      evidence: [line],
      supported: false,
      rationale:
        'This chronic code appears in the synthetic source. No payer claims were supplied. Confirm capture and current relevance before considering a neutral provider query.',
    })
  }
  function finish() {
    if (!findings.length)
      throw Error(
        'No supported chronic ICD-10-CM entries were found within the demo lookback. Attach a reconciled Aster chart for other conditions.',
      )
    doc('Payer', snapshotDay, 'Reconciliation status', 'Intake service', [
      [
        'Source limits',
        ['No claims or plan eligibility were supplied. All findings require prospective review.'],
      ],
    ])
    return parsePacket(packet([c]))
  }
  return { doc, candidate, finish }
}

export function fromMock(value: unknown) {
  const input = mock.parse(value)
  const enc = [...input.encounters].sort((a, b) => b.date.localeCompare(a.date))
  const lastVisit = enc[0].date
  const { doc, candidate, finish } = external({
    id: 'mock-' + input.mrn,
    memberId: 'MOCK-' + input.mrn,
    name: input.firstName + ' ' + input.lastName,
    dob: input.dob,
    sex: input.gender === 'Male' ? 'M' : 'F',
    provider: input.provider,
    clinic: 'Mock EMR',
    lastVisit,
  })
  for (const e of enc) {
    const d = doc('Notes', e.date, e.type, e.provider, [
      ['Chief complaint', [e.chiefComplaint]],
      ['History of present illness', [e.hpi]],
      ['Review of systems', e.reviewOfSystems],
      ['Physical examination', e.physicalExam.map((x) => x.system + ' — ' + x.text)],
      [
        'Assessment & plan',
        e.assessmentPlan.map((x) => x.problem + (x.code ? ' (' + x.code + ')' : '') + ' — ' + x.detail),
      ],
      [
        'Source details',
        [
          'Mock EMR · ' +
            e.billingCode +
            ' · Signature time ' +
            e.signatureTime +
            '. Eligibility and claim capture not verified.',
        ],
      ],
    ])
    const vitals = input.vitals.find((v) => v.date === e.date)
    d.encounter = {
      specialty: e.type,
      location: 'Mock EMR',
      service: e.type,
      time: e.signatureTime,
      ...(vitals
        ? {
            vitals: [
              vitals.systolic + '/' + vitals.diastolic,
              String(vitals.heartRate),
              vitals.oxygenSaturation + '%',
              vitals.bmi.toFixed(1),
            ] as [string, string, string, string],
          }
        : {}),
    }
    const ap = d.sections.find((s) => s.title === 'Assessment & plan')
    e.assessmentPlan.forEach((p, i) => {
      if (p.code && !input.problems.some((x) => x.code === p.code && x.status === 'Resolved'))
        candidate(p.code, e.date, ap?.lines[i]?.id)
    })
  }
  const problems = doc('History', lastVisit, 'Problem list', 'Mock EMR', [
    [
      'Conditions',
      input.problems.map((p) => p.code + ' · ' + p.diagnosis + ' · ' + p.status + ' · Added ' + p.dateAdded),
    ],
    ['Past medical history', input.pastMedicalHistory],
  ])
  input.problems.forEach((p, i) => {
    if (p.status !== 'Resolved') candidate(p.code, p.dateAdded, problems.sections[0].lines[i].id)
  })
  const medications = doc('Medications', lastVisit, 'Medication list', 'Mock EMR', [
    [
      'Current medications',
      input.medications.map((m) => [m.name, m.dose, m.route, m.frequency, m.prescriber].join(' · ')),
    ],
  ])
  resultTable(
    medications,
    ['Medication', 'Dose', 'Directions', 'Prescriber'],
    input.medications.map((m) => [
      m.name,
      m.dose,
      [m.route, m.frequency].filter(Boolean).join(' · '),
      m.prescriber,
    ]),
  )
  for (const l of [...input.labs].sort((a, b) => b.date.localeCompare(a.date))) {
    const study = doc('Labs', l.date, l.name, 'Mock EMR', [
      [
        'Results',
        l.results.map((r) =>
          [r.component, r.value, r.unit, 'Reference ' + r.referenceRange, r.flag].join(' · '),
        ),
      ],
    ])
    resultTable(
      study,
      ['Test', 'Result', 'Units', 'Reference'],
      l.results.map((r) => [
        r.component,
        r.value +
          (/^(?:high|h)$/i.test(r.flag)
            ? ' H'
            : /^(?:low|l)$/i.test(r.flag)
              ? ' L'
              : r.flag && r.flag.toLowerCase() !== 'normal'
                ? ' · ' + r.flag
                : ''),
        r.unit,
        r.referenceRange,
      ]),
    )
  }
  for (const r of input.imaging)
    doc('Imaging', r.date, r.type, 'Mock EMR', [
      ['Indication', [r.indication]],
      ['Findings', [r.findings]],
      ['Impression', r.impression],
    ])
  const readings = doc('Vitals', lastVisit, 'Office measurements', 'Mock EMR', [
    [
      'Vital signs',
      input.vitals.map((v) =>
        [
          v.date,
          'BP ' + v.systolic + '/' + v.diastolic,
          'HR ' + v.heartRate,
          'BMI ' + v.bmi,
          'SpO₂ ' + v.oxygenSaturation + '%',
        ].join(' · '),
      ),
    ],
  ])
  if (input.vitals.some((v) => v.date > snapshotDay))
    throw Error('The imported vitals cannot be dated after receipt.')
  resultTable(
    readings,
    ['Date', 'BP', 'Pulse', 'BMI', 'SpO₂'],
    input.vitals.map((v) => [
      v.date,
      v.systolic + '/' + v.diastolic,
      String(v.heartRate),
      v.bmi.toFixed(1),
      v.oxygenSaturation + '%',
    ]),
  )
  return finish()
}

export function fromFhir(value: unknown) {
  const bundle = fhir.parse(value)
  if (
    !bundle.meta.security.some(
      (t) => t.system === 'http://terminology.hl7.org/CodeSystem/v3-ActReason' && t.code === 'HTEST',
    )
  )
    throw Error('Only synthetic bundles with the HTEST security label are allowed.')
  const resources = bundle.entry.map((e) => e.resource)
  const patients = resources.filter((r) => r.resourceType === 'Patient')
  if (patients.length !== 1) throw Error('Each demo bundle must include exactly one Patient.')
  const p = patients[0],
    reference = 'Patient/' + p.id
  if (
    resources.some(
      (r) =>
        ('subject' in r && r.subject.reference !== reference) ||
        (r.resourceType === 'Appointment' &&
          (!r.participant.some((x) => x.actor?.reference === reference) ||
            r.participant.some(
              (x) => x.actor?.reference?.startsWith('Patient/') && x.actor.reference !== reference,
            ))),
    )
  )
    throw Error('Check that every resource references this patient.')
  const enc = resources
    .filter((r) => r.resourceType === 'Encounter')
    .filter((e) => e.status === 'finished')
    .sort((a, b) => b.period.start.localeCompare(a.period.start))
  if (!enc.length) throw Error('The bundle needs a finished encounter in the current review year.')
  const lastVisit = enc[0].period.start.slice(0, 10)
  const nextVisit = resources
    .filter((r) => r.resourceType === 'Appointment')
    .filter((a) => a.status === 'booked')
    .map((a) => a.start.slice(0, 10))
    .filter((d) => d > snapshotDay)
    .sort()[0]
  const { doc, candidate, finish } = external({
    id: 'fhir-' + p.id,
    memberId: 'FHIR-' + p.id,
    name: p.name[0].given[0] + ' ' + p.name[0].family,
    dob: p.birthDate,
    sex: p.gender === 'male' ? 'M' : 'F',
    lastVisit,
    nextVisit,
    provider: enc[0].participant?.[0]?.individual?.display || 'Provider not supplied',
    clinic: enc[0].serviceProvider?.display || 'FHIR training site',
  })
  for (const e of enc) {
    doc(
      'Notes',
      e.period.start.slice(0, 10),
      'Encounter summary',
      e.participant?.[0]?.individual?.display || 'FHIR R4',
      [
        ['Reason for visit', e.reasonCode?.map((x) => x.text || x.coding?.[0]?.display || 'Unspecified') || []],
        ['Source details', ['Encounter completed. Eligibility and claim capture not verified.']],
      ],
    )
  }
  for (const r of resources) {
    if (r.resourceType === 'Condition') {
      const d = r.recordedDate.slice(0, 10),
        coding = r.code.coding?.find((x) => x.system === 'http://hl7.org/fhir/sid/icd-10-cm')
      const status = r.clinicalStatus.coding?.[0]?.code || 'unknown',
        verified = r.verificationStatus?.coding?.[0]?.code || 'unknown'
      if (verified === 'entered-in-error') continue
      const result = doc('History', d, 'Recorded condition', 'FHIR R4', [
        [
          'Clinical history',
          [
            [coding?.code, coding?.display || r.code.text, status, verified].filter(Boolean).join(' · '),
            ...(r.note?.map((n) => n.text) || []),
          ],
        ],
      ])
      if (coding?.code && ['active', 'recurrence', 'relapse'].includes(status) && verified === 'confirmed')
        candidate(coding.code, d, result.sections[0].lines[0].id)
    }
    if (r.resourceType === 'Observation' && ['final', 'amended', 'corrected'].includes(r.status)) {
      const v = r.valueQuantity
      if (v || r.valueString) {
        const observation = doc('Labs', r.effectiveDateTime.slice(0, 10), 'Observation', 'FHIR R4', [
          [
            'Results',
            [
              (r.code.text || r.code.coding?.[0]?.display || 'Observation') +
                ' · ' +
                (v ? v.value + ' ' + (v.unit || '') : r.valueString),
            ],
          ],
        ])
        resultTable(
          observation,
          ['Test', 'Result', 'Units', 'Status'],
          [
            [
              r.code.text || r.code.coding?.[0]?.display || 'Observation',
              v ? String(v.value) : r.valueString || '',
              v?.unit || '',
              r.status,
            ],
          ],
        )
      }
    }
  }
  return finish()
}
export type Intake = { source: 'Chart file' | 'Mock EMR' | 'FHIR R4'; packet: ReturnType<typeof parsePacket> }
export function readCharts(source: string): Intake {
  let raw: unknown
  try {
    raw = JSON.parse(source.replace(/^\uFEFF/, ''))
  } catch {
    throw Error('Invalid JSON. Download an example to check the structure.')
  }
  try {
    if (raw && typeof raw === 'object' && 'scenarioId' in raw)
      return { source: 'Mock EMR', packet: fromMock(raw) }
    if (raw && typeof raw === 'object' && 'resourceType' in raw)
      return { source: 'FHIR R4', packet: fromFhir(raw) }
    return { source: 'Chart file', packet: parsePacket(raw) }
  } catch (e) {
    if (e instanceof z.ZodError) {
      const issue = e.issues[0]
      throw Error(issue.path.join('.') + ' — ' + issue.message)
    }
    throw e
  }
}
export function duplicates(charts: Chart[], state: State) {
  const ids = new Set(Object.keys(state.reviews)),
    members = new Set(allCharts(state).map((c) => c.year + ':' + c.memberId))
  return charts.filter((c) => {
    const key = c.year + ':' + c.memberId
    const seen = ids.has(c.id) || members.has(key)
    ids.add(c.id)
    members.add(key)
    return seen
  })
}

function splitCSV(source: string) {
  const rows: string[][] = []
  let quoted = false,
    cell = '',
    row: string[] = []
  for (let i = 0; i < source.length; i++) {
    const v = source[i]
    if (v === '"') {
      if (quoted && source[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (v === ',' || v === '\n')) {
      row.push(cell.trim())
      cell = ''
      if (v === '\n') {
        if (row.length !== 1 || row[0]) rows.push(row)
        row = []
      }
    } else cell += v
  }
  if (quoted) throw Error('Unclosed quotation mark in the schedule.')
  if (cell || row.length) {
    row.push(cell.trim())
    rows.push(row)
  }
  return rows
}
export function readSchedule(source: string, state: State) {
  const [header, ...rows] = splitCSV(
    source
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .trim(),
  )
  if (header?.join(',') !== 'memberId,date' || rows.some((r) => r.length !== 2))
    throw Error('Use only the header memberId,date and two values per row.')
  const input = scheduleSchema.safeParse(rows.map(([memberId, date]) => ({ memberId, date })))
  if (!input.success) {
    const e = input.error.issues[0]
    throw Error(
      'Schedule ' + (typeof e.path[0] === 'number' ? 'row ' + (e.path[0] + 2) : 'file') + ' — ' + e.message,
    )
  }
  const members = new Set<string>(),
    library = allCharts(state)
  for (const { memberId } of input.data) {
    if (members.has(memberId)) throw Error('Duplicate appointment for ' + memberId + '.')
    if (!library.some((c) => c.year === defaultYear && c.memberId === memberId))
      throw Error('No CY 2026 record for ' + memberId + '.')
    members.add(memberId)
  }
  return input.data
}
