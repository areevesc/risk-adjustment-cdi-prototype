import {
  type Chart,
  type Line,
  type Section,
  type Source,
  type Encounter,
  dateText,
  dayOffset,
} from '../domain/types'

import { observations, kidneyPanel } from './observations'

export const clinicalRow = (id: string, ...values: string[]): Line => ({ id, text: values.join(' | ') })
const dates = (date: string) => [0, -90, -180].map((n) => dateText(dayOffset(date, n), false))

export function measures(
  c: Chart,
  i: number,
  active: string,
  vitalsText: string,
): NonNullable<Encounter['vitals']> {
  const [bp, pulse, sat, bmi] = vitalsText.split(/\s*·\s*/).map((v) => v.substring(v.indexOf(' ') + 1))
  const [sys, dia] = bp.split(' ')[0].split('/').map(Number)
  const hr = parseInt(pulse),
    ox = parseInt(sat),
    mass = parseFloat(bmi)
  const kg = (v: number) => (v * Math.pow(height / 100, 2)).toFixed(1)
  const height = (c.sex === 'F' ? 163 : 176) + ((i * 7) % 11)
  const volume = active.includes('G')
  const [x, y, z] = dates(c.lastVisit)
  const v = c.documents.find((d) => d.kind === 'Vitals')!
  v.title = 'Vitals flowsheet'
  v.sections.push({
    title: 'Office measurements',
    columns: ['Vital sign', x, y, z, 'Units'],
    lines: [
      clinicalRow(
        'bp',
        'Blood pressure',
        sys + '/' + dia,
        volume ? '132/82' : sys + 4 + '/' + (dia + 2),
        volume ? '130/80' : sys + 6 + '/' + (dia + 4),
        'mmHg',
      ),
      clinicalRow(
        'pulse',
        'Pulse',
        String(hr),
        volume ? '78' : String(hr + 3),
        volume ? '80' : String(hr + 1),
        'bpm',
      ),
      clinicalRow('rr', 'Respirations', volume ? '24' : '16', '16', '18', '/min'),
      clinicalRow('sat', 'SpO₂', String(ox), volume ? '97' : String(ox + 1), volume ? '97' : String(ox), '%'),
      clinicalRow('temp', 'Temperature', '36.7', '36.9', '36.5', '°C'),
      clinicalRow('height', 'Height', String(height), String(height), String(height), 'cm'),
      clinicalRow(
        'weight',
        'Weight',
        kg(mass),
        kg(mass + (volume ? -1 : 0.2)),
        kg(mass + (volume ? -1 : 0.4)),
        'kg',
      ),
      clinicalRow(
        'mass',
        'BMI',
        mass.toFixed(1),
        (mass + (volume ? -1 : 0.2)).toFixed(1),
        (mass + (volume ? -1 : 0.4)).toFixed(1),
        'kg/m²',
      ),
    ],
  })
  v.sections.push({
    title: 'Measurement details',
    lines: [
      {
        id: 'v-method',
        text:
          'Automated cuff, left arm, seated. Pulse oximetry ' +
          (active.includes('W') ? 'on prescribed oxygen.' : 'on room air.') +
          ' Weight obtained in light clothing.',
      },
    ],
  })
  return [bp.split(' ')[0], String(hr), ox + '%' + (active.includes('W') ? ' (O₂)' : ' (RA)'), mass.toFixed(1)]
}

const rx: Record<string, [string, string]> = {
  'Insulin glargine': ['100 units/mL pen', 'Inject at bedtime per titration log'],
  Apixaban: ['Oral tablet', 'Twice daily per cardiology'],
  Tiotropium: ['2.5 mcg per actuation', 'Inhale two puffs every morning'],
  'Supplemental oxygen': ['Concentrator', 'Use with exertion at prescribed flow'],
  Furosemide: ['20 mg tablet', 'One tablet by mouth every morning'],
  Carvedilol: ['6.25 mg tablet', 'One tablet by mouth twice daily with food'],
  Linagliptin: ['5 mg tablet', 'One tablet by mouth daily'],
  Sertraline: ['50 mg tablet', 'One tablet by mouth each morning'],
  Levetiracetam: ['Oral tablet', 'Twice daily per neurology'],
  'Carbidopa-levodopa': ['25/100 mg tablet', 'One tablet by mouth three times daily'],
}
export function pharmacy(c: Chart, i: number, active: string) {
  const doc = c.documents.find((d) => d.kind === 'Medications')!
  const old = doc.sections[1]
  const lines: Line[] = []
  if (old.title === 'Active medications')
    for (const l of old.lines) {
      const med = l.text.split(' · ')[0]
      const [form, sig] = rx[med] ?? ['—', l.text]
      lines.push(clinicalRow(l.id, med, form, sig, i === 9 && med === 'Carvedilol' ? 'Verify' : 'Active'))
    }
  else if (old) {
    old.lines[0].text =
      'Medication list verified against the pharmacy profile. Specialty medications are managed by the referring practice.'
  }
  if (active.includes('C'))
    lines.push(
      clinicalRow(
        'rx-inhaler',
        'Albuterol HFA',
        '90 mcg per actuation',
        'Inhale two puffs as needed for wheezing',
        'PRN',
      ),
    )
  if (active.includes('A') && !active.includes('S'))
    lines.push(
      clinicalRow('rx-rate', 'Metoprolol succinate', '25 mg ER tablet', 'One tablet by mouth daily', 'Active'),
    )
  if (active.includes('J'))
    lines.push(
      clinicalRow(
        'rx-joint',
        'Hydroxychloroquine',
        '200 mg tablet',
        'One tablet daily per rheumatology',
        'Active',
      ),
    )
  if (active.includes('T'))
    lines.push(
      clinicalRow(
        'rx-gi',
        'Vedolizumab',
        'IV infusion',
        'At the infusion center per gastroenterology',
        'Active',
      ),
    )
  if (!active.includes('L') && i % 3 !== 1)
    lines.push(
      clinicalRow('rx-lip', 'Atorvastatin', '20 mg tablet', 'One tablet by mouth at bedtime', 'Active'),
    )
  if (i % 3 || lines.length < 3)
    lines.push(clinicalRow('rx-d3', 'Cholecalciferol', '25 mcg capsule', 'One capsule by mouth daily', 'OTC'))
  if (lines.length < 2)
    lines.push(
      clinicalRow(
        'rx-other',
        'Artificial tears',
        'Ophthalmic solution',
        'One drop in each eye as needed',
        'OTC',
      ),
    )
  const allergy =
    i % 7 === 3
      ? 'Penicillin • Hives, reported in childhood. No history of anaphylaxis.'
      : i % 9 === 4
        ? 'Adhesive tape • Contact dermatitis.'
        : 'No known drug allergies reported.'
  if (old.title === 'Active medications') doc.sections.pop()
  doc.sections.push(
    { title: 'Current medications', columns: ['Medication', 'Form', 'Directions', 'Status'], lines },
    { title: 'Allergies & intolerances', lines: [{ id: 'allergies', text: allergy }] },
    {
      title: 'Reconciliation history',
      lines: [
        {
          id: 'rx-confirm',
          text:
            c.provider +
            ' • Reconciled at visit on ' +
            dateText(doc.date) +
            '. Selected home therapies and patient-reported over-the-counter products.',
        },
      ],
    },
  )
  return allergy
}

export function resultHistory(c: Chart, i: number, active: string, lab: Source) {
  const [cur, prev, first] = dates(lab.date)
  const cols = ['Test', cur, prev, first, 'Reference']
  const [sodium, potassium] = lab.sections[0].lines
  const row = (
    id: string,
    name: string,
    unit: string,
    now: string,
    previous: string,
    oldest: string,
    reference: string,
  ) => clinicalRow(id, name + ' (' + unit + ')', now, previous, oldest, reference)
  const sodiumNow = 137 + (i % 5)
  const k = 4 + (i % 8) / 10
  const m = observations(i)
  const renal = active.includes('R') ? 'R' : active.includes('K') ? 'K' : active.includes('B') ? 'B' : ''
  const fasting = m.glucose.length
    ? m.glucose
    : active.includes('B')
      ? [125 + (i % 17), 123 + (i % 15), 132 + (i % 10)]
      : [85 + (i % 14), 82 + ((i * 7) % 17), 87 + ((i * 3) % 12)]
  const glucose = fasting.map((n) => String(n) + (n > 99 ? ' H' : ''))
  const kidney = kidneyPanel(
    c,
    lab.date,
    renal === 'R'
      ? m.stageFour
      : renal === 'K'
        ? m.stageThree
        : [67 + (i % 18), 70 + ((i * 7) % 14), 68 + ((i * 13) % 17)],
  )
  const [today, prior, earliest] = kidney
  const calcium = (offset: number) => (8.9 + ((i * 3 + offset) % 12) / 10).toFixed(1)
  const rows: Line[] = [
    row(sodium.id, 'Sodium', 'mmol/L', String(sodiumNow), '139', '140', '135–145'),
    row(potassium.id, 'Potassium', 'mmol/L', k.toFixed(1), '4.4', '4.2', '3.5–5.1'),
    row('lab-chloride', 'Chloride', 'mmol/L', String(100 + (i % 6)), '103', '102', '98–107'),
    row('lab-co2', 'CO₂', 'mmol/L', String(22 + (i % 6)), '25', '26', '22–29'),
    row('lab-glucose', 'Glucose', 'mg/dL', glucose[0], glucose[1], glucose[2], '70–99 fasting'),
    row(
      'lab-bun',
      'BUN',
      'mg/dL',
      renal === 'R' ? '40 H' : renal === 'K' ? '28 H' : String(13 + (i % 7)),
      renal === 'R' ? '37 H' : renal === 'K' ? '26 H' : '17',
      renal === 'R' ? '29 H' : renal === 'K' ? '25 H' : '17',
      '7–20',
    ),
    row(
      'lab-creatinine',
      'Creatinine',
      'mg/dL',
      today.creatinine,
      prior.creatinine,
      earliest.creatinine,
      c.sex === 'F' ? '0.50–1.10' : '0.70–1.30',
    ),
    row('lab-calcium', 'Calcium', 'mg/dL', calcium(2), calcium(4), calcium(1), '8.6–10.2'),
  ]
  const details: Section[] = []
  const tests = lab.sections.find((s) => s.title === 'Diagnostic findings')
  const other: Line[] = []
  const a1c = m.a1c.map((value) => value.toFixed(1) + ' H')
  const eag = m.a1c.map((value) => String(Math.round(value * 28.7 - 46.7)))
  const gfr = (id: string) =>
    row(id, 'eGFR', 'mL/min/1.73 m²', today.filtration, prior.filtration, earliest.filtration, '≥60')
  for (const l of tests?.lines ?? []) {
    if (l.text.startsWith('Hemoglobin A1c'))
      details.push({
        title: 'Glycemic monitoring',
        columns: cols,
        lines: [
          row(l.id, 'Hemoglobin A1c', '%', a1c[0], a1c[1], a1c[2], '4.0–5.6'),
          row('lab-eag', 'Est. average glucose', 'mg/dL', eag[0], eag[1], eag[2], 'Calculated'),
        ],
      })
    else if (l.text.startsWith('Estimated GFR')) rows.push(gfr(l.id))
    else if (l.text.startsWith('Urine albumin'))
      details.push({
        title: 'Urine chemistry',
        columns: cols,
        lines: [
          row(
            l.id,
            'Albumin/creatinine',
            'mg/g',
            84 + (i % 63) + ' H',
            89 + (i % 51) + ' H',
            97 + (i % 40) + ' H',
            '<30',
          ),
        ],
      })
    else if (l.text.startsWith('C-reactive protein'))
      details.push({
        title: 'Inflammatory markers',
        columns: cols,
        lines: [
          row(
            l.id,
            'C-reactive protein',
            'mg/L',
            (3.1 + (i % 37) / 10).toFixed(1),
            (5.0 + (i % 24) / 10).toFixed(1),
            (8.6 + (i % 33) / 10).toFixed(1) + ' H',
            '<8',
          ),
        ],
      })
    else other.push(l)
  }
  if (!rows.some((l) => l.text.startsWith('eGFR'))) rows.push(gfr('lab-egfr'))
  const signed = [
    {
      id: 'lab-auth',
      text:
        'Specimen ' +
        c.year +
        '-CH-' +
        (18411 + i) +
        ' • Collected at 08:' +
        String(12 + (i % 44)) +
        ' • Final results verified at 15:42. Reference intervals are those of the reporting laboratory.',
    },
  ]
  lab.title = 'Results flowsheet'
  lab.author = 'Central Laboratory'
  lab.sections = [
    ...details,
    { title: 'Basic metabolic panel', columns: cols, lines: rows },
    {
      title: 'Hematology',
      columns: cols,
      lines: [
        row('lab-wbc', 'WBC', '10³/µL', (6 + (i % 16) / 10).toFixed(1), '6.5', '6.8', '4.0–11.0'),
        row(
          'lab-hgb',
          'Hemoglobin',
          'g/dL',
          c.sex === 'M' ? '14.2' : '12.9',
          c.sex === 'M' ? '14.5' : '13.2',
          c.sex === 'M' ? '14.6' : '13.4',
          c.sex === 'M' ? '13.5–17.5' : '12.0–16.0',
        ),
        row('lab-plt', 'Platelets', '10³/µL', String(210 + (i % 71)), '244', '235', '150–400'),
      ],
    },
  ]
  if (other.length)
    lab.sections.push({
      title: 'Other results & screening',
      columns: ['Study', 'Interpretation'],
      lines: other.map((l) => {
        const [name, ...description] = l.text.split(/\s{2,}/)
        return clinicalRow(l.id, name, description.join(' • ') || 'See report')
      }),
    })
  lab.sections.push({ title: 'Report details', lines: signed })
}
export function claimsTable(c: Chart, claims: Source) {
  const section = claims.sections[0]
  if (!section) return
  const entries = section.lines.map((l) => l.text.split(' · '))
  claims.title = 'Professional claims'
  claims.sections = [
    {
      title: 'Encounter details',
      lines: [
        { id: 'cl-by', text: c.provider + ' • ' + c.clinic + ' • Office (POS 11)' },
        {
          id: 'cl-paid',
          text: 'Service ' + dateText(claims.date) + ' • Extract ' + dateText(c.received) + ' • ' + c.memberId,
        },
      ],
    },
    {
      title: 'Risk-eligible lines',
      columns: ['Claim ID', 'CPT', 'ICD-10-CM', 'Diagnosis'],
      lines: entries.map(([id, , cpt, code, name], index) =>
        clinicalRow(section.lines[index].id, id, cpt, code, name),
      ),
    },
    {
      title: 'Reconciliation',
      lines: c.findings
        .filter((f) => !f.claim)
        .map((f) => ({
          id: 'cl-gap-' + f.id,
          text:
            f.code +
            ' • ' +
            (f.program
              ? 'Supplemental review only.'
              : 'No corresponding diagnosis in the supplied ' + c.year + ' claims.'),
        })),
    },
  ]
  if (!claims.sections.at(-1)!.lines.length) claims.sections.pop()
  for (const f of c.findings)
    if (f.bucket === 'validated') {
      const line = section.lines.find((_, j) => entries[j][0] === f.claim?.id)
      if (line && !f.evidence.includes(line.id)) f.evidence.push(line.id)
    }
  for (const f of c.findings)
    if (!f.claim && !f.program && f.bucket === 'add') f.evidence.push('cl-gap-' + f.id)
}
