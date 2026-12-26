# Scoring and review rules

## What the numbers mean

The app uses the **2026 CMS-HCC V28 community non-dual aged** model. Both service-year views use this same reference for comparison. This is a raw score simulation for ages 65 through 115 at February 1, 2026, without original disability. No normalization, coding intensity adjustment, payment blend, capitation rate or dollar projection is applied.

The TypeScript engine maps each diagnosis to all applicable payment HCCs, applies supported age and sex edits, removes duplicates and subordinate categories, and includes the demographic factor, diagnosis interactions and count increments. Each input factor is stored in thousandths. Diagnosis-level validation and correct clinical interpretation remain the reviewer's responsibility.

| Measure          | Interpretation                                                                                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Baseline         | Original eligible claim diagnoses plus demographics                                                                                                                                                   |
| Closed clinical  | Clinical component of current claims, including staged changes, after hierarchy and interactions                                                                                                      |
| Total            | Closed clinical plus demographic RAF                                                                                                                                                                  |
| Open             | Difference between the all-supported scenario and total. Includes unresolved opportunities and prospective questions until follow-up closes. A proposed code change is modeled only in this scenario. |
| Category amounts | Separate marginal scenarios against the baseline. A questioned claim shows the effect of its removal. Interactions can overlap, so category amounts cannot be summed.                                 |
| Audit pass rate  | Passes divided by passes plus returns. Resolved escalation questions are excluded.                                                                                                                    |
| AI agreement     | Latest explicit actions matching visible simulated suggestions divided by decisions where a suggestion was shown. Hidden and automatic decisions are excluded.                                        |
| Review activity  | Unique completed charts by signing date. A completed chart waiting on audit stays counted until returned. An auditor's personal view uses audited charts.                                             |

The demographic, closed, open and total fields support both sums and per-member averages. Report filters constrain the cohort. The activity range changes the plotted interval. It does not shrink the annual cohort used for the totals.

## Review controls

- A validated claim requires linked support on the service date from a signed, face-to-face note with eligible service and provider flags. The supplied data marks these flags. The demo does not verify external credentials, signatures or billing records.
- A supported claim may remain unchanged at completion. The decision history distinguishes retained claims, rule outcomes and manual validations. A retained claim contributes neither a manual validation nor an agreement vote. A finding specifically returned by an auditor requires the reviewer to address it again.
- A deletion requires confirmation of calendar-year review. Other supporting documentation in the year protects matching diagnoses or categories. Acute diagnoses cannot be carried forward.
- Three eligible manual validations close remaining fully covered instances by rule. One accepted addition suppresses duplicate opportunities. These are workflow assumptions from the design brief. They do not certify documentation on another encounter. Rule outcomes never create additional export lines.
- Current-year unsupported claims may prompt a prospective question. A disagreement can mark a condition resolved, request clarification or route the exception to audit. Prior-year prospective actions are blocked.
- Historical evidence is limited to the review year and the three preceding calendar years. An active historical diagnosis, a lab or a medication alone cannot justify a claim addition. Current assessment and documentation are necessary.
- A later visit cannot establish an earlier service date. Queries remain draft or simulated. A response does not post a diagnosis. Non-payment findings are kept in a separate export list.
- A returned audit preserves the prior decision snapshot. Compare it in **Notes & history**. Once corrected, a returned completed review goes back for independent review before release. A signer or contributor cannot pass their own review. Exported work is protected from new edits in this simulation.

## Synthetic measurements

The authored lab histories use the [NGSP A1c to estimated average glucose relationship](https://ngsp.org/A1ceAG.asp) and the [NIDDK 2021 CKD-EPI creatinine equation](https://www.niddk.nih.gov/research-funding/research-programs/kidney-clinical-research-epidemiology/laboratory/glomerular-filtration-rate-equations/adults) to keep paired values consistent with the fictional record. Estimated average glucose and a single fasting measurement have different meanings. Neither the diagnosis nor its eligibility is derived from a lab value. These calculations do not modify imported results.

## Independent model comparison

Download the **2026 final Python model software** and **2026 final ICD-10-CM mappings** from [CMS](https://www.cms.gov/medicare/payment/medicare-advantage-rates-statistics/risk-adjustment/2026-model-software-icd-10-mappings). Use the CMS_HCC_v28_2026_T_package_v3 archive from the Python bundle. Rebuild the bundled tables only if refreshing this exact reference.

```sh
python scripts/extract-model.py /path/to/python-bundle.zip /path/to/mappings.zip
```

Extract the inner V28 Python archive to its own folder and install the software requirements in an isolated Python environment. Pass the directory containing the software folder to this command.

```sh
node scripts/verify-model.mjs /path/to/extracted-v28
```

The comparison runs the downloaded CMS transformation independently and checks SCORE_COMMUNITY_NA against the TypeScript implementation. The 266 cases cover the original claims and full diagnosis sets for the 92 claim-reconciliation and feed records, specific sex and hierarchy cases, and 72 deterministic combinations across the mapping table. All 266 matched in release testing. This is limited numerical validation of this segment.

## Clinical references and scope

Use the code set applicable to the date of service. The demo uses the [CMS ICD-10-CM files](https://www.cms.gov/medicare/coding-billing/icd-10-codes) for diagnosis names and a separate 2026 V28 model for training calculations. Unbilled encounters are excluded from the RAF and adjustment reports. The December 2026 examples fall within FY 2027.

- [FY 2026 ICD-10-CM coding guidelines](https://www.cms.gov/files/document/fy-2026-icd-10-cm-coding-guidelines.pdf)
- [FY 2027 ICD-10-CM coding guidelines](https://www.cms.gov/files/document/fy-2027-icd-10-cm-coding-guidelines.pdf), including section IV for outpatient services
- [AHIMA Outpatient Query Toolkit](https://www.ahima.org/media/nraf0z3c/ahima-outpatient-query-toolkit_axs.pdf), including prospective, concurrent and retrospective workflows
- [ACDIS and AHIMA query practice guidelines, 2026 update](https://www.acdis.org/resources/acdisahima-guidelines-achieving-compliant-query-practice%E2%80%942026-update)

The roles and routing choices here describe the simulated team. Confirm current requirements with the organization’s coding, clinical and compliance leads before operational use.
