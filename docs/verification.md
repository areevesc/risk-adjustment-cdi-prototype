# Aster CDI release checks

These checks cover the synthetic training build. They do not establish clinical accuracy, reimbursement eligibility, accessibility certification or regulatory compliance.

## What to try

| Role | Scenario | Expected behavior |
| --- | --- | --- |
| CDI coder | Open Margaret Wilson. Select a citation, the **Signed** badge, **Sections**, and **Next evidence**. | The right-hand finding and its source stay linked. The selected passage is highlighted in the note. The eligibility details show the service, provider, signature and encounter checks. |
| CDI coder | Validate three entries in Carol Anderson’s repeated-category case. Undo a validation. | Additional covered diagnoses are resolved by rule. Undoing a source decision recalculates the dependent findings. |
| CDI coder | Pend a review, reopen the record and send a documentation question to audit. | The next reviewer sees the existing decisions and the reason for referral. Another tab cannot edit the same open chart. |
| Auditor | Open the escalation as Elena Rivera. Review the evidence and record feedback. | The chart returns to the queue, with its feedback and earlier decisions. A reviewer cannot approve their own completed review. |
| Manager | Assign work as Daniel Kim, filter Team insights by payer, then inspect RAF summary and AI agreement. | The reviewer list and member-level detail follow the selected cohort. Hidden suggestions and automatic outcomes are excluded from agreement. |
| Manager | Use **Data imports** to try a synthetic example. Review the preview and confirm it. | A new review appears. A second import of that record is rejected. Unscheduled prospective findings are held for outreach. |
| Manager | In **Exports**, inspect additions for one payer, create a demonstration batch and download it again. | The same file can be recovered without staging the lines twice. Open audits and non-payment items stay out of payment batches. |
| Administrator | As Ava Morgan, check the sampling policy and activity log. | Resetting the synthetic training copy requires typed confirmation. In a shared workspace reset affects the whole team. |

## Evidence from the rendered app

| [Work queue](screens/work-queue.png) | [Chart review](screens/chart-review.png) |
| --- | --- |
| ![Queue with four categories, tabs and an eight-member table](screens/work-queue.png) | ![Note and matching clinical evidence in adjacent panes](screens/chart-review.png) |
| [Team insights](screens/team-insights.png) | [Mobile work queue](screens/mobile.png) |
| ![Activity, decision mix and reviewer metrics](screens/team-insights.png) | <img src="screens/mobile.png" alt="Mobile visit labels and category counts" width="208"> |

The desktop images use 1536 × 1024 CSS pixels. The phone image uses 390 × 844 CSS pixels. Chromium captured the compiled browser build without a development server. The release review covered 11 views at 13 widths, from 320 through 1536 pixels. A separate 1280 × 720 test checks the selected evidence, source controls and section navigation on short displays.

| Design check | Result |
| --- | --- |
| First screen | The work queue retains the Aster brand, workspace and management destinations, year selector, four categories, four queue tabs, patient search, filters, table and pagination. The initial 64 records have 128 validated, 24 potential deletion, 56 potential addition and 39 recapture findings. |
| Desktop density | Eight patients fit the main design viewport. Wider monitors use larger text and icons. The sidebar stays narrow in chart review. Labels fit without splitting Help & resources. |
| Colors and symbols | A navy navigation bar and white panels frame blue actions. Check, minus, plus and recapture icons reinforce the four category colors. Zero counts are muted. Status is expressed in text as well as color. |
| Clinical accuracy of the display | The summary uses individual patient counts and raw model results. The synthetic dates reflect the December census. Sparse chart series, reviewer names and actual decisions replace illustrative trend shapes and placeholder totals. |
| Evidence | The initial note position now exposes the selected passage on laptops. The title and signature remain available. The section control restores quick access to earlier history and examination. |
| Mobile | Category totals form a two-by-two grid. Patient IDs and payer names share a line. Appointment dates retain a visit label. The patient chart and findings use separate tabs with bidirectional evidence navigation. |

## Engineering checks

- TypeScript and 41 unit and integration tests cover input validation, all 92 records, hierarchy, eligibility, workflow restrictions, authorization, concurrent updates and file formatting. Two more tests exercise the deployment version manifest.
- The browser suite covers keyboard focus, chart search, review, note history, pends, locks, role restrictions, scheduling, prior-year limits, audit handoff, file upload and download, dashboards and reset. Automated axe checks cover ten main views using WCAG 2.0 and 2.1 A and AA rules.
- The packaged Sites Worker is exercised in process with its real SQL migration and an in-memory SQLite database. A separate two-browser test creates a team, issues a one-time code, assigns work, verifies an exclusive lock, resumes a saved review and disables a member. It uses simulated gateway identities and creates no test team on the published Site.
- The raw score comparison covers 266 cases for one specific 2026 CMS-HCC V28 model segment. See [Scoring and review rules](scoring.md) for the exact reference and method.

[Build and test instructions](../README.md#run-locally) · [Intake, exports and privacy](integrations.md)
