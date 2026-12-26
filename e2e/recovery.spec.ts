import { expect, test } from './fixture'
import { asUser, button, loadQueue } from './helpers'

test('A discarded CDI tab releases its chart without losing the previous coding decision', async ({
  page,
  context,
}) => {
  test.setTimeout(90000)
  await loadQueue(page)
  test.skip(!(await page.evaluate(() => !!navigator.locks)), 'Legacy browsers use the lease timeout')
  await button(page, 'Margaret Wilson').click()
  await button(page, 'Validate').click()
  await expect(page.getByText('1 of 7 reviewed')).toBeVisible()
  await button(page, 'Work queue').click()
  const cdi = await context.newPage()
  // Simulate a document being discarded before the pagehide handler runs.
  await cdi.addInitScript(() => {
    window.addEventListener('pagehide', (event) => event.stopImmediatePropagation(), true)
  })
  await loadQueue(cdi)
  await asUser(cdi, 'Maya Torres')
  await cdi.locator('.cdi-work .tabs button').filter({ hasText: 'Retrospective' }).click()
  await cdi.getByRole('searchbox').fill('Wilson')
  await button(cdi, 'Margaret Wilson').click()
  await expect(button(cdi, 'No clarification needed')).toBeEnabled()
  await button(page, 'Margaret Wilson').click()
  await expect(page.getByText(/Maya Torres has this chart open/)).toBeVisible()
  await expect(button(page, 'Validate')).toHaveCount(0)
  await expect(button(cdi, 'No clarification needed')).toBeEnabled()
  await cdi.close()
  await button(page, 'Open for review').click({ timeout: 10000 })
  await expect(button(page, 'Validate')).toBeEnabled()
  await expect(page.getByText('1 of 7 reviewed')).toBeVisible()
  await expect(page.locator('.condition.active')).toContainText('I48.0')
})
