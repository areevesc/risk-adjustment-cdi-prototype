import { diagnosisTitle } from '../domain/terminology'
import {
  buckets,
  dayOffset,
  defaultYear,
  snapshotDay,
  type Chart,
  type Source,
  type Finding,
  type Eligibility,
  type Kind,
} from '../domain/types'
import { roster, extras, referrals } from './roster'
import { catalog } from './clinical'
import { completeRecord } from './encounters'
import { observations, studyText } from './observations'

const providers = [
  'Evelyn Reed, MD',
  'Jose Gomez, MD',
  'Grace Lin, DO',
  'Caleb Shah, MD',
  'Natalie Harris, NP',
  'Hannah Scott, MD',
  'Ivy Williams, DO',
  'Andre Taylor, MD',
]
const clinics = [
  'Westlake Family Health',
  'Brookside Medical',
  'Northgate Primary Care',
  'Lakeview Internal Medicine',
]
const payers = ['Humana Gold Plus', 'Aetna Medicare', 'UHC Medicare', 'BCBS Advantage']
const dates = [
  '1952-07-17',
  '1947-02-08',
  '1956-03-15',
  '1950-11-04',
  '1953-09-18',
  '1941-12-19',
  '1957-08-16',
  '1951-01-22',
]
const memberIds = [104832, 104917, 105004, 105068, 105112, 105176, 105233, 105289]
const pad = (n: number) => String(n).padStart(2, '0')
const missingVisits = new Set([1, 3, 8, 12, 14, 18, 20, 24, 27, 33, 36, 40, 44, 50, 53, 57, 61, 66, 71, 76])
const reasons = [
  'Medication review and follow-up of chronic conditions.',
  'Follow-up after specialty consultation.',
  'Annual wellness visit and medication reconciliation.',
  'Return visit to review test results.',
  'Follow-up of chronic conditions and home monitoring.',
  'Interval review and care coordination.',
]
const intro = [
  'Brings a home log for review today.',
  'Accompanied by a family member who helps organize medications.',
  'Reports taking medications consistently.',
  'Recent specialist records were reviewed together.',
  'The patient brought medication bottles to reconcile the home regimen.',
  'Returns for interval assessment. No new drug allergies reported.',
]
function build(spec: string, i: number, year: Chart['year'], feed = false): Chart {
  const [name, ...groups] = spec.split('|')
  const id = (feed ? 'feed-' : 'chart-') + year + '-' + i
  const sex = i % 2 ? 'M' : 'F'
  const dob = dates[i] || [1937 + ((i * 7) % 23), pad(((i * 7) % 12) + 1), pad(((i * 19) % 28) + 1)].join('-')
  const memberId = 'MBR-' + (memberIds[i] || 105400 + i * 67)
  const provider = providers[(i * 5) % 8],
    clinic = clinics[(i + Math.floor(i / 8)) % 4]
  const payer = payers[(i + Math.floor(i / 8)) % 4]
  const current = year === defaultYear
  const anchor = current ? snapshotDay : '2025-12-27'
  const intake = [
    11, 11, 9, 11, 9, 11, 8, 10, 4, 5, 6, 11, 4, 1, 6, 7, 3, 7, 4, 5, 5, 2, 10, 8, 2, 8, 1, 3, 1, 4, 6, 9, 3, 9,
    10, 10, 10, 10, 8, 5, 5, 7, 2, 6, 7, 3, 4, 6, 7, 2, 4, 2, 10, 4, 6, 3, 0, 5, 3, 1, 0, 5, 9, 7,
  ]
  const received = dayOffset(anchor, feed ? 0 : -(11 - (intake[i] ?? (i * 7) % 12)) * 3 - ((i + 1) % 3))
  const lastVisit = dayOffset(received, -(i === 0 ? 11 : (i % 7) + 3))
  const nextVisit =
    current && !missingVisits.has(i) ? dayOffset(snapshotDay, i === 0 ? 3 : 2 + ((i * 4) % 25)) : undefined
  const documents: Source[] = []
  let row = 0
  function source(kind: Kind, date: string, title: string, author: string, eligibility?: Eligibility) {
    const doc: Source = { id: 'd' + documents.length, kind, date, title, author, sections: [], eligibility }
    documents.push(doc)
    return doc
  }
  function add(doc: Source, title: string, text: string) {
    let section = doc.sections.find((x) => x.title === title)
    if (!section) {
      section = { title, lines: [] }
      doc.sections.push(section)
    }
    const id = 'l' + row++
    section.lines.push({ id, text })
    return id
  }
  const elig: Eligibility = {
    cpt: '99214',
    eligibleCpt: true,
    eligibleProvider: true,
    faceToFace: true,
    signed: true,
  }
  const note = source(
    'Notes',
    lastVisit,
    i % 3 === 1
      ? 'Established patient visit'
      : i % 3 === 2
        ? 'Annual wellness follow-up'
        : 'Primary care follow-up',
    provider,
    elig,
  )
  // The four referred visits predate the primary care appointment by twelve days.
  const specimen = dayOffset(lastVisit, [12, 16, 22, 34].includes(i) ? -16 : -4)
  const lab = source('Labs', specimen, 'Results and diagnostics', 'Lab and diagnostic services')
  const claims = source('Claims', lastVisit, 'Medical claims · ' + year, payer)
  const meds = source('Medications', lastVisit, 'Medication reconciliation', provider)
  const vitals = source('Vitals', lastVisit, 'Office measurements', clinic)
  const history = source('History', lastVisit, 'History and problem list', provider)
  const imaging = source('Imaging', dayOffset(lastVisit, -24), 'Imaging reports', 'Radiology')
  const admin = source('Payer', received, 'Coverage and reconciliation', payer)
  const chart: Chart = {
    id,
    name,
    sex,
    dob,
    year,
    memberId,
    provider,
    clinic,
    payer,
    received,
    lastVisit,
    nextVisit,
    documents,
    findings: [],
  }
  const active = groups[0] + groups[2]
  const bmi = active.includes('O')
    ? observations(i).bmi
    : groups[1].includes('O')
      ? '26.1'
      : (22.6 + (i % 11)).toFixed(1)
  const transfer = active.includes('G')
  const saturation = transfer
    ? '91% on room air'
    : active.includes('W')
      ? '95% with home oxygen'
      : 96 + (i % 4) + '% on room air'
  const vitalsText =
    'BP ' +
    (transfer ? 156 : 118 + ((i * 13) % 21)) +
    '/' +
    (transfer ? 92 : 68 + ((i * 7) % 13)) +
    ' mmHg   ·   HR ' +
    (transfer ? 104 : 66 + ((i * 11) % 18)) +
    ' bpm   ·   SpO₂ ' +
    saturation +
    '   ·   BMI ' +
    bmi +
    ' kg/m²'
  add(note, 'Chief complaint', reasons[i % 6])
  add(note, 'History of present illness', intro[i % 6])
  add(vitals, 'At check-in', vitalsText)
  add(
    meds,
    'Reconciliation',
    'Medication list reviewed with the patient. Selected active therapies are shown below.',
  )
  add(
    history,
    'Past history',
    i % 2
      ? 'Remote appendectomy. Family history reviewed and updated.'
      : 'Prior cataract surgery. Immunizations reviewed at this visit.',
  )
  add(admin, 'Eligibility', payer + ' · Medicare Advantage · Member ' + memberId + ' · Enrolled for ' + year)
  add(
    admin,
    'Source reconciliation',
    'Medical claims, chart and supplemental files reconciled through ' + received + '.',
  )
  add(admin, 'Risk model', 'CMS-HCC V28 · Community non-dual aged · 2026 reference coefficients')
  const a1c = active.includes('D')
  if (a1c) add(note, 'History of present illness', studyText(catalog.D.concern, i))
  for (const token of [...active].slice(0, 3)) {
    if (token !== 'D' && !(i === 10 && token === 'K'))
      add(note, 'History of present illness', catalog[token].concern)
  }
  add(note, 'Objective', vitalsText)
  add(
    note,
    'Physical examination',
    active.includes('G')
      ? 'Bibasilar crackles. Jugular venous pressure elevated. Bilateral pitting edema.'
      : i % 2
        ? 'Alert and conversant. Breathing comfortably at rest. Extremities warm.'
        : 'No acute distress. Normal respiratory effort at rest. Abdomen soft and nontender.',
  )
  add(lab, 'Basic metabolic panel', 'Sodium   ' + (137 + (i % 5)) + ' mmol/L   Reference 135–145')
  add(
    lab,
    'Basic metabolic panel',
    'Potassium   ' + (4 + (i % 8) / 10).toFixed(1) + ' mmol/L   Reference 3.5–5.1',
  )
  let external: Source | undefined
  function newSource() {
    if (external) return external
    const variant = [12, 16, 22, 34, 35, 41].indexOf(i)
    const rules = { ...elig }
    if (variant === 0) rules.signed = false
    if (variant === 1) {
      rules.eligibleCpt = false
      rules.cpt = '36415'
    }
    if (variant === 2) rules.eligibleProvider = false
    if (variant === 3) rules.faceToFace = false
    external = source(
      'Notes',
      dayOffset(lastVisit, -12),
      variant === 3 ? 'Telephone follow-up' : 'Consultation note',
      variant === 2 ? 'Outpatient care coordinator' : 'Leila Park, MD',
      rules,
    )
    return external
  }
  for (const [g, tokens] of groups.entries()) {
    if (g === 3 && !current) continue
    const bucket = buckets[g]
    for (const [pos, k] of [...tokens].entries()) {
      const item = catalog[k]
      const key = 'f' + chart.findings.length
      const f: Finding = {
        id: key,
        code: item.code,
        label: diagnosisTitle(item.code, item.name),
        bucket,
        program: item.program,
        acute: item.acute,
        supported: g === 0 || g === 2,
        evidence: [],
        suggestion: g === 0 ? 'Validate' : g === 1 ? 'Delete' : g === 2 ? 'Add to claim' : 'Yes',
        rationale: '',
      }
      const hccDuplicate = i === 8 && g === 1
      const earlierStage = i === 10 && k === 'K'
      const exception = g === 2 && ([12, 16, 22, 34].includes(i) || earlierStage)
      const encounter = earlierStage
        ? source('Notes', dayOffset(lastVisit, -105), 'Nephrology follow-up', 'Kiran Davis, MD', elig)
        : exception
          ? newSource()
          : note
      if (g < 2) {
        const cid = 'CLM-' + (730000 + 20 * i + g * 10 + pos)
        f.claim = { id: cid, date: lastVisit, eligible: true }
        const record = add(
          claims,
          'Risk-eligible lines',
          cid + ' · ' + lastVisit + ' · ' + elig.cpt + ' · ' + item.code + ' · ' + f.label + ' · ' + provider,
        )
        if (g === 1) {
          f.evidence.push(add(history, 'Reconciliation findings', item.contradiction), record)
          f.rationale = hccDuplicate
            ? 'A more specific diagnosis may already support this HCC. Review the other claims first.'
            : 'This code appears on a claim, but the reconciled record does not support it for this calendar year. Verify all sources before deletion.'
          if (current && (i + pos) % 3 === 2 && !hccDuplicate) {
            f.suggestion = 'Send to prospective'
            f.rationale =
              'The claim lacks current support. Ask for an independent assessment at the next visit.'
            history.sections.at(-1)!.lines.at(-1)!.text =
              item.name +
              ' appears only in an imported list. Activity and management are not addressed in this encounter.'
          }
        }
      }
      if (g === 0 || g === 2) {
        const paragraph = item.name + ' — ' + studyText(item.evaluation, i) + ' ' + item.plan
        const first = add(encounter, 'Assessment & plan', paragraph)
        f.evidence.push(first)
        const target = earlierStage
          ? encounter
          : /Echocardiogram|Ultrasound|OCT|radiograph/i.test(item.test)
            ? imaging
            : lab
        f.evidence.push(
          add(target, earlierStage ? 'Prior results' : 'Diagnostic findings', studyText(item.test, i)),
        )
        if (item.medication) f.evidence.push(add(meds, 'Active medications', item.medication))
        if (!exception) add(history, 'Active problems', item.name + ' · ' + item.code)
        if (g === 0) {
          const prev = source(
            'Notes',
            dayOffset(lastVisit, -(38 + pos * 23)),
            item.specialty + ' review',
            'Alex Monroe, MD',
            elig,
          )
          f.evidence.push(add(prev, 'Assessment & plan', item.prior))
          if (item.acute) {
            prev.sections[0].lines[0].text = 'Chronic diastolic dysfunction under surveillance.'
            f.evidence.pop()
          }
          f.rationale = 'The signed assessment and plan address this condition on the eligible claim date.'
        } else if (exception && !earlierStage) {
          f.suggestion = 'Disagree'
          f.rationale =
            'This source fails a documentation eligibility check. Do not use it as sole support for a claim.'
        } else
          f.rationale = item.program
            ? 'Review the documented context for this non-payment code. It carries no V28 weight.'
            : 'A signed assessment and plan address this condition. It is absent from the eligible claims reviewed.'
        if (g === 2 && [50, 60].includes(i)) {
          f.evidence.push(
            add(
              history,
              'Prior documentation',
              item.name +
                ' was marked inactive on an outside summary. Confirm whether this history has changed.',
            ),
          )
        }
        if (g === 2 && i === 14) {
          f.supported = false
          f.suggestion = 'Disagree'
          f.rationale = 'Contradictory documentation needs resolution before coding.'
          f.evidence.push(add(history, 'Conflicting documentation', item.contradiction))
        }
      }
      if (g === 3) {
        const suspect = (i + pos) % 3 === 1
        const historical = dayOffset(lastVisit, -(365 + ((i * 31 + pos * 12) % 640)))
        f.subtype = suspect ? 'Suspect' : 'Recapture'
        const prior = source(
          suspect ? 'HIE' : 'Notes',
          historical,
          item.specialty + ' consultation',
          'Morgan Ortiz, MD',
          suspect ? undefined : elig,
        )
        const register = source(
          suspect ? 'Registry' : 'MOR',
          dayOffset(historical, 6),
          suspect ? 'Clinical registry signal' : 'Prior risk record',
          payer,
        )
        f.evidence.push(
          add(prior, 'Outside assessment', item.prior),
          add(
            register,
            'Historical context',
            item.code +
              ' · ' +
              f.label +
              ' · Recorded ' +
              historical +
              '. No matching eligible claim in ' +
              year +
              '.',
          ),
        )
        if (k === 'T') {
          const pathology = source('Pathology', dayOffset(historical, -14), 'Colon biopsy', 'Pathology service')
          f.evidence.push(
            add(
              pathology,
              'Microscopy',
              'Chronic active ileitis. Correlate with the clinical and endoscopic findings.',
            ),
          )
        }
        f.rationale =
          'Prior ' +
          (suspect ? 'registry and outside records' : 'specialist documentation') +
          ' suggests a question for the treating clinician. Current status is unconfirmed.'
        if (i % 11 === 5) {
          f.suggestion = 'No'
          f.rationale = 'The current record contradicts the historical signal.'
          f.evidence.unshift(add(history, 'Interval update', item.contradiction))
        }
      }
      chart.findings.push(f)
    }
  }
  if (!note.sections.some((s) => s.title === 'Assessment & plan'))
    add(
      note,
      'Assessment & plan',
      'Reviewed preventive care and medication list. Return for routine follow-up.',
    )
  add(
    note,
    'Follow-up',
    nextVisit
      ? 'Follow-up visit scheduled for ' + nextVisit + '.'
      : 'Follow-up requested. Appointment date pending.',
  )
  add(note, 'Signature', 'Electronically signed by ' + provider + ' on ' + lastVisit + '.')
  if (!imaging.sections.length)
    add(
      imaging,
      'Chest radiograph',
      'No focal airspace opacity, pleural effusion or acute osseous abnormality.',
    )
  if (meds.sections.length === 1)
    add(meds, 'Current therapies', 'Medication details are not available in this extract.')
  return completeRecord(chart, i, groups, vitalsText)
}
export const baseCharts = [
  ...roster.map((r, i) => build(r, i, 2026)),
  ...extras.map((r, i) => build(r, 64 + i, 2025)),
]
export const feedCharts = referrals.map((r, i) => build(r, 80 + i, 2026, true))
export const chartIndex = new Map(baseCharts.map((c) => [c.id, c]))
