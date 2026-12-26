import {
  type Encounter,
  type Chart,
  type Source,
  type Line,
  type Section,
  dateText,
  dayOffset,
} from '../domain/types'
import { ageAt } from '../domain/risk'
import { intervals } from './intervals'
import { catalog } from './clinical'
import { studyText } from './observations'
import { measures, pharmacy, resultHistory, claimsTable } from './measurements'

const complaints: Record<string, string> = {
  A: 'Palpitations and rhythm monitor review',
  B: 'Glucose log and diabetic kidney follow-up',
  C: 'Breathing and inhaler review',
  D: 'Diabetes follow-up',
  E: 'Seizure follow-up and medication refill',
  G: 'Shortness of breath and rapid weight gain',
  H: 'Heart failure follow-up and daily weights',
  I: 'Retinal follow-up',
  J: 'Follow-up of joint pain and stiffness',
  K: 'Kidney function and medication review',
  L: 'Liver surveillance follow-up',
  M: 'Mood and sleep follow-up',
  N: 'Burning in both feet',
  O: 'Weight and nutrition follow-up',
  P: 'Tremor and mobility review',
  Q: 'Goals of care',
  R: 'Follow-up after nephrology consultation',
  S: 'Heart failure and exercise tolerance',
  T: 'Bowel symptoms and maintenance therapy',
  U: 'Food access',
  V: 'Visual distortion in the right eye',
  W: 'Oxygen equipment review',
  X: 'Leg discomfort with walking',
  Y: 'Gait and mobility after stroke',
}
const specialist: Record<string, string> = {
  Cardiology: 'Ravi Patel, MD',
  Pulmonology: 'Marisol Torres, MD',
  Endocrinology: 'Daniel Chen, MD',
  Nephrology: 'Kiran Davis, MD',
  Rheumatology: 'Lena Powell, MD',
  'Behavioral health': 'Nina Briggs, DO',
  Hepatology: 'Judith Hahn, MD',
  'Weight management': 'Gavin Shaw, MD',
  Neurology: 'Elliot Lowe, MD',
  Ophthalmology: 'Eleanor Cross, MD',
  'Physical medicine': 'Maria Salas, DO',
  'Vascular medicine': 'Brendan Fox, MD',
  Gastroenterology: 'Jacob Blake, MD',
  'Care management': 'Natalia Quinn, LCSW',
}
const alternate: Record<string, string> = {
  D: 'Type 2 diabetes with hyperglycemia — Glucose above goal on review of meter and A1c ({a1c}%). Went over insulin administration and updated the basal dosing instructions. Recheck A1c in 12 weeks.',
  A: 'Paroxysmal atrial fibrillation — Two percent burden on ambulatory tracing. Reviewed rate control and stroke prevention. Continue apixaban. Knows to report bleeding.',
  C: 'COPD — Stable without acute exacerbation. Observed inhaler use today. Continue tiotropium and keep albuterol available for breakthrough symptoms.',
  H: 'Chronic diastolic heart failure — Compensated by exam and home weight trend. No change to loop diuretic. Reinforced daily weights and ordered interval electrolytes.',
  K: 'CKD stage 3b — eGFR {gfr3} and stable. Reviewed renal dosing. Avoid NSAIDs. Will repeat labs before next nephrology appointment.',
  M: 'Major depressive disorder, recurrent, moderate — PHQ-9 score {phq}, item 9 negative. Continue sertraline and current counseling schedule. Check progress in one month.',
  J: 'Rheumatoid arthritis — No definite synovitis today. Reviewed rheumatology note and surveillance labs. Keep scheduled follow-up.',
  B: 'Type 2 diabetes with diabetic CKD — Reviewed urine albumin and eGFR. Tolerating linagliptin. Continue renal monitoring with nephrology.',
  U: 'Food insecurity — Screen positive. Social work met with the patient and provided local food program contacts today.',
  O: 'Severe obesity due to excess calories — BMI remains {bmi}. Reviewed nutrition diary and activity goals. Referred to nutrition services.',
  S: 'Chronic systolic heart failure — Most recent EF {ef}%. No new signs of volume overload. Reviewed regimen and arranged renal panel with cardiology.',
  V: 'Exudative AMD, right eye — Active neovascular changes on retinal report. Reviewed injection schedule and discussed changes in vision that require urgent review.',
  E: 'Epilepsy — No interval seizure, status or refractory symptoms. Reconciled levetiracetam. Keep neurology appointment.',
  L: 'Compensated cirrhosis — No new ascites or confusion. Surveillance ultrasound reviewed. Continue hepatology follow-up.',
  T: 'Crohn’s disease — Symptoms remain controlled on maintenance infusions. Discussed surveillance and reviewed stool testing with gastroenterology.',
}
const focusedExam: Record<string, string> = {
  A: 'Cardiac rhythm regular at present, no murmur. No peripheral edema.',
  C: 'Mildly diminished air entry bilaterally without wheezing or crackles.',
  D: 'Skin intact on foot inspection. No open lesions.',
  E: 'Speech fluent, no abnormal movements observed.',
  G: 'Increased work of breathing. Neck veins distended, bibasilar crackles and bilateral pitting edema.',
  H: 'No jugular venous distention. No edema.',
  I: 'Pupils reactive. Extraocular movements intact.',
  J: 'Mild tenderness of the MCP joints without warmth or effusion.',
  K: 'Mucous membranes moist. No flank tenderness.',
  L: 'Abdomen soft and nontender without detectable fluid wave.',
  M: 'Affect reactive. Maintains eye contact. Thought process organized.',
  N: 'Reduced sensation to monofilament over both forefeet. Skin intact.',
  O: 'Ambulatory without assistance. No lower extremity ulceration.',
  P: 'Mild resting tremor and bradykinesia. No dyskinesias observed.',
  R: 'No asterixis. Clear lung bases.',
  S: 'Normal S1 and S2. No gallop or dependent edema.',
  T: 'Normal bowel sounds. No guarding or focal tenderness.',
  Y: 'Strength 4/5 in the left arm and leg. Gait steady with cane.',
  X: 'Pedal pulses decreased. No tissue loss.',
}
const specialtyExam: Record<string, string> = {
  Cardiology: 'Regular rate at today’s visit. No carotid bruit. Extremities warm.',
  Pulmonology: 'Speaking in full sentences at rest. Air movement symmetric.',
  Endocrinology: 'No foot ulceration. Skin over the heels intact. Discussed daily inspection.',
  Nephrology: 'Stable weight. Lungs clear to the bases. No CVA tenderness.',
  Rheumatology: 'Mild hand stiffness with full passive range of motion. No warm joints.',
  'Behavioral health': 'Alert, engaged, speech normal in rate and volume. Thought process linear.',
  Hepatology: 'No jaundice, palpable ascites or asterixis.',
  Neurology: 'Alert, follows two-step commands. Speech fluent.',
  Ophthalmology: 'Pupils equal and reactive. Dilated examination and imaging completed.',
  Gastroenterology: 'Abdomen soft. No rebound tenderness or guarding.',
  'Physical medicine': 'Transfers independently. Ambulated in the hall using a cane.',
  'Vascular medicine': 'Lower limbs warm, no open wounds. Distal pulses reduced.',
}
const specialtyHistory: Record<string, [string, string]> = {
  Cardiology: [
    'Walks for 10–15 minutes at a time and stops for fatigue. No new chest discomfort or syncope. Home pressure log reviewed.',
    'Referred for review of exercise tolerance and repeat cardiovascular assessment. No chest pain at rest. Brought medication bottles today.',
  ],
  Pulmonology: [
    'Breathing tends to be harder on stairs than on level ground. No fever, purulent sputum or overnight symptoms. Reviewed use of respiratory equipment.',
    'Can manage light household tasks with rest breaks. No courses of prednisone or acute care visits since the last assessment.',
  ],
  Endocrinology: [
    'Checking glucose in the morning and before dinner on most days. No episode requiring assistance. Discussed meals and current prescriptions.',
    'Reports a variable meal schedule. Meter readings and pharmacy list reviewed. Has not needed help for low glucose.',
  ],
  Nephrology: [
    'No new dysuria or change in urine volume. Brought a list of supplements to check for renal dosing. No recent contrast exposure.',
    'Denies decreased urine output, nausea or flank pain. Has stopped over-the-counter anti-inflammatory medication. Reviewed interval chemistry results.',
  ],
  Rheumatology: [
    'Stiffness in both hands improves with movement. No new swollen joints. Reviewed tolerance of maintenance medication.',
    'Can make a fist but has difficulty opening jars on cold mornings. No new rash or fevers.',
  ],
  'Behavioral health': [
    'Describes reduced interest in usual hobbies and trouble staying asleep. Still seeing family regularly. Denies thoughts of self-harm.',
    'Mood varies through the week. Attending counseling and keeping a log of sleep and activity. No suicidal ideation reported.',
  ],
  Hepatology: [
    'Returns to discuss surveillance. Appetite stable and clothing fits as before. Denies black stools, vomiting blood or episodes of confusion.',
    'Family has not observed confusion or altered sleep pattern. No new abdominal swelling. Reviewed outside studies.',
  ],
  Neurology: [
    'Interval symptoms and functional impact reviewed in detail. Reports no recent injury. Family assists with medication refills.',
    'Patient returns with a symptom log. No falls since the last visit. Medication use and adverse effects reviewed.',
  ],
  Ophthalmology: [
    'Reading fine print has become more difficult. No new floaters, flashes or curtain over the vision. Prior retinal images reviewed.',
    'Returns for dilated examination. Notes some blur when reading the newspaper. No acute vision loss or eye pain.',
  ],
  Gastroenterology: [
    'One to two formed stools daily. No bleeding or nocturnal urgency. Outside endoscopy report reviewed.',
    'Reports stable appetite and weight. Has not needed a recent steroid course. No interval bloody stool or vomiting.',
  ],
  'Vascular medicine': [
    'Calf tightness occurs after several blocks and resolves with rest. No pain at night or new ulcer.',
    'Continues a daily walking program. Has noticed no color change or wounds on either foot.',
  ],
  'Physical medicine': [
    'Working on balance and endurance at home. Uses a cane outside. Reports no falls in the past month.',
    'Therapy is focused on transfers and longer walking distances. Denies new weakness or pain.',
  ],
  'Weight management': [
    'Reviewed the food diary and discussed barriers to regular meals. Has started walking after dinner with family.',
    'Returns for review of weight trend. Records meals on weekdays and has been working with a dietitian.',
  ],
  'Care management': [
    'Occasionally skips a meal when grocery funds run low. Requests information about transportation and nearby meal programs.',
    'Reports difficulty getting to the grocery store and covering food costs. Discussed available local services.',
  ],
}
const specialtyFollow: Record<string, string> = {
  Cardiology: 'Follow up in six months, sooner for worsening exertional symptoms or syncope.',
  Pulmonology: 'Return with updated symptoms and inhaler list in three months.',
  Endocrinology: 'Review glucose data and interval labs at next diabetes visit.',
  Nephrology: 'Repeat renal panel before follow-up. Bring a current list of all prescriptions.',
  Rheumatology: 'Continue safety monitoring. Return sooner for prolonged morning stiffness or swelling.',
  'Behavioral health': 'Continue counseling visits. Reassess symptoms in four weeks.',
  Hepatology: 'Continue surveillance. Results forwarded to the primary care team.',
  Neurology: 'Reinforced home safety. Telephone the clinic for changes before next visit.',
  Ophthalmology: 'Follow-up imaging arranged through the retina clinic.',
  Gastroenterology: 'Reviewed return precautions for bleeding and persistent abdominal pain.',
}
const line = (id: string, text: string): Line => ({ id, text })
function signature(d: Source, id: string) {
  return line(
    id,
    d.eligibility?.signed
      ? 'Electronically signed by ' + d.author + ' • ' + dateText(d.date) + ' at ' + d.encounter!.time + '.'
      : 'Draft saved by ' + d.author + ' • Signature pending. Not a final report.',
  )
}
const hours = ['11:42 AM', '4:17 PM', '3:26 PM', '10:54 AM', '5:09 PM', '2:35 PM', '12:12 PM']
const pick = (i: number) => hours[i % hours.length]
function priorVisit(c: Chart, d: Source, index: number, i: number) {
  const local = d.title === 'Consultation note' || d.title === 'Telephone follow-up'
  const area = local
    ? d.title === 'Telephone follow-up'
      ? 'Telephone'
      : !d.eligibility?.eligibleProvider
        ? 'Care coordination'
        : i === 16
          ? 'Community health'
          : 'Consultation'
    : d.title.replace(/ (review|consultation|follow-up)$/, '')
  const outside = d.kind === 'HIE' || d.date.slice(0, 4) !== c.lastVisit.slice(0, 4)
  const service =
    d.title === 'Telephone follow-up'
      ? 'Telephone call'
      : outside
        ? 'Consultation'
        : local
          ? 'Consultation'
          : 'Office Visit'
  if (!local) d.author = specialist[area] ?? d.author
  d.encounter = {
    specialty: area,
    location: local ? 'Ambulatory services' : (outside ? 'Eastside ' : 'Lakeside ') + area,
    service,
    time: pick(i + index),
  }
  const lead = 'visit-' + d.id + '-'
  const previous = d.sections
  const impression = previous[0].lines[0]
  const introductions: Record<number, string> = {
    12: 'Asked to review morning stiffness and changes in sleep. No fever or new injury. The patient brought recent mental health screening results.',
    16: 'Screening performed at today’s blood draw. The patient would like information about grocery delivery and additional help with food costs.',
    22: 'Met with the patient to review barriers to care. Discussed sleep, concentration and limited access to groceries. Patient agrees to follow up with the primary care team.',
    34: 'Reached patient by phone to review renal test results. Identity confirmed. No examination performed. Questions about kidney function were discussed.',
  }
  const intro = local
    ? introductions[i]
    : specialtyHistory[area]?.[(i + index) % 2] ||
      'Reviewed current symptoms and the referring clinician’s records with the patient.'
  const anchor = local ? d.title : area + ' follow-up'
  const header = [
    {
      title: 'Reason for visit',
      lines: [
        line(
          lead + 'reason',
          anchor + '. ' + (outside ? 'Outside records reviewed.' : 'Interval reassessment.'),
        ),
      ],
    },
    {
      title: local ? 'Interval history' : 'History of present illness',
      lines: [line(lead + 'interval', intro)],
    },
  ]
  const section = previous.find((s) => s.title === 'Assessment & plan')
  if (section && !local && !impression.text.includes(' — '))
    impression.excerpt = impression.text.split('. ')[0] + (impression.text.includes('. ') ? '.' : '')
  d.sections = [...header]
  if (d.eligibility?.faceToFace && !local && area !== 'Care management')
    d.sections.push({
      title: 'Focused examination',
      lines: [
        line(
          lead + 'exam',
          specialtyExam[area] ?? 'Alert, cooperative and in no acute distress. Functional status reviewed.',
        ),
      ],
    })
  d.sections.push(...previous, {
    title: 'Follow-up',
    lines: [
      line(
        lead + 'plan',
        specialtyFollow[area] ??
          'Plan discussed with the patient. Review response to treatment at the next visit.',
      ),
    ],
  })
  if (d.eligibility) d.sections.push({ title: 'Signature', lines: [signature(d, lead + 'signed')] })
  else
    d.sections.push({
      title: 'Source information',
      lines: [
        line(
          lead + 'source',
          'Outside report received through the regional exchange. Signature verification is not present in this extract.',
        ),
      ],
    })
}
function wellness(c: Chart, i: number, offset: number, annual: boolean): Source {
  let date = dayOffset(c.lastVisit, -offset)
  while ([0, 6].includes(new Date(date + 'T12:00Z').getUTCDay())) date = dayOffset(date, -1)
  const specialty = annual ? 'Primary care' : 'Family medicine'
  const visit: Source = {
    id: annual ? 'annual' : 'preventive',
    date,
    kind: 'Notes',
    author: c.provider,
    title: annual ? 'Preventive visit' : 'Medication follow-up',
    encounter: {
      time: pick(i + offset),
      specialty,
      service: annual ? 'Wellness visit' : 'Office Visit',
      location: c.clinic,
    },
    eligibility: {
      eligibleCpt: true,
      cpt: annual ? 'G0439' : '99213',
      signed: true,
      eligibleProvider: true,
      faceToFace: true,
    },
    sections: [],
  }
  const add = (title: string, text: string) =>
    visit.sections.push({ title, lines: [line(visit.id + '-' + visit.sections.length, text)] })
  if (annual) {
    add(
      'Reason for visit',
      'Subsequent Medicare annual wellness visit. Reviewed the self-assessment and updated the preventive care plan.',
    )
    add(
      'Functional assessment',
      [
        'Independent with meals and personal care. Uses a weekly organizer for medicines.',
        'Has help with grocery shopping. Manages personal care and appointments independently.',
        'Family helps with transportation. No difficulty managing the home medication schedule.',
      ][i % 3],
    )
    add(
      'Safety review',
      'Discussed lighting, handrails and removal of loose rugs. Reviewed how to reach the clinic after hours.',
    )
    add(
      'Preventive care plan',
      'Reviewed immunization record, vision and hearing checks. Provided a written schedule of preventive services. Advance care planning information offered.',
    )
  } else {
    add(
      'Chief complaint',
      ['Recheck after pharmacy change.', 'Medication list review.', 'Refills and care coordination.'][i % 3],
    )
    add(
      'History of present illness',
      [
        'Patient brought medication bottles from home. Two prescriptions still had labels from the prior pharmacy. No missed doses in the past week.',
        'Reviewed a printed list from the mail-order pharmacy. Has a weekly pillbox and reports no difficulty remembering the morning medications.',
        'Family requested a list of medications for the new home service. No recent changes to the daily routine. Brought a current list of supplements.',
      ][i % 3],
    )
    add('Examination', 'Conversant and comfortable at rest. No acute skin lesions or visible swelling.')
    add(
      'Assessment & plan',
      'Reconciled home medications with the dispensing record. Corrected duplicate entries, confirmed the pharmacy and printed a current medication list.',
    )
  }
  visit.sections.push({ title: 'Signature', lines: [signature(visit, visit.id + '-signed')] })
  return visit
}

function radiology(c: Chart, imaging: Source, i: number) {
  const old = imaging.sections.flatMap((s) => s.lines)
  old.forEach((l, j) => {
    const [name, ...details] = l.text.split(/\s{2,}/)
    const study = details.length ? name : 'Chest radiograph'
    const echo = study === 'Echocardiogram',
      eye = study.includes('OCT'),
      liver = study === 'Ultrasound'
    const type = echo
      ? 'Transthoracic echocardiogram'
      : eye
        ? 'Optical coherence tomography'
        : liver
          ? 'Liver ultrasound'
          : 'Chest radiograph, two views'
    const method = echo
      ? 'Two-dimensional study with color and spectral Doppler. Images adequate for interpretation.'
      : eye
        ? 'Macular cube scan. Signal strength adequate in the right eye.'
        : liver
          ? 'Real-time grayscale and color Doppler sonography of the right upper quadrant.'
          : 'Upright PA and lateral images of the chest.'
    const prior = echo
      ? 'No significant pericardial effusion. No hemodynamically significant valvular stenosis.'
      : eye
        ? 'Findings compared with the prior retinal study. No vitreous hemorrhage.'
        : liver
          ? 'Portal venous flow is hepatopetal. No biliary ductal dilatation.'
          : 'Cardiomediastinal contour reviewed. No pneumothorax.'
    if (details.length) l.text = details.join('. ') + '.'
    const ref = 'rad-' + j + '-'
    const doc = j ? { ...imaging, id: 'imaging-' + j, date: dayOffset(c.lastVisit, -24 - j * 5) } : imaging
    const outsideEcho = i === 9 && echo && j === 1
    if (outsideEcho) doc.date = dayOffset(c.lastVisit, -267)
    if (i === 11) doc.date = c.lastVisit
    doc.title = outsideEcho ? 'Outside echo summary' : type
    doc.author = echo ? 'Ravi Patel, MD' : eye ? 'Eleanor Cross, MD' : 'Inez Grant, MD'
    if (outsideEcho) {
      doc.author = 'Eastside Medical Center'
      doc.sections = [
        {
          title: 'Outside discharge summary',
          lines: [
            line(
              ref + 'type',
              'Prior study transcribed in discharge documentation. Original images and final report have been requested.',
            ),
          ],
        },
        { title: 'Reported impression', lines: [l] },
        {
          title: 'Reconciliation',
          lines: [
            line(
              ref + 'status',
              'The current echocardiogram differs from this entry. Cardiology is reviewing the outside results.',
            ),
          ],
        },
      ]
      c.documents.push(doc)
      return
    }
    doc.sections = [
      {
        title: 'Examination',
        lines: [line(ref + 'type', type + ' • Accession ' + c.year + '-' + (43078 + i * 4 + j))],
      },
      { title: 'Technique', lines: [line(ref + 'technique', method)] },
      { title: 'Findings', lines: [line(ref + 'findings', prior)] },
      { title: 'Impression', lines: [l] },
      {
        title: 'Report status',
        lines: [line(ref + 'sign', 'Final interpretation • ' + doc.author + ' • ' + dateText(doc.date))],
      },
    ]
    if (j) c.documents.push(doc)
  })
  for (const doc of c.documents.filter((d) => d.kind === 'Pathology')) {
    const lead = 'path-' + doc.id + '-'
    doc.title = 'Surgical pathology • Ileal biopsy'
    doc.sections.unshift(
      {
        title: 'Specimen',
        lines: [
          line(
            lead + 'spec',
            'Terminal ileum, endoscopic biopsy • Case SP-' + doc.date.slice(0, 4) + '-' + (3818 + i),
          ),
        ],
      },
      {
        title: 'Gross description',
        lines: [
          line(
            lead + 'gross',
            'Received in formalin, three soft tan fragments, 0.2 to 0.4 cm. Submitted entirely in cassette A1.',
          ),
        ],
      },
    )
    doc.sections.push(
      {
        title: 'Comment',
        lines: [
          line(
            lead + 'comment',
            'No dysplasia or malignancy identified in the submitted sample. The pattern of injury is nonspecific.',
          ),
        ],
      },
      {
        title: 'Report status',
        lines: [line(lead + 'signed', 'Final report • Cam Lee, MD • ' + dateText(doc.date))],
      },
    )
  }
}

function noteOfDay(
  c: Chart,
  i: number,
  active: string,
  allergy: string,
  vitals: NonNullable<Encounter['vitals']>,
) {
  const note = c.documents[0]
  const issue = active[0] || 'A'
  const here = (title: string) => note.sections.find((s) => s.title === title)!
  const yearAge = ageAt(c.dob, note.date)
  const name = c.sex === 'M' ? 'man' : 'woman'
  const cc = here('Chief complaint').lines[0]
  cc.text =
    i === 0
      ? 'Follow-up for type 2 diabetes and paroxysmal atrial fibrillation. Medication review.'
      : (complaints[issue] ?? 'Review of recent testing') + '.'
  const [hpi, ...details] = here('History of present illness').lines
  const first =
    i === 0
      ? yearAge +
        '-year-old woman with type 2 diabetes, paroxysmal atrial fibrillation and COPD here for routine follow-up.'
      : yearAge + '-year-old ' + name + ' returning to clinic. ' + intervals[i]
  hpi.text = first
  if (!i) {
    details[0].text = intervals[i] + ' Fasting glucose 160–200 mg/dL. No symptomatic lows.'
    details[1].text = 'Brief palpitations last week without syncope, chest pain or bleeding.'
    details[2].text = 'Breathing at baseline. No change in cough or sputum.'
    for (const [code, phrase] of [
      ['E11.65', 'type 2 diabetes'],
      ['I48.0', 'paroxysmal atrial fibrillation'],
      ['J44.9', 'COPD'],
    ]) {
      const f = c.findings.find((x) => x.code === code)!
      f.evidence.push(hpi.id)
      ;(hpi.mentions ??= []).push({ code, phrase })
    }
  }
  if (i === 0) {
    const hx = c.documents.find((x) => x.kind === 'History')!
    const item = hx.sections.find((s) => s.title === 'Reconciliation findings')!.lines[0]
    const signed = line(
      'weight-history',
      'Severe obesity resolved after sustained weight loss. Weight stable at this visit.',
    )
    here('History of present illness').lines.push(signed)
    const obesity = c.findings.find((f) => f.code === 'E66.01')!
    obesity.evidence = [signed.id, item.id, ...obesity.evidence.filter((id) => id !== item.id)]
    obesity.rationale =
      'The clinician documents that severe obesity has resolved. Check all eligible visits in the review year before proposing a deletion. BMI alone is insufficient.'
    const heart = c.findings.find((f) => f.code === 'I50.32')!
    const symptoms = line(
      'activity-change',
      'Breathing at baseline today. She brought an older cardiology medication list that includes furosemide. It is missing from her current pharmacy list. Will reconcile at follow-up.',
    )
    details[2].text = symptoms.text
    heart.evidence.splice(1, 0, details[2].id)
    heart.rationale =
      'The prior cardiology assessment and the medication discrepancy warrant review before the next visit. Neither establishes a current diagnosis.'
  }
  if (i === 14) {
    const grief = line(
      'mood-impression',
      'Mood symptoms began after a recent loss. My impression today is situational grief without a current major depressive episode.',
    )
    here('History of present illness').lines.push(grief)
    const mood = c.findings.find((f) => f.code === 'F33.1')!
    mood.evidence.splice(1, 0, grief.id)
    mood.rationale =
      'The history and assessment describe different clinical impressions for the same visit. Resolve the discrepancy with the treating clinician. A PHQ-9 score cannot establish a diagnosis.'
  }
  if (i === 9)
    details[1].text =
      'He recalls being told of a low ejection fraction elsewhere. Outside records and current echo reviewed together.'
  const sections: Section[] = [here('Chief complaint'), here('History of present illness')]
  const exam = here('Physical examination')
  exam.title = 'Exam'
  const focused = [...new Set([...active].map((k) => focusedExam[k]).filter(Boolean))]
  exam.lines[0].text =
    i === 0
      ? 'Comfortable, speaking in full sentences. Heart regular at 66, no murmur. Mildly diminished air entry without wheeze. No edema. Feet warm, skin intact.'
      : (active.includes('G') ? 'Alert, sitting upright. ' : 'Alert and conversant. ') +
        focused.slice(0, 3).join(' ')
  const ap = here('Assessment & plan')
  for (const l of ap.lines) {
    const token = [...active].find((k) => l.text.startsWith(catalog[k].name + ' — '))
    if (!token) continue
    if ((i % 3 !== 0 || token === 'C') && alternate[token]) l.text = studyText(alternate[token], i)
    if (token === 'D' && i === 0)
      l.text =
        'Type 2 diabetes with hyperglycemia — A1c 8.7%, up from 8.4% in September. Reviewed glucose log and pen technique. Adjusted basal insulin. Repeat A1c in three months.'
    if (token === 'A' && i === 0)
      l.text =
        'Paroxysmal atrial fibrillation — Rate controlled. Continue apixaban and metoprolol. Discussed bleeding precautions and cardiology follow-up.'
    if (token === 'M' && i === 0)
      l.text =
        'Major depressive disorder, recurrent, moderate — PHQ-9 score 14. No thoughts of self-harm. Continue sertraline and counseling. Recheck in four weeks.'
    if (token === 'U' && i === 0)
      l.text =
        'Food insecurity — Reports running short of groceries at month end. Referred to social work for meal assistance.'
    if (i === 9 && token === 'S')
      l.text =
        'Chronic systolic heart failure — Outside summary lists HFrEF, but the treating cardiologist questioned this diagnosis. Requested original imaging before making a change to treatment.'
    const parts = l.text.split(' — ')[1]
    if (parts) {
      // Preserve context when highlighting the assessment, including treatment and follow-up.
      l.excerpt = parts
    }
  }
  const objective = here('Objective')
  objective.title = 'Vital signs'
  const follow = here('Follow-up')
  if (active.includes('G'))
    follow.lines[0].text =
      'Transferred to the emergency department. Follow up with primary care after discharge.'
  else if (c.nextVisit)
    follow.lines[0].text =
      'Return ' + dateText(c.nextVisit) + '. Bring current medication list and interval results.'
  note.encounter = {
    specialty: 'Primary care',
    service: 'Office Visit',
    location: c.clinic,
    time: pick(i),
    vitals,
  }
  const sig = here('Signature')
  sig.lines = [signature(note, sig.lines[0].id)]
  const social = [
    'Lives with spouse. Independent with household activities. No current tobacco use.',
    'Family helps with transportation. Former smoker. No alcohol in the past year.',
    'Lives independently. Walks most mornings. No current alcohol or tobacco use.',
    'Family assists with weekly pill organizer. No current smoking. No recreational drug use.',
  ][i % 4]
  const clinicalHistory = c.documents.find((d) => d.kind === 'History')!
  clinicalHistory.sections.push(
    {
      title: 'Surgical & family history',
      lines: [
        line(
          'fhx',
          i % 2
            ? 'Father with hypertension. No known family history of early myocardial infarction.'
            : 'Mother with hypertension. Family history otherwise noncontributory.',
        ),
      ],
    },
    { title: 'Social history', lines: [line('soc', social)] },
    { title: 'Drug allergies', lines: [line('allergy-hx', allergy)] },
  )
  note.sections = [
    ...sections,
    exam,
    ap,
    follow,
    {
      title: 'Additional history',
      lines: [line('clinical-social', social), line('clinical-allergy', allergy)],
    },
    objective,
    sig,
  ]
}

export function completeRecord(c: Chart, i: number, groups: string[], vitalsText: string) {
  const [note, lab, claims, , , , imaging] = c.documents
  const active = groups[0] + groups[2]
  const readings = measures(c, i, active, vitalsText)
  const allergy = pharmacy(c, i, active)
  resultHistory(c, i, active, lab)
  claimsTable(c, claims)
  radiology(c, imaging, i)
  if (i === 9) {
    const finding = c.findings.find((f) => f.code === 'I50.22')!
    finding.supported = false
    const currentEcho = c.documents
      .find((d) => d.kind === 'Imaging' && d.title === 'Transthoracic echocardiogram')!
      .sections.find((s) => s.title === 'Impression')!.lines[0]
    finding.evidence.splice(2, 0, currentEcho.id)
    const activeList = c.documents
      .find((d) => d.kind === 'History')!
      .sections.find((s) => s.title === 'Active problems')!
    const disputed = activeList.lines.find((l) => l.text.includes(finding.code))!
    activeList.lines = activeList.lines.filter((l) => l !== disputed)
    c.documents
      .find((d) => d.kind === 'History')!
      .sections.push({ title: 'Outside problem to verify', lines: [disputed] })
    finding.suggestion = 'Disagree'
    finding.rationale =
      'The outside problem and the treating cardiologist disagree on ventricular function. Request clarification before considering any claim change.'
  }
  const primary = groups[0] + ([12, 16, 22, 34].includes(i) ? '' : i === 10 ? '' : groups[2])
  noteOfDay(c, i, primary, allergy, readings)
  for (const [j, d] of c.documents.entries())
    if (d !== note && (d.kind === 'Notes' || d.kind === 'HIE')) priorVisit(c, d, j, i)
  c.documents.push(wellness(c, i, 163 + (i % 29), true), wellness(c, i, 365 + 45 + (i % 71), false))
  return c
}
