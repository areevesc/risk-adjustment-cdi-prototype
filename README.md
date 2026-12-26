# Aster CDI

[Open the public demo](https://areevesc.github.io/risk-adjustment-cdi-prototype/) · [Watch or download the walkthrough](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26) · [Import guide](docs/integrations.md) · [Scoring](docs/scoring.md) · [Design and practice cases](docs/verification.md)

Aster is an interactive Medicare Advantage risk adjustment and clinical documentation integrity training workspace. It includes 64 current-year and 16 prior-year claim reviews, three unbilled encounters and 12 authored feed cases. The census is fixed at December 26, 2026 so each decision can be demonstrated against a consistent record.

**For synthetic data only.** Do not use real patient, claim, provider or member information. Suggestions are authored or produced by deterministic rules. No external AI model, live EHR, payer transmission or clinical messaging is connected. Aster has no authorization for protected health information, clinical decision-making, billing or payment submission.

[Start with a primary care note](https://areevesc.github.io/risk-adjustment-cdi-prototype/#/review/chart-2026-0?from=queue) · [Compare two echocardiograms](https://areevesc.github.io/risk-adjustment-cdi-prototype/#/review/chart-2026-9?from=queue) · [Inspect an unsigned note](https://areevesc.github.io/risk-adjustment-cdi-prototype/#/review/chart-2026-12?from=queue)

## Follow two charts through the workflow

[Watch the narrated walkthrough](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26) or [open the MP4](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/Aster-CDI.mp4?v=voice26). The 8-minute, 28-second video shows the full desktop workspace with English narration, optional captions and 14 chapter markers. On a phone, turn the device sideways for a larger view. Both links open without signing in.

The combined **CDI Coder** profile from the original design remains available as Sarah Chen. This demonstration also separates responsibilities between a CDI specialist and a risk adjustment coder. Teams can define different responsibilities according to their credentials and local policies.

1. **[Retrospective CDI](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26#retrospective-cdi).** As Maya Torres, open Margaret Wilson’s December 14 visit. The signed assessment establishes type 2 diabetes with hyperglycemia and documents an insulin adjustment. The lab report adds context. Record that no clarification is needed for this diagnosis, then finish the documentation review.
2. **[Retrospective coding](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26#coding).** As Daniel Kim, assign Margaret Wilson to Marcus Lee. Switch to Marcus. Open the December 14 visit, check the signature and compare the assessment with the billed diagnoses. Review all 2026 visits before proposing deletion of E66.01. The signed note supports adding F33.1. Place Z59.41 on the non-payment list. Select **Refer to CDI** on the historical cardiac finding and confirm the review.
3. **[Audit](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26#audit).** As Elena Rivera, inspect the completed review. Start an audit if the chart was not already sampled. Compare the evidence and record a disposition. Returning a completed review holds the changes for independent review after correction.
4. **[Pre-visit planning](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26#pre-visit).** As Maya Torres, open **CDI review → Pre-visit**. Compare Margaret’s prior cardiology assessment and the medication discrepancy. Prepare a neutral reminder for December 29, review the draft, queue it and finish planning. Check **Follow-up** for the outstanding reminder.
5. **[Concurrent review](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26#concurrent).** As Marcus, open Eleanor Grant from **Work queue → Concurrent**. Request CDI review of the conflicting CKD stages. [As Maya](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26#query), compare the entries, queue the question and choose **Simulate signed addendum**. Check the response against the new signed source and close the query. [Marcus can now verify and assign N18.32](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26#pre-bill) on the pre-bill worksheet.
6. **[Oversight](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26#oversight).** Daniel can compare coding and CDI activity in **Team insights** and [check separate additions, deletions and non-payment lists](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26#exports). [Ava Morgan](https://areevesc.github.io/risk-adjustment-cdi-prototype/video/?v=voice26#administration) can inspect the review policy and recorded activity under **Settings**.

Other practice cases include Sandra Nelson for a retrospective CDI query, Carol Anderson for repeated HCCs, Betty Washington for hierarchy, Donna Ruiz for an unsigned source and Anita Davis for prior-year restrictions. Use **Help & resources** to open the cases directly.

## Two environments

| Capability      | Public GitHub Pages demo                 | Signed-in team on ChatGPT Sites                           |
| --------------- | ---------------------------------------- | --------------------------------------------------------- |
| Access          | Public, switchable sample roles          | Site access, ChatGPT sign-in and explicit team membership |
| Data            | Local browser storage on the same origin | Team data stored in the Site’s D1 database                |
| Locks           | Browser tabs on the same device          | Server-enforced across sessions and devices               |
| Sample cases    | Individual browser copy                  | Separate training copy for each team                      |
| API credentials | None                                     | No LLM or external clinical API configured                |

The Site also offers the individual demo. **Set up team** opens the team settings. Creating a team makes the signed-in creator its administrator. The Site owner must separately grant Site access to each intended viewer. A team administrator can issue a one-time, role-specific invitation code that expires after 24 hours. Share that code privately. No email is sent. Team access never enables the sample role switcher inside a shared workspace.

Within a team, all members can inspect shared synthetic records. CDI, coding, audit, management and administration actions are authorized on the server. Membership, data and leases use a single revision-checked update. Active leases renew every 40 seconds while the chart is visible and expire after two minutes. Team state refreshes every 15 seconds. A manager can release a lock with a documented reason.

## Run locally

Use Node.js 22.13+ or 24, npm and a modern browser. On Windows, start-app.cmd opens the application after installing missing dependencies.

```sh
npm ci
npm run dev
```

For type checks, domain tests and production builds, run the following from the project root.

```sh
npm run check
node scripts/write-build-info.verify.mjs
GITHUB_PAGES=true npm run build
npx playwright install chromium
node scripts/verify-player.mjs
npm run test:e2e
```

The player check requires Chromium with H.264 support. It verifies audio playback, chapter links, timestamps, optional captions, rotation, range requests and the downloaded MP4. The previous landscape URL serves the same file for compatibility. Browser tests serve the built Pages output in isolated Playwright contexts. Set ASTER_CHROMIUM to a system Chromium path or ASTER_TEST_URL to an authorized deployment. To check the full responsive set and every rendered citation, run the following against the Pages build.

```sh
ASTER_ROUTES=queue,queue/concurrent,cdi,cdi/concurrent,cdi/retrospective,review,follow-up,audits,stats,team,imports,exports,settings,admin,help npm run test:e2e -- --workers=1
ASTER_CORPUS=1 npm run test:e2e -- records.spec.ts --workers=2 --trace off
```

The extended check opens the 83 initial records and imports all 12 feed cases. It can take several minutes. The audit and reset tests use disposable browser state.

For the server build, run the following separately. Each build recreates dist.

```sh
npm run build:site
node scripts/verify-worker.mjs
node scripts/verify-team-ui.mjs
```

The Sites checkout has a private project manifest with the DB binding and no static directory. This public source omits the project identity. The Worker embeds all necessary assets and serves the API on the same origin. Database migrations are under drizzle. The local verification scripts use an in-memory SQLite database. The team browser check also exercises the packaged Worker with seven isolated sessions across six roles, without opening a network connection. The Worker trusts identity headers supplied by the Sites gateway. Do not expose it on an untrusted proxy that lets callers choose those headers.

The GitHub Actions workflow publishes main to Pages with the repository path prefix. The public version.json manifest identifies the deployed commit and Actions run. Route links use URL fragments so browser refresh works on static hosting.

## Project map

| Area            | Purpose                                                                        |
| --------------- | ------------------------------------------------------------------------------ |
| src/fixtures    | Synthetic records, authored evidence, import examples                          |
| src/domain      | Clinical rules, validation, workflow, scoring, metrics and export formatting   |
| src/features    | Review, follow-up, audit, reporting, intake, export and administration screens |
| src/session.tsx | Browser persistence, team synchronization, routing and profile selection       |
| worker          | Authenticated team API, membership and atomic updates                          |
| tests and e2e   | Domain, concurrency, browser, accessibility and layout checks                  |

The implementation uses React, TypeScript, Vite, Zod, Lucide and locally hosted Inter. The chart timeline and linked clinical sources draw on the workflow described by [Navina](https://www.navina.ai/core-technology). [Premier’s Stanson CodingCare](https://premierinc.com/newsroom/success-stories/from-burden-to-confidence-christus-healths-path-to-better-hcc-coding) informed visit preparation and evidence review. [Bulwark ARC+](https://www.bulwarkhealth.info/arc/) informed the audit comparison and the ability to trace a decision back to its source. These products are references. Aster uses its own interface, fictional records and review rules. No vendor service is connected.
