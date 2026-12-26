import { type Chart, type Source, snapshotDay } from '../domain/types'
import { diagnosisTitle } from '../domain/terminology'

// Same-day encounters at a Saturday clinic. The clinician has begun documenting
// the visit and the billing team has not submitted a claim. These are separate
// from the claim-reconciliation census.
type Case = {
  key: string
  name: string
  dob: string
  sex: Chart['sex']
  provider: string
  memberId: string
  time: string
  reason: string
  history: string
  exam: string
  plan: string
  results: string
  meds: string
  code: string
  eligible: boolean
}
const encounters: Case[] = [
  {
    key: 'renal',
    name: 'Eleanor Grant',
    dob: '1951-04-21',
    sex: 'F',
    provider: 'Naomi Brooks, MD',
    memberId: 'MBR-210116',
    time: '9:05 AM',
    reason: 'Chronic kidney disease follow-up and medication review',
    history:
      '75-year-old woman seen after nephrology follow-up. The interval history lists CKD stage 3a. No interval change in urine output. She brought her medication bottles for review.',
    exam: 'BP 128/74 mmHg. Heart rate 72. No peripheral edema. Lungs clear bilaterally.',
    plan: 'Chronic kidney disease, stage 3b — Reviewed renal dosing and home blood pressure readings. Repeat renal panel in three months.',
    results: 'Estimated GFR 41 mL/min/1.73 m² on Dec 23, 2026 and 43 on Sep 16, 2026.',
    meds: 'Amlodipine 5 mg by mouth daily. No nonprescription anti-inflammatory use reported.',
    // The conflicting note has no assigned stage. Only the signed addendum
    // below supplies a code candidate for subsequent coding review.
    code: '',
    eligible: false,
  },
  {
    key: 'pulmonary',
    name: 'Roger Willis',
    dob: '1949-06-12',
    sex: 'M',
    provider: 'Owen Bennett, DO',
    memberId: 'MBR-210132',
    time: '9:35 AM',
    reason: 'COPD follow-up',
    history:
      '77-year-old man reports no increase in dyspnea, cough or sputum. No urgent visits or oral steroids since September. Using his maintenance inhaler daily.',
    exam: 'SpO₂ 96% on room air. Breath sounds mildly diminished throughout. No wheezing. Speaking in full sentences.',
    plan: 'COPD — Stable without acute exacerbation. Reviewed inhaler technique. Continue daily tiotropium and albuterol as needed.',
    results: 'Sep 9, 2026 spirometry showed persistent airflow obstruction after bronchodilator.',
    meds: 'Tiotropium inhaler once daily. Albuterol inhaler as needed for wheezing.',
    code: 'J44.9',
    eligible: true,
  },
  {
    key: 'rhythm',
    name: 'Nora Ellis',
    dob: '1954-10-08',
    sex: 'F',
    provider: 'Naomi Brooks, MD',
    memberId: 'MBR-210159',
    time: '10:05 AM',
    reason: 'Follow-up after ambulatory rhythm monitoring',
    history:
      '72-year-old woman returns to review intermittent palpitations. Symptoms last several minutes. No syncope, chest pain or bleeding.',
    exam: 'BP 122/68 mmHg. Pulse 70 and regular today. Lungs clear. No pedal edema.',
    plan: 'Paroxysmal atrial fibrillation — Reviewed the monitor report and stroke prevention. Continue apixaban. Reviewed bleeding precautions and arranged cardiology follow-up.',
    results: 'Dec 22, 2026 ambulatory monitor report showed brief episodes of atrial fibrillation.',
    meds: 'Apixaban 5 mg by mouth twice daily. Medication reconciliation complete.',
    code: 'I48.0',
    eligible: true,
  },
]
const clinic = 'Westlake Saturday Clinic'
const row = (title: string, id: string, text: string) => ({ title, lines: [{ id, text }] })
const eligibility = { cpt: '99214', eligibleCpt: true, eligibleProvider: true, signed: true, faceToFace: true }
export const concurrentCharts: Chart[] = encounters.map((v) => ({
  id: 'active-' + v.key,
  name: v.name,
  dob: v.dob,
  sex: v.sex,
  provider: v.provider,
  memberId: v.memberId,
  clinic,
  year: 2026,
  received: snapshotDay,
  lastVisit: snapshotDay,
  payer: 'Aetna Medicare',
  concurrent: true,
  documents: [
    {
      id: 'note',
      kind: 'Notes',
      date: snapshotDay,
      title: 'Same-day progress note',
      author: v.provider,
      eligibility,
      encounter: { specialty: 'Primary care', location: clinic, service: 'Office Visit', time: v.time },
      sections: [
        row('Reason for visit', 'reason', v.reason),
        row('History of present illness', 'history', v.history),
        row('Exam', 'exam', v.exam),
        row('Results reviewed', 'results', v.results),
        row('Assessment & plan', 'assessment', v.plan),
        row(
          'Signature',
          'sign',
          'Electronically signed by ' + v.provider + ' on Dec 26, 2026 at ' + v.time + '.',
        ),
      ],
    },
    {
      id: 'rx',
      kind: 'Medications',
      date: snapshotDay,
      author: v.provider,
      title: 'Medication reconciliation',
      sections: [row('Current medications', 'therapy', v.meds)],
    },
    {
      id: 'account',
      kind: 'Claims',
      date: snapshotDay,
      author: clinic,
      title: 'Open encounter',
      sections: [
        row('Billing status', 'unbilled', 'Visit in progress. No claim has been submitted for this encounter.'),
      ],
    },
  ],
  findings: [
    {
      id: 'f0',
      code: v.code,
      label: v.code ? diagnosisTitle(v.code, v.reason) : 'Chronic kidney disease · Stage discrepancy',
      prebill: true,
      bucket: 'add',
      supported: v.eligible,
      suggestion: v.eligible ? 'Add to claim' : 'Disagree',
      rationale: v.eligible
        ? 'The signed assessment addresses this condition. Verify the documentation for this visit before assigning the code.'
        : 'Two different CKD stages appear in the same note. Request clarification before assigning a stage. Laboratory results alone cannot resolve the conflict.',
      evidence: v.eligible
        ? ['assessment', 'history', 'results', 'therapy']
        : ['history', 'assessment', 'results'],
    },
  ],
}))

// A simulated clinician signs a fixed clarification. The reviewer cannot author
// or modify this text. No free-text response is promoted to a source document.
export const renalResponse =
  'I reviewed the conflicting entries. Chronic kidney disease is stage 3b. The stage 3a entry in the history was carried forward in error. I reviewed renal dosing today and will repeat the renal panel in three months.'
export function clarifiedChart(c: Chart): Chart {
  if (c.id !== 'active-renal') return c
  const addendum: Source = {
    id: 'addendum',
    kind: 'Notes',
    date: c.lastVisit,
    author: c.provider,
    title: 'Signed addendum',
    eligibility,
    encounter: { specialty: 'Primary care', location: c.clinic, service: 'Addendum', time: '10:42 AM' },
    sections: [
      row('Clarification of today’s assessment', 'determination', renalResponse),
      row(
        'Signature',
        'amended',
        'Electronically signed by ' + c.provider + ' on Dec 26, 2026 at 10:42 AM. Original note retained.',
      ),
    ],
  }
  return {
    ...c,
    documents: [addendum, ...c.documents],
    findings: c.findings.map((f) => ({
      ...f,
      code: 'N18.32',
      label: diagnosisTitle('N18.32', 'Chronic kidney disease, stage 3b'),
      supported: true,
      evidence: ['determination', ...f.evidence],
      suggestion: 'Add to claim',
      rationale:
        'The signed addendum resolves the discrepancy. Verify the stage against the original assessment and plan before coding.',
    })),
  }
}
