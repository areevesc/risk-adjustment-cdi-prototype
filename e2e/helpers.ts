import { type Page, expect } from '@playwright/test'
export const button = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
export async function asUser(p: Page, name: string) {
  await p
    .getByRole('button', { name: /^Switch workspace/ })
    .filter({ visible: true })
    .first()
    .click()
  await p.getByRole('dialog').getByText(name, { exact: true }).click()
  await expect(p.locator('.profile strong')).toHaveText(name)
  const dismiss = button(p, 'Dismiss message')
  if (await dismiss.isVisible()) await dismiss.click()
}
export async function loadQueue(p: Page) {
  await p.goto('./')
  await expect(p.getByRole('heading', { name: 'Work queue' })).toBeVisible()
}
export async function firstReview(p: Page) {
  await loadQueue(p)
  await button(p, 'Margaret Wilson').click()
  await expect(button(p, 'Validate')).toBeEnabled()
}
export async function processFirst(p: Page) {
  for (let i = 0; i < 3; i++) await button(p, 'Validate').click()
  await button(p, 'Delete').click()
  await p.getByRole('checkbox').check()
  await button(p, 'Stage deletion').click()
  await button(p, 'Add to claim').click()
  await button(p, 'Disagree').click()
  await p.getByLabel('Not enough MEAT').check()
  await button(p, 'Save decision').click()
  await button(p, 'Yes').click()
  await button(p, 'Review decisions').click()
  await button(p, 'Confirm completion').click()
  await expect(p.getByRole('heading', { name: 'Work queue' })).toBeVisible()
}
