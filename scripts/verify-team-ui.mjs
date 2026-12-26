// Test the exact Sites bundle against the in-memory migration harness.
// All requests terminate in the local module. No network or real accounts.
import { chromium, expect } from '@playwright/test'
import { DB, sql, origin, worker } from './worker-harness.mjs'

const browser = await chromium.launch({ executablePath: process.env.ASTER_CHROMIUM || undefined })
const problems = []
const button = (p, name) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
const modal = (p) => p.getByRole('dialog')
const press = (p, name) => button(p, name).click()
async function photo(page, name) {
  if (process.env.ASTER_SHOTS)
    await page.screenshot({ path: process.env.ASTER_SHOTS + '/' + name + '.png', animations: 'disabled' })
}
async function visitor(name, id) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, serviceWorkers: 'block' })
  await ctx.route('**/*', async (route) => {
    const req = route.request()
    if (new URL(req.url()).origin !== origin) {
      problems.push('Outside request')
      return route.abort()
    }
    const headers = await req.allHeaders()
    // This is the local test gateway. No identity is accepted from the browser.
    headers['oai-authenticated-user-id'] = id
    headers['oai-authenticated-user-full-name'] = name
    const res = await worker.fetch(
      new Request(req.url(), { method: req.method(), headers, body: req.postDataBuffer() }),
      { DB },
    )
    await route.fulfill({
      status: res.status,
      headers: Object.fromEntries(res.headers),
      body: Buffer.from(await res.arrayBuffer()),
    })
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => problems.push(e.message))
  p.setDefaultTimeout(22000)
  await p.goto(origin)
  await expect(button(p, 'Set up team')).toBeVisible()
  return p
}
async function enroll(p, code) {
  await press(p, 'Set up team')
  await press(p, 'Create or join team')
  const dialog = modal(p)
  if (code) {
    await button(dialog, 'Join team').click()
    await dialog.getByLabel('One-time invitation code').fill(code)
  } else {
    await dialog.getByLabel('Team name').fill('Northside Review')
  }
  await dialog
    .getByRole('button', { name: code ? 'Join team' : 'Create team', exact: true })
    .last()
    .click()
  await expect(button(p, 'Team demo')).toBeVisible({ timeout: 11000 })
  await expect(p.getByRole('heading', { name: 'Work queue' })).toBeVisible()
}
async function teamSettings(p) {
  await press(p, 'Settings')
  await press(p, 'Team access')
  await expect(p.getByRole('heading', { name: 'Team workspaces' })).toBeVisible()
}
async function desktopAndPhone(p, screen) {
  for (const w of [1440, 390, 320]) {
    await p.setViewportSize({ width: w, height: w === 1440 ? 960 : 844 })
    await p.evaluate(() => document.fonts.ready)
    await photo(p, screen + '-' + w)
    if (await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1))
      problems.push('Overflow at ' + w + ' on ' + screen)
  }
  await p.setViewportSize({ width: 1440, height: 960 })
}
async function invite(admin, name, role, id) {
  await press(admin, 'Invite member')
  await modal(admin).getByLabel('Team role').selectOption(role)
  await press(admin, 'Create code')
  const code = await modal(admin)
    .getByLabel(role + ' invitation code')
    .inputValue()
  expect(code.length).toBe(73)
  await press(admin, 'Done')
  const p = await visitor(name, id)
  await enroll(p, code)
  await expect(p.locator('.profile strong')).toHaveText(name)
  return p
}
async function findChart(p, name) {
  await p.getByRole('searchbox').fill(name)
  await press(p, name)
  await expect(p.getByRole('heading', { name: 'Chart review' })).toBeVisible()
}
let admin, coder, reviewer, manager, peer
try {
  admin = await visitor('Jamie Quinn', 'test-owner')
  await desktopAndPhone(admin, 'sites-individual')
  await enroll(admin)
  await expect(admin.locator('.profile strong')).toHaveText('Jamie Quinn')
  await teamSettings(admin)
  coder = await invite(admin, 'Robin Long', 'CDI Coder', 'test-coder')
  peer = await invite(admin, 'Ollie Summers', 'CDI Coder', 'test-peer')
  reviewer = await invite(admin, 'Kelsey Ward', 'Auditor', 'test-auditor')
  manager = await invite(admin, 'Kelly Carson', 'Manager', 'test-manager')
  await expect(button(reviewer, 'Assign')).toHaveCount(0)
  await expect(button(reviewer, 'Data imports')).toHaveCount(0)
  await expect(button(reviewer, 'Team insights')).toHaveCount(0)
  await expect(button(coder, 'Exports')).toHaveCount(0)
  await expect(button(coder, 'Team insights')).toHaveCount(0)
  await expect(button(manager, 'Assign')).toBeVisible()
  await press(manager, 'Team insights')
  await press(manager, 'Review exceptions')
  await manager.getByLabel('Review issue').selectOption('Source eligibility')
  await expect(manager.getByRole('table', { name: 'Review exceptions' })).toContainText('Unsigned')
  await photo(manager, 'sites-exceptions')
  await press(manager, 'Work queue')
  await expect(coder.locator('.profile strong')).toHaveText('Robin Long')
  await expect(button(coder, 'Assign')).toHaveCount(0)
  await admin.reload()
  await expect(button(admin, 'Manage')).toBeVisible()
  await desktopAndPhone(admin, 'sites-team')
  await admin
    .getByRole('button', { name: /Northside Review/ })
    .first()
    .click()
  await expect(button(admin, 'Assign')).toBeVisible({ timeout: 4000 })
  await press(admin, 'Assign')
  await admin.getByLabel('Select Margaret Wilson').check()
  await press(admin, 'Choose reviewer')
  await modal(admin).getByLabel('Reviewer').selectOption({ label: 'Robin Long · CDI Coder' })
  await press(admin, 'Assign charts')
  await expect(modal(admin)).toHaveCount(0)
  await coder.reload()
  await press(coder, 'My charts')
  await press(coder, 'Margaret Wilson')
  await expect(button(coder, 'Validate')).toBeEnabled()
  await press(coder, 'Validate')
  await expect(coder.getByText('1 of 7 reviewed')).toBeVisible()
  await admin.reload()
  await press(admin, 'Margaret Wilson')
  await expect(admin.getByText(/has this chart open/)).toBeVisible()
  await expect(button(admin, 'Validate')).toHaveCount(0)
  await expect(admin.getByText('1 of 7 reviewed')).toBeVisible()
  await photo(admin, 'sites-locked')
  await peer.reload()
  await findChart(peer, 'Margaret Wilson')
  await expect(peer.getByText(/Robin Long has this chart open/)).toBeVisible()
  await expect(button(peer, 'Take coverage')).toHaveCount(0)
  await expect(button(peer, 'Validate')).toHaveCount(0)
  await expect(button(peer, 'Release lock')).toHaveCount(0)
  await press(peer, 'Work queue')
  await press(coder, 'Pend')
  await modal(coder).getByRole('textbox').fill('Clarify the visit history')
  await press(coder, 'Pend chart')
  await expect(coder.getByRole('heading', { name: 'Work queue' })).toBeVisible()
  await admin.reload()
  await expect(admin.getByText(/Clarify the visit history/)).toBeVisible()
  await expect(button(admin, 'Validate')).toBeEnabled()
  await press(admin, 'Work queue')
  await expect(admin.getByRole('heading', { name: 'Work queue' })).toBeVisible()
  await coder.reload()
  await findChart(coder, 'Margaret Wilson')
  await expect(button(coder, 'Validate')).toBeEnabled()
  await manager.reload()
  await findChart(manager, 'Margaret Wilson')
  await press(manager, 'Release lock')
  await expect(button(modal(manager), 'Release lock')).toBeDisabled()
  await modal(manager).getByRole('textbox').fill('Shift change after safe handoff.')
  await button(modal(manager), 'Release lock').click()
  await expect(button(manager, 'Validate')).toBeEnabled()
  // A stale open tab either already reflects the lock change, or is rejected
  // by the Worker on first write. Earlier decisions must survive both paths.
  if (await button(coder, 'Validate').isVisible()) await press(coder, 'Validate')
  await expect(coder.getByText(/Kelly Carson has this chart open/)).toBeVisible({ timeout: 22000 })
  await expect(button(coder, 'Validate')).toHaveCount(0)
  await expect(manager.getByText('1 of 7 reviewed')).toBeVisible()
  await press(manager, 'Work queue')
  await expect(manager.getByRole('heading', { name: 'Work queue' })).toBeVisible()
  await coder.reload()
  await expect(button(coder, 'Validate')).toBeEnabled()
  await expect(coder.getByText('1 of 7 reviewed')).toBeVisible()
  await coder.locator('.encounter-item').filter({ hasText: 'Endocrinology' }).first().click()
  await press(coder, 'Flag note')
  await modal(coder).getByLabel('Documentation issue').selectOption('Provider education')
  await modal(coder).getByRole('textbox').fill('Please review attribution on the endocrinology note.')
  await press(coder, 'Flag and route')
  await expect(coder.getByRole('heading', { name: 'Work queue' })).toBeVisible()
  await reviewer.reload()
  await press(reviewer, 'Audits')
  await reviewer.getByRole('searchbox').fill('Margaret Wilson')
  await press(reviewer, 'Margaret Wilson')
  await expect(modal(reviewer)).toContainText('Kelsey Ward')
  await button(modal(reviewer), 'Review chart').click()
  await expect(button(reviewer, 'Record audit')).toBeEnabled()
  await expect(reviewer.locator('.doc-byline')).toContainText('Daniel Chen')
  await expect(button(reviewer, 'Complete review')).toHaveCount(0)
  await photo(reviewer, 'sites-flag')
  await press(reviewer, 'Record audit')
  await modal(reviewer).getByLabel('Outcome').selectOption('Returned')
  await modal(reviewer).getByRole('checkbox').check()
  await modal(reviewer).getByRole('textbox').fill('Reconfirm the assessment with the current visit.')
  await press(reviewer, 'Save audit')
  await expect(reviewer.getByRole('heading', { name: 'Audits', exact: true })).toBeVisible()
  await coder.reload()
  await findChart(coder, 'Margaret Wilson')
  await expect(coder.getByText(/Reconfirm the assessment/)).toBeVisible()
  await expect(coder.getByText('0 of 7 reviewed')).toBeVisible()
  await press(coder, 'Review options')
  await press(coder, 'Notes & history')
  await modal(coder)
    .getByText(/Documentation · Returned/)
    .click()
  await expect(modal(coder)).toContainText('At audit · Validate')
  await expect(modal(coder)).toContainText('Awaiting review')
  await photo(coder, 'sites-audit-history')
  await press(coder, 'Close dialog')
  await press(coder, 'Validate')
  await expect(coder.getByText('1 of 7 reviewed')).toBeVisible()
  await teamSettings(admin)
  await admin.reload()
  await admin.getByRole('row').filter({ hasText: 'Robin Long' }).getByRole('button', { name: 'Manage' }).click()
  await modal(admin).getByLabel('Disable team access').check()
  await press(admin, 'Save changes')
  await expect(admin.getByText('Inactive', { exact: true })).toBeVisible()
  await coder.reload()
  await expect(button(coder, 'Set up team')).toBeVisible()
  await expect(coder.locator('.profile strong')).toHaveText('Sarah Chen')
  await expect(button(coder, 'Team demo')).toHaveCount(0)
  await manager.reload()
  await findChart(manager, 'Margaret Wilson')
  await expect(button(manager, 'Validate')).toBeEnabled()
  await expect(manager.getByText('1 of 7 reviewed')).toBeVisible()
  expect(problems).toEqual([])
  console.log(
    'Five isolated Sites sessions verified across all four roles. Invitation, isolation, manager filters, assignment, shared lock, pend, stale edit, override, flag, auditor correction, history, suspension and individual fallback passed.',
  )
} catch (e) {
  if (admin) await photo(admin, 'issue-owner')
  if (coder) await photo(coder, 'issue-coder')
  if (manager) await photo(manager, 'issue-manager')
  if (reviewer) await photo(reviewer, 'issue-auditor')
  if (peer) await photo(peer, 'issue-peer')
  throw e
} finally {
  await browser.close()
  sql.close()
}
