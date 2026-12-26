import { test, expect } from './fixture'
import { button, firstReview, asUser, loadQueue } from './helpers'
import type { Page } from '@playwright/test'
import { concurrentCharts } from '../src/fixtures/concurrent'
import { baseCharts, feedCharts } from '../src/fixtures/charts'
import { evidence } from '../src/domain/review'
import type { Chart } from '../src/domain/types'

test.describe.configure({ mode: 'parallel' })
async function capture(p: Page, name: string) {
  if (!process.env.ASTER_SHOTS) return
  await p.mouse.move(0, 0)
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: process.env.ASTER_SHOTS + '/' + name + '.png', animations: 'disabled' })
}

test('Dated notes, source links, lab values and claim rows are connected', async ({ page: p }) => {
  test.setTimeout(100000)
  await p.setViewportSize({ width: 1536, height: 1024 })
  await firstReview(p)
  const record = p.locator('.record')
  await expect(record.getByRole('heading', { name: 'Encounters' })).toBeVisible()
  await expect(record.getByText('Westlake Family Health', { exact: true })).toBeVisible()
  await capture(p, 'primary')
  await record.getByRole('button', { name: /Endocrinology/ }).click()
  await expect(record.getByText('Daniel Chen, MD', { exact: true })).toBeVisible()
  await expect(record.locator('article')).toContainText('Electronically signed')
  await button(p, 'Expand patient chart').click()
  await expect(p.getByRole('heading', { name: 'Condition review' })).not.toBeVisible()
  await capture(p, 'expanded')
  await button(p, 'Restore split view').click()
  await button(p, 'Next evidence').click()
  const selected = record.locator('.located')
  await expect(selected).toContainText('Hemoglobin A1c')
  await expect(selected).toContainText('8.7 H')
  await expect(selected).toContainText('8.4 H')
  await expect(selected).toContainText('8.1 H')
  await capture(p, 'labs')
  await p.getByRole('button', { name: /Evidence 3 • Medication/ }).click()
  await expect(selected).toContainText('Insulin glargine')
  await capture(p, 'meds')
  await record.getByRole('button', { name: 'Apixaban', exact: true }).click()
  await expect(p.locator('.condition.active')).toContainText('I48.0')
  await expect(p.locator('.condition.active .excerpt')).toContainText('Apixaban')
  await expect(selected).toContainText('Apixaban')
  await button(p, 'Vitals').click()
  await expect(record.getByRole('table', { name: 'Office measurements' })).toContainText('118/68')
  await capture(p, 'vitals')
  await button(p, 'Claims').click()
  await expect(record.getByRole('table', { name: 'Risk-eligible lines' })).toContainText('CLM-730000')
  await record.getByRole('button', { name: 'CLM-730000' }).click()
  await expect(p.locator('.condition.active .excerpt')).toContainText('CLM-730000')
  await capture(p, 'claims')
  await button(p, 'Notes').click()
  await record.getByRole('button', { name: 'Filter encounters' }).click()
  await record.getByRole('button', { name: 'Prior years' }).click()
  await expect(record.locator('.encounter-item').first()).toContainText('2025')
  await record.locator('.encounter-item').first().click()
  await expect(record.locator('.source-title')).toContainText('2025')
  await p.locator('.condition.active .excerpt').click()
  await expect(selected).toContainText('CLM-730000')
})
test('Mobile charts and lab results reflow at phone and tablet widths without clipping', async ({
  page: p,
}) => {
  test.setTimeout(100000)
  await p.setViewportSize({ width: 390, height: 844 })
  await firstReview(p)
  await button(p, 'Patient chart').click()
  for (const w of [320, 360, 390, 480, 768]) {
    await p.setViewportSize({ width: w, height: 844 })
    for (const tab of ['Notes', 'Labs', 'Meds', 'Vitals', 'Claims']) {
      await button(p, tab).click()
      await expect(button(p, tab)).toHaveAttribute('aria-pressed', 'true')
      await p.locator('section.record').evaluate((e) => e.scrollIntoView({ block: 'start' }))
      if (w === 390 || w === 320) await capture(p, 'phone-' + w + '-' + tab)
      const overflow = await p.evaluate(() =>
        Array.from(
          document.querySelectorAll<HTMLElement>(
            '.record, .document-view, .results, .flow-table, .record .tabs, .reading-ribbon, .source-title',
          ),
        )
          .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2)
          .map((el) => el.className),
      )
      expect.soft(overflow, tab + ' at ' + w).toEqual([])
      if (tab === 'Labs' || tab === 'Vitals') {
        // Fitting inside the viewport does not guarantee that the date/value pair is readable.
        const broken = await p.locator('.results.cols-5 tbody td:not(:last-child)').evaluateAll((cells) => {
          if (!cells.length) return ['No measurements rendered']
          return cells
            .filter((cell) => {
              const range = document.createRange()
              range.selectNodeContents(cell)
              const lineHeight = parseFloat(getComputedStyle(cell).lineHeight)
              const heading = getComputedStyle(cell, '::before')
              const expected = heading.content === 'none' ? 0 : parseFloat(heading.lineHeight)
              return (
                range.getBoundingClientRect().height > lineHeight * 1.25 ||
                cell.clientHeight > expected + lineHeight + 18
              )
            })
            .map((cell) => cell.getAttribute('data-heading') + ' ' + cell.textContent)
        })
        expect.soft(broken, 'Split measurements in ' + tab + ' at ' + w).toEqual([])
      }
    }
  }
})
test('Eligibility filter exposes the unsigned consult and blocks the associated addition', async ({
  page: p,
}) => {
  await loadQueue(p)
  await asUser(p, 'Daniel Kim')
  await p.getByRole('searchbox').fill('Donna Ruiz')
  await button(p, 'Donna Ruiz').click()
  await button(p, 'Filter encounters').click()
  await p.locator('.filter-encounters').getByRole('button', { name: 'Eligibility issues' }).click()
  await expect(p.locator('.encounter-item')).toHaveCount(1)
  await p.locator('.encounter-item').click()
  await expect(button(p, 'Unsigned')).toBeVisible()
  await p.locator('.record .linked-text').first().click()
  await expect(button(p, 'Add to claim')).toBeDisabled()
  await button(p, 'Unsigned').click()
  await expect(p.getByText('Encounter eligibility', { exact: true })).toBeInViewport()
  await capture(p, 'unsigned')
})

if (process.env.ASTER_CORPUS === '1') {
  const groups = [
    ...Array.from({ length: 8 }, (_, i) => baseCharts.slice(10 * i, 10 * (i + 1))),
    feedCharts,
    concurrentCharts,
  ]
  for (const [i, charts] of groups.entries()) {
    test('Rendered evidence for ' + charts[0].id + ' through ' + charts.at(-1)!.id, async ({ page: p }) => {
      test.setTimeout(720000)
      const problems: string[] = []
      p.on('pageerror', (e) => problems.push(e.message))
      p.on('console', (e) => {
        if (['error', 'warning'].includes(e.type())) problems.push(e.text())
      })
      await p.setViewportSize({ width: i % 2 ? 1280 : 1536, height: i % 2 ? 768 : 1024 })
      await loadQueue(p)
      await asUser(p, 'Daniel Kim')
      if (charts === feedCharts) {
        await button(p, 'Data imports').click()
        await button(p, 'Simulated feed').click()
        for (const c of charts) {
          await expect(p.locator('.intake-side')).toContainText(c.name)
          await button(p, 'Import one now').click()
        }
        await expect(p.getByText('Feed complete')).toBeVisible()
      }
      for (const c of charts) await checkRecord(p, c)
      expect(problems).toEqual([])
    })
  }
}
async function checkRecord(p: Page, c: Chart) {
  const url = './#/review/' + c.id + '?from=queue'
  await p.goto(url)
  await expect(p.locator('.patient-id h2')).toHaveText(c.name)
  await expect(p.locator('.condition')).toHaveCount(c.findings.length)
  const selected = p.locator('.record .located')
  let citations = 0
  for (const f of c.findings) {
    const row = p.locator('[data-finding="' + f.id + '"]')
    const title = row.locator('.condition-summary')
    if ((await title.getAttribute('aria-expanded')) !== 'true') await title.click()
    const refs = evidence(c, f)
    for (const [j, ref] of refs.entries()) {
      if (j > 0) await button(p, 'Next evidence').click()
      const label = [c.name, f.code, j, ref.doc.title].join(' • ')
      await expect(selected, label).toHaveAttribute('data-line', ref.line.id)
      await expect(row.locator('.evidence-label small'), label).toHaveText(j + 1 + ' of ' + refs.length)
      await expect(selected, label).toBeInViewport()
      await expect(row.locator('.excerpt'), label).toContainText(ref.line.text.replaceAll(' | ', ' • '))
      const shown = await selected.innerText()
      const normalize = (s: string) => s.toLowerCase().replace(/[\s|.]+/g, '')
      expect.soft(normalize(shown), label).toContain(normalize(ref.line.text))
      citations++
    }
  }
  console.log('VERIFIED', c.id, c.findings.length, citations)
}
