import { test, expect } from './fixture'
import { asUser } from './helpers'
import { existsSync } from 'node:fs'
const path = process.env.ASTER_SHOTS
const routes = (process.env.ASTER_ROUTES || 'queue').split(',')
for (const route of routes)
  test('Responsive layout ' + route, async ({ page }) => {
    test.setTimeout(90000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type()) && !m.text().includes('DevTools')) errors.push(m.text())
    })
    await page.goto('./')
    await expect(page.getByRole('heading', { name: 'Work queue' })).toBeVisible()
    if (['team', 'imports', 'exports', 'admin'].includes(route)) {
      await asUser(page, route === 'admin' ? 'Ava Morgan' : 'Daniel Kim')
    }
    if (route === 'review') await page.getByRole('button', { name: 'Margaret Wilson', exact: true }).click()
    else if (route !== 'queue') await page.goto('./#/' + (route === 'admin' ? 'settings' : route))
    const titles: Record<string, string> = {
      queue: 'Work queue',
      team: 'Team insights',
      stats: 'My stats',
      review: 'Retrospective coding',
      cdi: 'CDI review',
      'cdi/concurrent': 'CDI review',
      'queue/concurrent': 'Work queue',
      'cdi/retrospective': 'CDI review',
      'follow-up': 'Follow-up',
      audits: 'Audits',
      settings: 'Settings',
      admin: 'Settings',
      imports: 'Data imports',
      exports: 'Exports',
      help: 'Help & resources',
    }
    await expect(page.getByRole('heading', { name: titles[route], exact: true }).first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const sizes = process.env.ASTER_WIDTHS?.split(',').map(Number) || [
      1536, 1440, 1280, 1180, 1024, 970, 900, 768, 700, 480, 390, 360, 320,
    ]
    for (const w of sizes) {
      const h = w === 1536 ? 1024 : w === 390 ? 844 : w < 900 ? 886 : 900
      await page.setViewportSize({ width: w, height: h })
      await page.evaluate(
        () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      )
      const problems = await page.evaluate(() => {
        const issues: string[] = []
        if (document.documentElement.scrollWidth > window.innerWidth + 1)
          issues.push('Page exceeds viewport by ' + (document.documentElement.scrollWidth - window.innerWidth))
        for (const el of document.querySelectorAll<HTMLElement>(
          '.navgroup button,.profile-copy>small,h1,h2,.q-row>div,.button,.metric-title,.patient button,.q-toolbar .tabs,.q-tools,main',
        )) {
          if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2)
            issues.push(
              el.className +
                ' ' +
                el.textContent?.slice(0, 30) +
                ' over by ' +
                (el.scrollWidth - el.clientWidth),
            )
        }
        return issues
      })
      if (path && existsSync(path))
        await page.screenshot({ path: path + '/' + route + '-' + w + '.png', animations: 'disabled' })
      expect.soft(problems, 'Issues at ' + w).toEqual([])
    }
    expect(errors).toEqual([])
  })
