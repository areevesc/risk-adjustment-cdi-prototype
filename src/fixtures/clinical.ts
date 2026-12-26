// These authored clinical fragments are synthetic. Each one contains both useful
// evidence and a separate counterexample for an unsupported claim scenario.
export type Clinical = {
  code: string
  name: string
  concern: string
  evaluation: string
  plan: string
  specialty: string
  prior: string
  test: string
  contradiction: string
  medication?: string
  program?: 'Social needs' | 'Quality exclusion'
  acute?: boolean
}
export const catalog: Record<string, Clinical> = {
  F: {
    code: 'E11.40',
    name: 'Type 2 diabetes with unspecified neuropathy',
    concern: 'Reports longstanding reduced sensation.',
    evaluation: 'Type 2 diabetes with neuropathy under review.',
    plan: 'Discussed foot care.',
    specialty: 'Endocrinology',
    prior: 'Diabetic neuropathy reported.',
    test: 'Foot exam   Reduced sensation',
    contradiction:
      'An unspecified neuropathy claim duplicates a more specific diabetic polyneuropathy assessment elsewhere in the record.',
  },
  D: {
    code: 'E11.65',
    name: 'Type 2 diabetes with hyperglycemia',
    concern: 'Fasting glucose has ranged from {glucoseLow} to {glucoseHigh} mg/dL. No symptomatic lows.',
    evaluation: 'A1c remains above the individualized goal at {a1c}%.',
    plan: 'Reviewed the home log and adjusted basal insulin. Repeat A1c in three months.',
    specialty: 'Endocrinology',
    prior:
      'Type 2 diabetes with persistent hyperglycemia. Glucose diary reviewed and insulin regimen adjusted.',
    test: 'Hemoglobin A1c   {a1c}%   High   Reference 4.0–5.6%',
    contradiction:
      'The encounter describes glucose screening only. The external problem list has no verified diabetes diagnosis.',
    medication: 'Insulin glargine · nightly, dose per home log',
  },
  A: {
    code: 'I48.0',
    name: 'Paroxysmal atrial fibrillation',
    concern: 'A brief episode of palpitations resolved spontaneously. No presyncope or bleeding.',
    evaluation: 'Paroxysmal atrial fibrillation remains controlled on the current regimen.',
    plan: 'Continue anticoagulation. Reviewed bleeding precautions and cardiology follow-up.',
    specialty: 'Cardiology',
    prior: 'Paroxysmal atrial fibrillation documented on ambulatory monitoring. Stroke prevention discussed.',
    test: 'Ambulatory ECG   Intermittent atrial fibrillation, 2% burden',
    contradiction:
      'Monitor interpretation shows isolated premature atrial contractions. Atrial fibrillation was ruled out by cardiology.',
    medication: 'Apixaban · oral, twice daily',
  },
  C: {
    code: 'J44.9',
    name: 'Chronic obstructive pulmonary disease',
    concern: 'Exertional breathlessness is unchanged. No increase in sputum or recent steroid use.',
    evaluation: 'COPD is stable without an acute exacerbation.',
    plan: 'Reviewed inhaler technique. Continue the daily long-acting bronchodilator and rescue inhaler as needed.',
    specialty: 'Pulmonology',
    prior: 'COPD confirmed on spirometry. Started maintenance inhaler after review of symptom burden.',
    test: 'Spirometry   Post-bronchodilator FEV₁/FVC {ratio}   Persistent obstruction',
    contradiction:
      'Prior cough resolved after the infection. Pulmonary consultation explicitly found no evidence of COPD.',
    medication: 'Tiotropium · inhaled once daily',
  },
  W: {
    code: 'J96.11',
    name: 'Chronic respiratory failure with hypoxia',
    concern: 'Uses prescribed oxygen with activity. No recent change in flow requirement.',
    evaluation: 'Chronic hypoxemic respiratory failure remains at baseline.',
    plan: 'Continue home oxygen at the pulmonary clinic settings. Reassess saturation with exertion next visit.',
    specialty: 'Pulmonology',
    prior: 'Persistent hypoxemia with chronic respiratory failure. Home oxygen recertified.',
    test: 'Walk study   SpO₂ 86% on room air with activity, 94% on prescribed oxygen',
    contradiction:
      'Transient hypoxia during surgery resolved before discharge. No documentation of ongoing respiratory failure.',
    medication: 'Supplemental oxygen · with exertion',
  },
  H: {
    code: 'I50.32',
    name: 'Chronic diastolic heart failure',
    concern: 'Weight is steady without orthopnea, new edema or a decline in walking distance.',
    evaluation: 'Chronic HFpEF is clinically compensated. Volume status reviewed today.',
    plan: 'Continue the current diuretic. Monitor morning weights and repeat the metabolic panel.',
    specialty: 'Cardiology',
    prior:
      'Chronic diastolic heart failure, euvolemic at this visit. Continue loop diuretic and daily weights.',
    test: 'Echocardiogram   LVEF 58%   Grade II diastolic dysfunction',
    contradiction:
      'Cardiology attributed prior ankle edema to venous insufficiency and documented no clinical heart failure.',
    medication: 'Furosemide · oral, each morning',
  },
  S: {
    code: 'I50.22',
    name: 'Chronic systolic heart failure',
    concern: 'Home weight log is stable. No recent orthopnea, chest pressure or syncope.',
    evaluation: 'Chronic systolic heart failure remains compensated with an EF of {ef}%.',
    plan: 'Maintain guideline-directed therapy. Repeat renal indices and review the echocardiogram with cardiology.',
    specialty: 'Cardiology',
    prior: 'Chronic HFrEF. Reviewed sodium restriction and titrated beta blocker.',
    test: 'Echocardiogram   LVEF {ef}%   Diffuse left ventricular hypokinesis',
    contradiction:
      'Remote low ejection fraction was transient. Specialist notes state no current systolic heart failure.',
    medication: 'Carvedilol · oral, twice daily',
  },
  G: {
    code: 'I50.33',
    name: 'Acute on chronic diastolic heart failure',
    concern: 'Reports more orthopnea and increased weight over four days.',
    evaluation: 'Acute decompensation of chronic diastolic heart failure with new congestion on exam.',
    plan: 'Arranged immediate hospital evaluation. Reviewed the transfer plan with the receiving clinician.',
    specialty: 'Cardiology',
    prior: 'Acute volume overload with elevated filling pressures. Evaluated in the emergency department.',
    test: 'Chest radiograph   Interstitial edema and small bilateral pleural effusions',
    contradiction:
      'The acute episode occurred last year. Current documentation describes stable symptoms without decompensation.',
    acute: true,
  },
  K: {
    code: 'N18.32',
    name: 'Chronic kidney disease, stage 3b',
    concern: 'No reduction in urine output. Avoiding over-the-counter anti-inflammatory drugs.',
    evaluation: 'CKD stage 3b remains stable with eGFR {gfr3}, compared with {previousGfr3} three months ago.',
    plan: 'Reviewed renal dosing and nephrotoxin avoidance. Repeat renal panel in three months.',
    specialty: 'Nephrology',
    prior: 'Chronic kidney disease stage 3b. Discussed renal medication dosing and follow-up studies.',
    test: 'Estimated GFR   {gfr3} mL/min/1.73 m²   Low   Reference ≥60',
    contradiction:
      'The temporary fall in filtration was documented as resolved acute kidney injury. The clinician did not diagnose CKD.',
  },
  R: {
    code: 'N18.4',
    name: 'Chronic kidney disease, stage 4',
    concern: 'Followed by nephrology. Appetite remains stable without new nausea or pruritus.',
    evaluation: 'Stage 4 CKD is stable at an estimated GFR of {gfr4}.',
    plan: 'Continue nephrology follow-up. Reviewed medication dosing and the renal dietitian referral.',
    specialty: 'Nephrology',
    prior: 'Stage 4 chronic kidney disease. Renal replacement planning discussed with patient and family.',
    test: 'Estimated GFR   {gfr4} mL/min/1.73 m²   Low   Reference ≥60',
    contradiction:
      'Acute decline in eGFR resolved after rehydration. Stage 4 kidney disease is absent from the treating provider assessment.',
  },
  B: {
    code: 'E11.22',
    name: 'Type 2 diabetes with diabetic chronic kidney disease',
    concern: 'Glucose log reviewed. No recent symptomatic hypoglycemia.',
    evaluation: 'Type 2 diabetes with diabetic chronic kidney disease. Renal trend reviewed with the patient.',
    plan: 'Continue the current regimen and coordinate renal monitoring with nephrology.',
    specialty: 'Endocrinology',
    prior: 'Diabetic kidney disease with albuminuria. Glycemic goals and kidney protection reviewed.',
    test: 'Urine albumin/creatinine   96 mg/g   High   Reference <30',
    contradiction:
      'The clinician explicitly attributes kidney disease to a congenital abnormality unrelated to diabetes.',
    medication: 'Linagliptin · oral, once daily',
  },
  N: {
    code: 'E11.42',
    name: 'Type 2 diabetes with polyneuropathy',
    concern: 'Reports symmetric burning discomfort in both feet. No open wounds.',
    evaluation: 'Diabetic polyneuropathy in type 2 diabetes. Reduced monofilament sensation bilaterally.',
    plan: 'Continue foot surveillance, inspect shoes daily and arrange podiatry follow-up.',
    specialty: 'Neurology',
    prior: 'Symmetric diabetic polyneuropathy secondary to type 2 diabetes. Protective foot care reviewed.',
    test: 'Monofilament test   Reduced sensation at 4 of 10 sites on each foot',
    contradiction:
      'The specialist attributed paresthesia to nerve compression, documenting no diabetic polyneuropathy.',
  },
  X: {
    code: 'E11.51',
    name: 'Type 2 diabetes with peripheral angiopathy without gangrene',
    concern: 'Leg discomfort with longer walks is unchanged. No rest pain or tissue loss.',
    evaluation:
      'Peripheral angiopathy related to type 2 diabetes, without gangrene. Pulses diminished distally.',
    plan: 'Continue walking program and vascular follow-up. Reviewed daily skin checks.',
    specialty: 'Vascular medicine',
    prior: 'Diabetes with peripheral angiopathy. Reviewed the arterial study and walking plan.',
    test: 'Ankle-brachial index   Right 0.76   Left 0.81',
    contradiction: 'Vascular study was normal. Treating clinician documented no peripheral arterial disease.',
  },
  I: {
    code: 'E11.311',
    name: 'Type 2 diabetes with retinopathy and macular edema',
    concern: 'Vision remains blurred despite new corrective lenses.',
    evaluation: 'Diabetic retinopathy with macular edema in type 2 diabetes. Retinal imaging reviewed.',
    plan: 'Continue retinal specialist care. Confirmed the next injection appointment.',
    specialty: 'Ophthalmology',
    prior: 'Diabetic retinopathy and macular edema. Reviewed treatment response and arranged serial OCT.',
    test: 'Retinal OCT   Intraretinal fluid with central retinal thickening',
    contradiction:
      'Ophthalmology documented cataract as the cause of blurred vision. No retinopathy or edema seen.',
  },
  O: {
    code: 'E66.01',
    name: 'Severe obesity due to excess calories',
    concern: 'Discussed meal planning and recent changes to daily activity.',
    evaluation: 'Severe obesity due to excess calories with BMI {bmi}. Weight trend reviewed.',
    plan: 'Agreed on attainable nutrition goals and placed a dietitian referral.',
    specialty: 'Weight management',
    prior:
      'Morbid obesity attributed to excess energy intake. Patient enrolled in a structured nutrition program.',
    test: 'BMI   {bmi} kg/m²   Weight management clinic measurement',
    contradiction:
      'History of severe obesity. Following sustained weight loss, severe obesity has resolved. BMI today is 26.1 kg/m².',
  },
  M: {
    code: 'F33.1',
    name: 'Major depressive disorder, recurrent, moderate',
    concern: 'Sleep and motivation have improved, though concentration remains difficult.',
    evaluation:
      'Recurrent major depressive disorder, moderate. PHQ-9 score {phq} with no thoughts of self-harm.',
    plan: 'Continue sertraline and counseling. Mood and tolerability will be reviewed in four weeks.',
    specialty: 'Behavioral health',
    prior:
      'Recurrent major depressive disorder, moderate severity. Counseling initiated and treatment response reviewed.',
    test: 'PHQ-9   Total {phq} of 27   Item 9 score 0',
    contradiction: 'The clinician documented situational grief and no major depressive episode.',
    medication: 'Sertraline · oral, once daily',
  },
  J: {
    code: 'M06.9',
    name: 'Rheumatoid arthritis',
    concern: 'Morning hand stiffness lasts about twenty minutes. No new joint swelling.',
    evaluation: 'Rheumatoid arthritis with stable joint symptoms. Reviewed rheumatology monitoring.',
    plan: 'Maintain rheumatology follow-up and safety laboratory monitoring.',
    specialty: 'Rheumatology',
    prior: 'Rheumatoid arthritis with low disease activity. Reviewed maintenance treatment and monitoring.',
    test: 'C-reactive protein   4.2 mg/L   Reference <8',
    contradiction:
      'Hand films and specialist evaluation favor osteoarthritis. Rheumatoid arthritis explicitly excluded.',
  },
  E: {
    code: 'G40.909',
    name: 'Epilepsy, not intractable, without status epilepticus',
    concern: 'No interval seizures or medication intolerance reported.',
    evaluation: 'Epilepsy, controlled on monotherapy. No status epilepticus or refractory symptoms.',
    plan: 'Continue levetiracetam and follow neurology precautions.',
    specialty: 'Neurology',
    prior: 'Epilepsy well controlled on current regimen. Renewed antiseizure medication.',
    test: 'EEG   Occasional interictal temporal sharp waves',
    contradiction: 'Neurology described a single provoked seizure without an underlying epilepsy diagnosis.',
    medication: 'Levetiracetam · oral, twice daily',
  },
  L: {
    code: 'K74.60',
    name: 'Cirrhosis of the liver',
    concern: 'No abdominal distension or recent confusion. Surveillance visit is scheduled.',
    evaluation: 'Compensated cirrhosis. Liver panel and surveillance imaging reviewed.',
    plan: 'Continue hepatology follow-up and repeat liver ultrasound at the recommended interval.',
    specialty: 'Hepatology',
    prior: 'Compensated cirrhosis without ascites. Surveillance imaging ordered.',
    test: 'Ultrasound   Nodular liver contour with no focal mass',
    contradiction: 'Specialist documented fatty liver without cirrhosis after reviewing elastography.',
  },
  P: {
    code: 'G20.A1',
    name: 'Parkinson’s disease without dyskinesia or motor fluctuations',
    concern: 'Tremor is controlled without wearing-off symptoms or recent falls.',
    evaluation: 'Parkinson’s disease without dyskinesia or motor fluctuations. Gait is stable.',
    plan: 'Continue carbidopa-levodopa. Reinforced physical therapy and fall precautions.',
    specialty: 'Neurology',
    prior: 'Parkinson’s disease, motor symptoms responsive to therapy. Home safety reviewed.',
    test: 'Movement exam   Mild resting tremor and bradykinesia',
    contradiction: 'Neurology documented essential tremor and no parkinsonism.',
    medication: 'Carbidopa-levodopa · oral, three times daily',
  },
  T: {
    code: 'K50.90',
    name: 'Crohn’s disease without complications',
    concern: 'No bleeding, abdominal pain or recent corticosteroid use.',
    evaluation: 'Crohn’s disease in clinical remission on maintenance therapy.',
    plan: 'Reviewed surveillance schedule with gastroenterology. Continue maintenance treatment.',
    specialty: 'Gastroenterology',
    prior: 'Crohn’s disease, stable without fistula or obstruction. Maintenance regimen continued.',
    test: 'Fecal calprotectin   38 µg/g   Reference <50',
    contradiction:
      'Colonoscopy and gastroenterology notes describe self-limited colitis with no chronic inflammatory bowel disease.',
  },
  Y: {
    code: 'I69.354',
    name: 'Left nondominant hemiparesis following cerebral infarction',
    concern: 'Residual left-sided weakness is stable. Uses a cane outside the home.',
    evaluation: 'Persistent left nondominant hemiparesis after ischemic stroke. Strength and gait reassessed.',
    plan: 'Renewed physical therapy and reviewed fall prevention at home.',
    specialty: 'Physical medicine',
    prior:
      'Residual hemiparesis of the left nondominant side following cerebral infarction. Continue rehabilitation.',
    test: 'Strength assessment   Left arm 4/5, left leg 4/5',
    contradiction: 'Prior weakness resolved. Neurology documented no residual motor deficits after stroke.',
  },
  V: {
    code: 'H35.3211',
    name: 'Exudative age-related macular degeneration with active neovascularization, right eye',
    concern: 'Reports persistent distortion of central vision on the right.',
    evaluation: 'Right exudative age-related macular degeneration with active choroidal neovascularization.',
    plan: 'Reviewed the retinal report. Follow up with ophthalmology for continued intravitreal treatment.',
    specialty: 'Ophthalmology',
    prior: 'Right exudative AMD with active neovascularization. Intravitreal treatment continued.',
    test: 'Right eye OCT   Subretinal fluid with pigment epithelial detachment',
    contradiction: 'Retinal exam identified only nonexudative changes without active neovascularization.',
  },
  U: {
    code: 'Z59.41',
    name: 'Food insecurity',
    concern: 'Reports running short of groceries before the end of each month.',
    evaluation: 'Food insecurity identified during screening and discussed today.',
    plan: 'Connected with social work and supplied local nutrition assistance contacts.',
    specialty: 'Care management',
    prior: 'Food insecurity. Benefits navigator consulted to assist with meals.',
    test: 'Social needs screen   Food supply concern reported',
    contradiction: 'Patient reports consistent access to food and declined further assistance.',
    program: 'Social needs',
  },
  Q: {
    code: 'Z51.5',
    name: 'Encounter for palliative care',
    concern: 'Family participated in goals-of-care planning.',
    evaluation: 'Palliative care consultation for symptom burden and goals of care completed today.',
    plan: 'Coordinated follow-up with the supportive care team.',
    specialty: 'Palliative care',
    prior: 'Palliative care consultation. Reviewed care preferences and symptom management.',
    test: 'Care preferences   Advance directive reviewed with patient',
    contradiction: 'Palliative referral was considered but no palliative care visit took place.',
    program: 'Quality exclusion',
  },
}
