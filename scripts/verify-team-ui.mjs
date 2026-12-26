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
  p.setDefaultTimeout(10500)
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
let admin, coder
try {
  admin = await visitor('Jamie Quinn', 'test-owner')
  await desktopAndPhone(admin, 'sites-individual')
  await enroll(admin)
  await expect(admin.locator('.profile strong')).toHaveText('Jamie Quinn')
  await teamSettings(admin)
  await press(admin, 'Invite member')
  await press(admin, 'Create code')
  const code = await modal(admin).getByLabel('CDI Coder invitation code').inputValue()
  expect(code.length).toBe(73)
  await press(admin, 'Done')
  coder = await visitor('Robin Long', 'test-coder')
  await enroll(coder, code)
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
  await press(coder, 'Pend')
  await modal(coder).getByRole('textbox').fill('Clarify the visit history')
  await press(coder, 'Pend chart')
  await expect(coder.getByRole('heading', { name: 'Work queue' })).toBeVisible()
  await admin.reload()
  await expect(admin.getByText(/Clarify the visit history/)).toBeVisible()
  await expect(button(admin, 'Validate')).toBeEnabled()
  await press(admin, 'Work queue')
  await teamSettings(admin)
  await press(admin, 'Manage')
  await modal(admin).getByLabel('Disable team access').check()
  await press(admin, 'Save changes')
  await expect(admin.getByText('Inactive', { exact: true })).toBeVisible()
  await coder.reload()
  await expect(button(coder, 'Set up team')).toBeVisible()
  await expect(coder.locator('.profile strong')).toHaveText('Sarah Chen')
  await expect(button(coder, 'Team demo')).toHaveCount(0)
  expect(problems).toEqual([])
  console.log(
    'Two isolated Sites sessions verified. Team setup, invitation, role, member assignment, lock, saved review, handoff, suspension and individual fallback passed.',
  )
} catch (e) {
  if (admin) await photo(admin, 'issue-owner')
  if (coder) await photo(coder, 'issue-coder')
  throw e
} finally {
  await browser.close()
  sql.close()
}
