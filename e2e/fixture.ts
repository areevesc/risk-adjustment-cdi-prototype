import { test as base } from '@playwright/test'
import { existsSync } from 'node:fs'
import { resolve, sep } from 'node:path'
export { expect } from '@playwright/test'
// Exercise the exact GitHub Pages output without a second preview server.
// Set ASTER_TEST_URL for a real deployed build or a development server.
export const test = base.extend<{ assets: void }>({
  assets: [
    async ({ context }, use) => {
      if (!process.env.ASTER_TEST_URL) {
        const out = resolve('dist')
        if (!existsSync(resolve(out, 'index.html')))
          throw Error('Run GITHUB_PAGES=true npm run build before the browser tests.')
        await context.route('**/*', async (route) => {
          const url = new URL(route.request().url())
          const root = '/risk-adjustment-cdi-prototype/'
          if (url.origin !== 'https://aster.test' || !url.pathname.startsWith(root)) return route.abort()
          const path = resolve(out, url.pathname.slice(root.length) || 'index.html')
          if (!path.startsWith(out + sep) || !existsSync(path))
            return route.fulfill({ status: 404, body: 'Not found' })
          await route.fulfill({ path })
        })
      }
      await use()
    },
    { auto: true },
  ],
})
