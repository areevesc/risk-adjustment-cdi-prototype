// Synthetic examples demonstrating the two external adapters. No patient data.
export const mockExample = {
  id: 'patient-aster-training',
  firstName: 'Elaine',
  lastName: 'Chapman',
  initials: 'EC',
  gender: 'Female',
  age: 75,
  dob: '1951-01-14',
  mrn: '28567391',
  provider: 'Robin Mack, MD',
  scenarioId: 'practice-01',
  scenarioName: 'Chronic care coordination',
  problems: [
    {
      id: 'pr-1',
      diagnosis: 'Chronic diastolic heart failure',
      code: 'I50.32',
      status: 'Chronic',
      dateAdded: '2025-09-17',
      isHCC: true,
    },
    {
      id: 'pr-2',
      diagnosis: 'Hypertension',
      code: 'I10',
      status: 'Active',
      dateAdded: '2025-01-02',
      isHCC: false,
    },
  ],
  encounters: [
    {
      id: 'enc-1',
      date: '2026-12-02',
      type: 'Follow-up visit',
      provider: 'Robin Mack, MD',
      quality: 'fair',
      chiefComplaint: 'Follow-up after a change of primary care practice.',
      hpi: 'Patient recently transferred care. Outside cardiology notes are pending. No new concerns today.',
      reviewOfSystems: ['No shortness of breath at rest.'],
      physicalExam: [{ system: 'Cardiac', text: 'Normal rate. No pedal edema.' }],
      vitals: {
        id: 'v-1',
        date: '2026-12-02',
        systolic: 128,
        diastolic: 76,
        heartRate: 75,
        temperature: 98.3,
        weight: 160,
        height: 66,
        bmi: 25.8,
        oxygenSaturation: 98,
      },
      assessmentPlan: [
        {
          id: 'ap-1',
          problem: 'Hypertension',
          code: 'I10',
          detail: 'Blood pressure at goal. Continue current regimen. Obtain prior records.',
        },
      ],
      signatureTime: '11:45 AM',
      billingCode: '99213',
      contradictions: [],
    },
  ],
  medications: [
    {
      id: 'med-1',
      name: 'Lisinopril',
      dose: '5 mg',
      frequency: 'daily',
      route: 'oral',
      prescriber: 'Robin Mack, MD',
    },
  ],
  labs: [
    {
      id: 'lab-1',
      date: '2026-12-02',
      name: 'Chemistry',
      results: [
        {
          id: 'lab-row-1',
          component: 'Potassium',
          value: '4.1',
          unit: 'mmol/L',
          referenceRange: '3.5-5.1',
          flag: 'normal',
        },
      ],
    },
  ],
  imaging: [],
  vitals: [
    {
      id: 'v-1',
      date: '2026-12-02',
      systolic: 128,
      diastolic: 76,
      heartRate: 75,
      temperature: 98.3,
      weight: 160,
      height: 66,
      bmi: 25.8,
      oxygenSaturation: 98,
    },
  ],
  pastMedicalHistory: ['Cardiology evaluation in 2025. Records requested.'],
}
export const fhirExample = {
  resourceType: 'Bundle',
  type: 'collection',
  id: 'demo-intake',
  meta: {
    security: [
      {
        system: 'http://terminology.hl7.org/CodeSystem/v3-ActReason',
        code: 'HTEST',
        display: 'test health data',
      },
    ],
  },
  entry: [
    {
      resource: {
        resourceType: 'Patient',
        id: 'sample-mb-019',
        name: [{ family: 'Reyes', given: ['Lucas'] }],
        gender: 'male',
        birthDate: '1955-08-09',
      },
    },
    {
      resource: {
        resourceType: 'Encounter',
        id: 'visit-2026',
        subject: { reference: 'Patient/sample-mb-019' },
        status: 'finished',
        class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB' },
        period: { start: '2026-11-14', end: '2026-11-14' },
        serviceProvider: { display: 'Hillview Primary Care' },
        participant: [{ individual: { display: 'Rae Jenkins, DO' } }],
        reasonCode: [{ text: 'New patient visit. Review outside records.' }],
      },
    },
    {
      resource: {
        resourceType: 'Condition',
        id: 'condition-1',
        subject: { reference: 'Patient/sample-mb-019' },
        recordedDate: '2025-10-06',
        clinicalStatus: {
          coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }],
        },
        verificationStatus: {
          coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status', code: 'confirmed' }],
        },
        code: {
          coding: [
            {
              system: 'http://hl7.org/fhir/sid/icd-10-cm',
              code: 'J44.9',
              display: 'Chronic obstructive pulmonary disease, unspecified',
            },
          ],
        },
        note: [{ text: 'Outside pulmonology record. Prescribed a maintenance inhaler.' }],
      },
    },
    {
      resource: {
        resourceType: 'Observation',
        id: 'result-1',
        subject: { reference: 'Patient/sample-mb-019' },
        status: 'final',
        code: { text: 'Oxygen saturation' },
        effectiveDateTime: '2026-11-14',
        valueQuantity: { value: 97, unit: '%' },
      },
    },
    {
      resource: {
        resourceType: 'Appointment',
        id: 'visit-2',
        status: 'booked',
        start: '2026-12-30T15:00:00Z',
        end: '2026-12-30T15:30:00Z',
        participant: [{ actor: { reference: 'Patient/sample-mb-019' }, status: 'accepted' }],
      },
    },
  ],
}
