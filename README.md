# Aster CDI

[Open the public demo](https://areevesc.github.io/risk-adjustment-cdi-prototype/) · [Import guide](docs/integrations.md) · [Scoring](docs/scoring.md) · [Screen tour and verification](docs/verification.md)

Aster is an interactive Medicare Advantage risk adjustment and clinical documentation integrity training workspace. It includes 64 current-year charts, 16 retrospective charts and 12 authored feed cases. The census is fixed at December 26, 2026 so each decision can be demonstrated against a consistent record.

**For synthetic data only.** Do not use real patient, claim, provider or member information. Suggestions are authored or produced by deterministic rules. No external AI model, live EHR, payer transmission or clinical messaging is connected. Aster has no authorization for protected health information, clinical decision-making, billing or payment submission.

[![Aster CDI work queue with synthetic Medicare Advantage charts](docs/screens/work-queue.png)](https://areevesc.github.io/risk-adjustment-cdi-prototype/)

## Take a five-minute walkthrough

1. Open **Margaret Wilson** in the work queue. Select **Next evidence**, then choose a highlighted line to return to the finding. Select the signature badge to check source eligibility. Choose **Total RAF** for the model breakdown.
2. Make a decision, pend the chart and reopen it. Open the same record in another tab to see the lock. A chart in progress retains decisions when you move to the next patient.
3. Choose **Send to audit**. Use the profile menu to switch to **Elena Rivera**, open **Audits**, inspect the evidence and resolve the escalation. A return can reopen individual decisions.
4. Switch to **Sarah Chen**. In **Follow-up**, open a provider question or find unscheduled members under **Outreach**. A newly scheduled visit turns a prospective hold into a draft question.
5. Switch to **Daniel Kim**. Try **Team insights**, filter by payer, inspect the RAF summary or drill into disagreements. In **Data imports**, try a sample and confirm the import. In **Exports**, inspect a simulated batch.
6. Switch to **Ava Morgan** for sampling policy, the activity log and demo reset. Reset discards the training data for the current workspace. It requires typed confirmation.

Other practice cases include Carol Anderson for repeated HCCs, Betty Washington for hierarchy, Donna Ruiz for an unsigned source and Anita Davis for prior-year restrictions. Use **Help & resources** to open the cases directly.

## Two environments

| Capability | Public GitHub Pages demo | Signed-in team on ChatGPT Sites |
| --- | --- | --- |
| Access | Public, switchable sample roles | Site access, ChatGPT sign-in and explicit team membership |
| Data | Local browser storage on the same origin | Team data stored in the Site’s D1 database |
| Locks | Browser tabs on the same device | Server-enforced across sessions and devices |
| Sample cases | Individual browser copy | Separate training copy for each team |
| API credentials | None | No LLM or external clinical API configured |

The Site also offers the individual demo. **Set up team** opens the team settings. Creating a team makes the signed-in creator its administrator. The Site owner must separately grant Site access to each intended viewer. A team administrator can issue a one-time, role-specific invitation code that expires after 24 hours. Share that code privately. No email is sent. Team access never enables the sample role switcher inside a shared workspace.

Within a team, all members can inspect shared synthetic records. Coder, auditor, manager and administrator actions are authorized on the server. Membership, data and leases use a single revision-checked update. Active leases renew every 40 seconds while the chart is visible and expire after two minutes. Team state refreshes every 15 seconds. A manager can release a lock with a documented reason.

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
npm run test:e2e
```

Browser tests serve the exact Pages output in an isolated Playwright context. Set ASTER_CHROMIUM to a system Chromium path, or ASTER_TEST_URL to test a deployed build. Set ASTER_ROUTES to a comma-separated list of queue, review, follow-up, audits, stats, team, imports, exports, settings, admin and help to run all responsive views.

For the server build, run the following separately. Each build recreates dist.

```sh
npm run build:site
node scripts/verify-worker.mjs
node scripts/verify-team-ui.mjs
```

The Sites checkout has a private project manifest with the DB binding and no static directory. This public source omits the project identity. The Worker embeds all necessary assets and serves the API on the same origin. Database migrations are under drizzle. The local verification scripts use an in-memory SQLite database. The team browser check also exercises the packaged Worker with two isolated test identities, without opening a network connection. The Worker trusts identity headers supplied by the Sites gateway. Do not expose it on an untrusted proxy that lets callers choose those headers.

The GitHub Actions workflow publishes main to Pages with the repository path prefix. The public version.json manifest identifies the deployed commit and Actions run. Route links use URL fragments so browser refresh works on static hosting.

## Project map

| Area | Purpose |
| --- | --- |
| src/fixtures | Synthetic records, authored evidence, import examples |
| src/domain | Clinical rules, validation, workflow, scoring, metrics and export formatting |
| src/features | Review, follow-up, audit, reporting, intake, export and administration screens |
| src/session.tsx | Browser persistence, team synchronization, routing and profile selection |
| worker | Authenticated team API, membership and atomic updates |
| tests and e2e | Domain, concurrency, browser, accessibility and layout checks |

The implementation uses React, TypeScript, Vite, Zod, Lucide and locally hosted Inter. The clinical design draws on the evidence-first workflows described by [Navina](https://www.navina.ai/products/risk-adjustment), [Premier/Stanson](https://premierinc.com/newsroom/success-stories/from-burden-to-confidence-christus-healths-path-to-better-hcc-coding) and [Bulwark ARC](https://www.bulwarkhealth.info/arc/). No vendor service or patient record is used.
