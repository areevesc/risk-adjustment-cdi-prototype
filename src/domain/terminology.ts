// Official long descriptions for diagnoses in the training cases, checked
// against CMS FY 2026, April 2026 and FY 2027 ICD-10-CM release files.
// Keep source notes verbatim. Use full titles for coded findings and exports.
const titles: Record<string, string> = {
  'E11.40': 'Type 2 diabetes mellitus with diabetic neuropathy, unspecified',
  'E11.65': 'Type 2 diabetes mellitus with hyperglycemia',
  'I48.0': 'Paroxysmal atrial fibrillation',
  'J44.9': 'Chronic obstructive pulmonary disease, unspecified',
  'J96.11': 'Chronic respiratory failure with hypoxia',
  'I50.32': 'Chronic diastolic (congestive) heart failure',
  'I50.22': 'Chronic systolic (congestive) heart failure',
  'I50.33': 'Acute on chronic diastolic (congestive) heart failure',
  'N18.32': 'Chronic kidney disease, stage 3b',
  'N18.4': 'Chronic kidney disease, stage 4 (severe)',
  'E11.22': 'Type 2 diabetes mellitus with diabetic chronic kidney disease',
  'E11.42': 'Type 2 diabetes mellitus with diabetic polyneuropathy',
  'E11.51': 'Type 2 diabetes mellitus with diabetic peripheral angiopathy without gangrene',
  'E11.311': 'Type 2 diabetes mellitus with unspecified diabetic retinopathy with macular edema',
  'E66.01': 'Morbid (severe) obesity due to excess calories',
  'F33.1': 'Major depressive disorder, recurrent, moderate',
  'M06.9': 'Rheumatoid arthritis, unspecified',
  'G40.909': 'Epilepsy, unspecified, not intractable, without status epilepticus',
  'K74.60': 'Unspecified cirrhosis of liver',
  'G20.A1': "Parkinson's disease without dyskinesia, without mention of fluctuations",
  'K50.90': "Crohn's disease, unspecified, without complications",
  'I69.354': 'Hemiplegia and hemiparesis following cerebral infarction affecting left non-dominant side',
  'H35.3211': 'Exudative age-related macular degeneration, right eye, with active choroidal neovascularization',
  'Z59.41': 'Food insecurity',
  'Z51.5': 'Encounter for palliative care',
  'N18.31': 'Chronic kidney disease, stage 3a',
}
export const diagnosisTitle = (code: string, fallback: string) => titles[code] ?? fallback

// The reference V28 dictionary includes historical codes. A historical mapping
// does not make one a valid alternative for a new encounter.
const retired: Record<string, string> = {
  'D69.1': '2026-10-01',
  D71: '2025-10-01',
  'E72.53': '2025-10-01',
  G35: '2025-10-01',
  'I42.0': '2026-10-01',
  'I42.8': '2026-10-01',
  'M86.8X1': '2026-10-01',
  'M86.8X2': '2026-10-01',
  'M86.8X3': '2026-10-01',
  'M86.8X4': '2026-10-01',
  'M86.8X5': '2026-10-01',
  'M86.8X6': '2026-10-01',
  'M86.8X7': '2026-10-01',
  'M86.8X8': '2026-10-01',
  'T52.8X2A': '2026-10-01',
}
export const selectableCode = (code: string, date: string) =>
  !Object.hasOwn(retired, code) || date < retired[code]

// Search shorthand only. The display and the outgoing records retain the
// documented diagnosis and the official ICD-10-CM long description.
const abbreviations: Record<string, string> = {
  E11: 'T2DM DM2 type 2 diabetes',
  'I48.0': 'PAF paroxysmal AFib',
  I50: 'CHF heart failure',
  J44: 'COPD',
  N18: 'CKD',
  'N18.31': 'CKD stage 3a CKD 3a',
  'N18.32': 'CKD stage 3b CKD 3b',
  'N18.4': 'CKD stage 4 CKD 4',
  'E11.22': 'diabetic CKD',
  'M06.9': 'RA',
  'Z59.41': 'social needs SDOH',
}
export function diagnosisTerms(code: string, label: string) {
  return [
    code,
    code.replace('.', ''),
    label,
    abbreviations[code.slice(0, 3)],
    abbreviations[code],
    /chronic kidney disease/i.test(label) ? 'CKD' : '',
    /atrial fibrillation/i.test(label) ? 'AFib AF' : '',
    /major depressive disorder/i.test(label) ? 'MDD' : '',
  ]
    .filter(Boolean)
    .join(' ')
}
