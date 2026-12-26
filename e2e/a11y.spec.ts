import { test, expect } from './fixture'
import AxeBuilder from '@axe-core/playwright'
import { loadQueue, button, asUser } from './helpers'
import { writeFileSync } from 'node:fs'
const scenes = [
  'Work queue',
  'Retrospective coding',
  'CDI review',
  'Follow-up',
  'Audits',
  'My stats',
  'Team insights',
  'Data imports',
  'Exports',
  'Settings',
  'Help & resources',
]
test('Critical workspace views meet the automated WCAG A/AA checks', async ({ page }) => {
  test.setTimeout(210000)
  const details: Record<string, unknown> = {}
  await loadQueue(page)
  for (const name of scenes) {
    if (name === 'Team insights') await asUser(page, 'Daniel Kim')
    if (name === 'Retrospective coding') await button(page, 'Margaret Wilson').click()
    else if (name !== 'Work queue')
      await page
        .getByRole('navigation', { name: 'Primary' })
        .getByRole('button', { name: name === 'Follow-up' ? /^Follow-up/ : name, exact: true })
        .click()
    await expect(page.getByRole('heading', { name, exact: true }).first()).toBeVisible()
    if (name === 'Retrospective coding') await expect(button(page, 'Validate')).toBeEnabled()
    await page.evaluate(() => document.fonts.ready)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    details[name] = violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => [n.target, n.failureSummary]),
    }))
    if (process.env.ASTER_SHOTS)
      writeFileSync(process.env.ASTER_SHOTS + '/accessibility.json', JSON.stringify(details, null, 2))
    expect
      .soft(
        violations.map((v) => v.id + ' (' + v.nodes.length + ')'),
        name,
      )
      .toEqual([])
  }
})

test('Clinical documents and the new review controls meet automated A and AA checks', async ({ page }) => {
  test.setTimeout(180000)
  const report: Record<string, unknown> = {}
  async function audit(name: string) {
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    report[name] = violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => [n.target, n.failureSummary]),
    }))
    if (process.env.ASTER_SHOTS)
      writeFileSync(process.env.ASTER_SHOTS + '/clinical-accessibility.json', JSON.stringify(report, null, 2))
    expect
      .soft(
        violations.map((v) => v.id + ' (' + v.nodes.length + ')'),
        name,
      )
      .toEqual([])
  }
  await loadQueue(page)
  await button(page, 'Margaret Wilson').click()
  await button(page, 'Supporting evidence').click()
  await audit('Source trail')
  await button(page, 'Supporting evidence').click()
  for (const tab of ['Labs', 'Meds', 'Vitals', 'Claims']) {
    await button(page, tab).click()
    await audit(tab)
  }
  await button(page, 'Review options').click()
  await button(page, 'Pre-visit brief').click()
  await audit('Visit preparation')
  await button(page, 'Done').click()
  await button(page, 'Complete review').click()
  await audit('Final decision list')
  await button(page, 'Cancel').click()
  await button(page, 'Work queue').click()
  await asUser(page, 'Daniel Kim')
  await button(page, 'Team insights').click()
  await button(page, 'Review exceptions').click()
  await audit('Manager exceptions')
})
