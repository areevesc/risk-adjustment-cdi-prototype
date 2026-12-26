# Intake, exports and privacy

Aster is a closed synthetic-data demonstration. File checks reject incompatible inputs, but they cannot detect all personal data. Never use patient records, real identifiers, screenshots of a live chart or keys to an external service.

## Test chart intake

Choose a manager or administrator. In **Data imports**, select the example format and choose **Try sample**. You can also use **Download** to inspect or modify the example and import the JSON file yourself. Confirm the preview to commit the entire file. A conflict rejects the whole import.

The two external adapters support selected fields and a conservative list of chronic diagnoses in the training catalog. Neither adapter infers eligibility, MEAT, diagnoses from free text or the presence of a payer claim. Recognized historical codes enter prospective review. Imported encounters without verified flags stay unverified. The chart displays supported results in labeled rows. Supply a reconciled Aster packet for claim workflows.

| Format             | Accepted input                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aster chart packet | JSON with format set to aster-cdi/1, synthetic set to true and an array named charts. See the downloaded packet, src/domain/types.ts and src/domain/validation.ts for the contract.                                                                                                                                                                                                                           |
| Mock EMR           | One serialized Patient from [Mock EMR Risk Adjustment](https://github.com/areevesc/Mock-EMR-Risk-Adjustment). Use the generated object including scenarioId, scenarioName, problem list, encounters, medication list, labs, vital signs, imaging and history. The generator's printable worksheet is not a JSON export.                                                                                       |
| FHIR R4 subset     | A collection Bundle tagged HTEST under meta.security using the v3-ActReason system. Include one Patient, at least one finished Encounter for 2026 and a recognized, active, confirmed ICD-10-CM Condition with recordedDate. Reference the same Patient by relative ID throughout. Observation and booked Appointment entries are optional. The demo supports no other resource types or reference retrieval. |
| Schedule           | UTF-8 CSV with the two columns memberId and date. One matching CY 2026 member per row, no duplicates. Dates use YYYY-MM-DD, December 27, 2026 through December 31, 2027. Download the template for sample IDs.                                                                                                                                                                                                |
| Simulated feed     | Replay 12 curated cases one by one or on a timer while the feed panel is open. The feed shares the same duplicate checks and limit as chart files.                                                                                                                                                                                                                                                            |

To export a synthetic Patient object from a developer copy of the legacy Mock EMR, attach the following function to a download button in the component that holds the generated patient. The separate generator repository is unchanged.

```ts
function downloadSyntheticPatient(patient: Patient) {
  const file = new Blob([JSON.stringify(patient, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'mock-emr-training.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}
```

Chart files are limited to 1 MB, 12 records per packet and 60 additional records per workspace. The shared state has a separate serialized size limit of 1.6 MB. Large documents can reach it earlier. Schedules accept up to 200 rows and 100 KB. The census and age constraints apply to external records too. A generator case under age 65 or outside the review calendar will be rejected.

### Source linkage

- Each chart requires a unique ID and a unique member-year pair. Use unique document IDs, finding IDs and line IDs within the chart.
- Link each finding to evidence by line ID. Supply the exact note or result, author, service date and structured eligibility flags. The demo relies on those declarations. The downloadable example includes encounter metadata, note sections and dated clinical tables. Unsupported or inconsistent data must be corrected before the packet can be imported.
- Validated claims require an eligible claim in the same year and an eligible, signed encounter on the same date. There must be no claim object on a proposed addition or a CDI recapture finding.
- Use the social-needs or quality-exclusion program marker only for a non-payment code. Unknown diagnosis codes cannot enter payment staging.
- In the individual demo, application data stays in the browser. The Sites team workflow stores confirmed imports, notes, actions and tasks in the team database. All authorized members of the team may see the synthetic records. Clearing browser storage does not delete server data.

## Files leaving the demo

Review worksheets, activity and statistics reports, exception lists, follow-up lists and audit lists are CSV downloads. Files are escaped for spreadsheet use. Additions and deletions use separate illustrative layouts. The demonstration uses sample plan names. No payer has validated or endorsed a layout.

| Layout   | Delimiter | Service dates | Diagnosis |
| -------- | --------- | ------------- | --------- |
| Demo A   | Pipe      | YYYYMMDD      | Undotted  |
| Demo B   | Comma     | YYYYMMDD      | Undotted  |
| Demo C   | Pipe      | YYYY-MM-DD    | Dotted    |
| Standard | Comma     | YYYY-MM-DD    | Dotted    |

Every staging record includes DEMO_ONLY. The alternate submission method (ASM) example, chart review record (CRR) deletion list and supplemental non-payment list are split by payer. A unique member review, finding and completion timestamp identify each staged line. The same line cannot enter multiple batches. Batch history can reproduce the file. Nothing posts to a clearinghouse, payer or CMS.

An actual linked deletion would require the payer's confirmed encounter reference and complete transaction requirements. A demo claim ID cannot substitute for an accepted encounter identifier. See the [CMS Encounter Data Submission and Processing Guide](https://www.csscoperations.com/internet/csscw3_files.nsf/F2/ED_Submission_Processing_Guide_20221130_v5.1.pdf/%24FILE/ED_Submission_Processing_Guide_20221130_v5.1.pdf#page=21).

## Before considering operational use

1. Establish the applicable privacy and security requirements with organizational compliance, security and legal teams. Verify permitted use, contracts and any required business associate agreements for every system involved.
2. Use an approved deployment with institutional identity, access provisioning, chart-level authorization, tenant separation, encryption, retention, audit-log protection, backup and incident procedures. Remove demo profiles, reset controls and all synthetic fixture logic from a production environment.
3. Validate eligibility, attribution, dates, codes, source integrity and model selection with the plan and clinical coding leads. Implement an authenticated integration with provenance, deduplication, error queues, acknowledgments and tested retry behavior. Reconcile claims, encounter responses, current-year capture, historical risk data and schedules against trusted systems.
4. Use the relevant payer companion guides and test environments to validate submission records and accepted responses. Build correction and resubmission workflows before any write-back.
5. An optional AI integration belongs on an approved backend. Use a separately managed project credential, least privilege, spending limits, request controls and an appropriate data handling agreement. Never put an API key in browser code, GitHub Pages, public environment variables, this repository or patient-facing content. Keep external calls disabled until the intended environment and data handling are approved. API credits alone do not establish approval.
6. Require evidence citations, human verification, monitoring for unsupported capture and unsupported deletion, and signed-off prospective question templates. Evaluate safety, accuracy, bias and reviewer burden independently of model agreement. Validate with synthetic or appropriately authorized test data before clinical rollout.
