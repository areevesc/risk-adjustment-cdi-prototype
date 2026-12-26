import { useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  CirclePlay,
  ExternalLink,
  FlaskConical,
  LockKeyhole,
} from 'lucide-react'
import { hosted, useWorkspace } from '../session'
import { bucketLabels, bucketDescriptions, buckets } from '../domain/types'
import { baseCharts } from '../fixtures/charts'
import { Button, Details, Empty, Icon, Notice, PageHead, SearchBox } from '../ui/primitives'

const guides = [
  [
    'Who reviews a visit and when?',
    'Aster models one outpatient team. Local policies and credentials determine who can query, code and sign off. The clinician makes the diagnosis and documents it. Use only synthetic charts in this demo.',
    'Maya Torres is the CDI specialist. Her default list shows upcoming appointments. Concurrent CDI reviews an open encounter. Retrospective CDI reviews a completed encounter. In either case the question belongs to the original date of service.',
    'Marcus Lee is the risk adjustment coder. He checks signed documentation during an open encounter or reconciles an existing claim after a visit. Sarah Chen has combined responsibilities. She uses the coding queue for coding and the CDI queue for documentation work.',
  ],
  [
    'How do I request clarification for this visit?',
    'Choose Request CDI review on an unresolved coding finding. Describe the discrepancy and select Pend and refer. The CDI specialist reviews the source and decides whether to ask a neutral question. Choose Refer to CDI on a historical finding when the appropriate next step is planning for a future visit.',
    'Eleanor Grant has conflicting chronic kidney disease stages. In the Concurrent CDI list, compare the history and assessment. Review and queue the question. Use View queued question to simulate a clinician adding a signed clarification. Review the signed source and close the query before returning to coding. Free-text replies never modify source documentation.',
    'The coding queue includes selected risk adjustment, quality and social needs findings. It is not a complete billing record. Concurrent codes remain on the pre-bill worksheet. Only eligible retrospective changes can reach adjustment exports.',
  ],
  [
    'How do I work a chart?',
    'Find a patient by name, member ID, diagnosis or ICD-10-CM code. COPD, J44.9 and chronic obstructive pulmonary disease all find the same condition. Select Filters and choose CDI hold under Status to see encounters awaiting clarification.',
    'Use My stats for personal activity. Open a patient or choose Next chart for the first editable review. The selected condition on the right links to the corresponding source on the left. Use Next evidence to cycle between records. Select a highlighted line to return to the condition. On a phone, use Conditions and Patient chart to switch views.',
    'Resolve each open issue. A supported validated claim can stay unchanged at completion. An auditor can require a new decision. Your draft is saved as you work. Pend to record a reason and release the chart. Complete review shows the remaining findings or a final decision list. Confirm completion to finalize it.',
  ],
  [
    'How do I check documentation?',
    'Open a dated encounter or use Notes, Labs, Meds, Vitals, Claims and More. Filter notes by source eligibility. Expand Supporting evidence to see its authors, dates and eligibility. Search the chart with Ctrl or ⌘ and F. Select the signature badge for the encounter checks. Choose Flag note to route an eligibility issue or provider education request to audit.',
    'Look for monitoring, evaluation, assessment or treatment (MEAT) in the clinical context. The demo checks supplied eligibility flags and linked text. Use MEAT alongside the official coding guidelines. Do not code uncertain outpatient diagnoses as established conditions.',
  ],
  [
    'What does simulated AI do?',
    'The training cases have authored evidence links and recommendations. Rules remove unavailable actions and recognize overlapping HCCs. No language model reads the record and no external AI service receives information.',
    'Open Suggested to see the rationale. You may hide suggestions through Review options or Settings. Agreement counts only the last manually recorded action for a finding where a suggestion was visible. Clinical accuracy requires a separate audit.',
  ],
  [
    'How are duplicate HCCs handled?',
    'After three manual validations of the same HCC, remaining instances already covered by the category are marked by rule. An accepted addition closes other matching opportunities. Higher HCCs take precedence, and supported diagnoses protect a matching HCC from deletion.',
    'Rule outcomes do not create extra claim lines. Review every separate encounter for documentation quality. Undo a source decision before completion to reassess dependent findings.',
  ],
  [
    'When should I delete or add a diagnosis?',
    'Check all documentation for the review year before staging a deletion. Current-year unsupported claims can also be sent to prospective review. Acute conditions do not carry forward.',
    'An addition needs documented support on an eligible encounter. If you disagree, record a reason. Insufficient MEAT or conflicting evidence routes current-year cases to follow-up. A resolved condition stays in history. Other requires a comment and sends the chart to audit.',
  ],
  [
    'How do queries and appointments work?',
    'A prospective finding can be accepted, declined or changed to a mapped alternative for clinician evaluation. Historic evidence may come from the prior three calendar years. A suggested condition is never automatically assigned to a claim.',
    'Open CDI review → Pre-visit to see scheduled visits and the pre-visit brief. Review each historical topic and prepare a reminder, decline it or change the internal tracking code. Keep the clinician-facing question neutral and free of billing codes. A reminder can remain open after preparation is complete.',
    'Use Follow-up → Outreach to identify members without visits. Scheduling a visit gives CDI a date for pre-visit planning. It never changes a concurrent or retrospective question. Queuing a question or recording a reply is simulated. A reminder cannot substantiate a prior claim.',
  ],
  [
    'How does an audit work?',
    'Send to audit preserves draft decisions and pauses the chart. Auditors and managers can review issues, select completed charts at random, or start an audit directly from a completed record. Completed reviews in audit are held from exports.',
    'A reviewer who signed or contributed to the case cannot pass it. Return for correction reopens selected findings and preserves prior decisions. After the coder revises a completed review, the audit team must recheck it before export. Resolve and resume coding closes an escalation without certifying the chart. Open Review options → Notes & history to compare the original decisions with corrections.',
  ],
  [
    'How is RAF calculated?',
    'The demo applies the 2026 CMS-HCC V28 community non-dual aged coefficients to members aged 65 or older on February 1, 2026, with no original disability. It applies hierarchies, interactions and disease-count factors. Both review years use the same illustrative model.',
    'Total RAF includes demographic and closed clinical components. The latter includes eligible claims plus staged changes. Open RAF is the difference if the remaining gaps were supported, including questions awaiting clinician review. Select Total RAF to inspect the calculation. Patient category amounts are separate scenarios against baseline and can overlap. Do not sum them. These are raw estimates without payment adjustments.',
  ],
  [
    'What can a manager do?',
    'In the work queue, choose Assign to reassign open charts or arrange temporary coverage. A manager can release a stale lock with a reason. Team insights includes reviewer productivity, payer and provider trends, RAF sums and averages, quality and agreement. Open Review exceptions to inspect conflicting evidence, source issues, corrections and scheduling gaps. Select a row or metric to see the underlying chart.',
    'Use Data imports for synthetic training charts and appointment schedules. Exports separates additions, deletions and non-payment items by payer. Batches prevent duplicates and stay available in history. Staging layouts require validation against actual companion guides before operational use.',
  ],
  [
    'How do locks and role changes work?',
    'CDI Coder combines the coding and CDI workflows in the design. Open the same chart in two tabs. Only the first reviewer can edit. The other can read the chart and request edit access once it is released. Leaving or pending the chart releases the lock.',
    'A visible review renews its lock every 40 seconds. If updates stop, the lock expires after two minutes. A manager or administrator can release a lock with a recorded reason. The previous session cannot save further changes until it reacquires the chart.',
  ],
  [
    'Who can see my data?',
    'The individual demo stores its work in this browser. Switch profiles to explore different roles. It does not authenticate or isolate the demo users. Use only fictional information. A team workspace on ChatGPT Sites requires sign-in and separate team access.',
    'An administrator can change the sampling rate, manage signed-in team members or reset the training set in Settings. This demo has no live clinical integration, no billing connection and no approval to process protected health information.',
  ],
]
const cases = [
  [0, 'Complete a chart', 'Review all four types of findings.'],
  [8, 'Check repeated HCCs', 'Inspect same-category validation and overlap.'],
  [9, 'Compare echocardiograms', 'Compare the outside result and current study.'],
  [10, 'Compare disease stages', 'Review a higher category and prior evidence.'],
  [11, 'Review an acute episode', 'See why the acute diagnosis cannot carry forward.'],
  [
    14,
    'Clarify conflicting mood documentation',
    'Review the December 8 history and assessment in retrospective CDI.',
  ],
  [12, 'Inspect an unsigned source', 'Check an ineligible note before adding a code.'],
  [16, 'Check the service code', 'Inspect the CPT on the supporting note.'],
  [22, 'Check provider eligibility', 'Identify the source of a care coordination note.'],
  [34, 'Check the service channel', 'Compare a telephone call with an office visit.'],
  [36, 'Read pathology', 'Follow the older gastroenterology and biopsy reports.'],
  [45, 'Audit a completed chart', 'Use the Auditor role to pass or return the sample.'],
  [64, 'Review a prior year', 'See the restrictions on prospective routing.'],
] as const
const links = [
  [
    'CMS model software and ICD-10 mappings',
    'https://www.cms.gov/medicare/payment/medicare-advantage-rates-statistics/risk-adjustment/2026-model-software-icd-10-mappings',
  ],
  [
    'FY 2026 ICD-10-CM coding guidelines (PDF)',
    'https://www.cms.gov/files/document/fy-2026-icd-10-cm-coding-guidelines.pdf#page=114',
  ],
  [
    'FY 2027 ICD-10-CM coding guidelines (PDF)',
    'https://www.cms.gov/files/document/fy-2027-icd-10-cm-coding-guidelines.pdf#page=114',
  ],
  ['CMS ICD-10-CM files by date of service', 'https://www.cms.gov/medicare/coding-billing/icd-10-codes'],
  [
    'AHIMA outpatient query toolkit (PDF)',
    'https://www.ahima.org/media/nraf0z3c/ahima-outpatient-query-toolkit_axs.pdf#page=6',
  ],
  [
    'ACDIS and AHIMA query practice guidance, 2026 update',
    'https://www.acdis.org/resources/acdisahima-guidelines-achieving-compliant-query-practice%E2%80%942026-update',
  ],
]
export function Help() {
  const { go, open, scope, setYear } = useWorkspace()
  const [q, search] = useState('')
  const filtered = guides.filter((g) => g.join(' ').toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <PageHead title="Help & resources" year={false}>
        <Button onClick={() => go('queue')} variant="primary">
          Open work queue
          <ChevronRight size={16} />
        </Button>
      </PageHead>
      <div className="stack">
        <Notice>
          <b>Synthetic training environment.</b> Use fictional data only. Suggestions are simulated. No live
          EHR, external AI or payer transmission is connected.
        </Notice>
        <div className="settings-grid guide">
          <div className="stack">
            <section className="panel padded flow">
              <div className="setting-icon">
                <span className="icon box add">
                  <BookOpen size={21} />
                </span>
                <h2>Workflow guide</h2>
              </div>
              {!hosted && (
                <a
                  href={import.meta.env.BASE_URL + 'video/?v=voice26'}
                  className="resource"
                  target="_blank"
                  rel="noreferrer"
                >
                  <CirclePlay size={18} aria-hidden="true" />
                  Watch the narrated coding and CDI walkthrough
                </a>
              )}
              <SearchBox value={q} onChange={search} placeholder="Search guides, rules or terminology" />
              <div className="flow tight">
                {filtered.length ? (
                  filtered.map(([question, ...paragraphs]) => (
                    <Details key={question} title={question}>
                      <div className="flow tight">
                        {paragraphs.map((p) => (
                          <p key={p}>{p}</p>
                        ))}
                      </div>
                    </Details>
                  ))
                ) : (
                  <Empty title="No matching guides">
                    <Button variant="link" onClick={() => search('')}>
                      Clear search
                    </Button>
                  </Empty>
                )}
              </div>
            </section>
            <section className="panel padded flow">
              <h2>Coding guidance</h2>
              {links.map(([name, url]) => (
                <a href={url} key={name} rel="noreferrer" target="_blank" className="resource">
                  {name}
                  <ExternalLink size={16} />
                </a>
              ))}
              <p className="minor">
                These are reference materials for the demo model and review concepts. Always verify program,
                service date and payer-specific requirements.
              </p>
            </section>
          </div>
          <div className="stack">
            <section className="panel padded flow">
              <div className="setting-icon">
                <span className="icon box cdi">
                  <FlaskConical size={21} />
                </span>
                <h2>Practice cases</h2>
              </div>
              <p className="muted">
                Each case opens a chart in your current workspace. Review changes are saved.
              </p>
              <div className="list-options">
                {(
                  [
                    [
                      'Pre-visit planning',
                      'Margaret Wilson · Review the prior cardiology note and medication discrepancy.',
                      'chart-2026-0',
                      'Pre-visit',
                      'f6',
                    ],
                    [
                      'Retrospective CDI',
                      'Sandra Nelson · Compare two statements in a completed visit.',
                      'chart-2026-14',
                      'Retrospective',
                      'f2',
                    ],
                    [
                      'Concurrent coding',
                      'Eleanor Grant · Check the signed note before billing.',
                      'active-renal',
                      undefined,
                      'f0',
                    ],
                    [
                      'Concurrent CDI',
                      'Eleanor Grant · Clarify the CKD stage for this encounter.',
                      'active-renal',
                      'Concurrent',
                      'f0',
                    ],
                  ] as const
                ).map(([label, description, id, timing, finding]) => (
                  <button
                    className="option"
                    key={label}
                    onClick={() => {
                      setYear(2026)
                      go('review', id, timing ? 'cdi' : 'help', finding, timing)
                    }}
                  >
                    <span>
                      <strong>{label}</strong>
                      <small>{description}</small>
                    </span>
                    <ArrowUpRight size={18} />
                  </button>
                ))}
                {cases.map(([i, label, desc]) => (
                  <button className="option" key={i} onClick={() => open(baseCharts[i])}>
                    <span>
                      <strong>{label}</strong>
                      <small>
                        {baseCharts[i].name} · {desc}
                      </small>
                    </span>
                    <ArrowUpRight size={18} />
                  </button>
                ))}
              </div>
            </section>
            <section className="panel padded flow">
              <h2>Finding categories</h2>
              {buckets.map((k) => (
                <div className="setting-icon" key={k}>
                  <Icon bucket={k} box />
                  <div>
                    <h4>{bucketLabels[k]}</h4>
                    <p className="minor">{bucketDescriptions[k]}</p>
                  </div>
                </div>
              ))}
            </section>
            <section className="panel padded flow">
              <div className="setting-icon">
                <LockKeyhole size={20} />
                <h2>{scope ? 'Team access' : 'Demo access'}</h2>
              </div>
              <p className="muted">
                {hosted
                  ? 'Create a team or redeem an invitation from Settings. Site access must be granted separately.'
                  : 'Select your profile at the bottom of the sidebar to explore CDI, coding, audit, manager and administrator workflows in this browser.'}
              </p>
              <div>
                <Button onClick={() => go('settings', hosted ? 'teams' : undefined)}>Open settings</Button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  )
}
