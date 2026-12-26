// Exercise the actual GitHub Pages build over HTTP, including range requests.
// Run after GITHUB_PAGES=true npm run build.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { chromium, devices } from '@playwright/test'
import { preview } from 'vite'

const base = '/risk-adjustment-cdi-prototype/'
const hash = async (path) => {
  const value = createHash('sha256')
  for await (const chunk of createReadStream(path)) value.update(chunk)
  return value.digest('hex')
}
const server = await preview({ base, preview: { host: '127.0.0.1', port: 0, open: false } })
const root = new URL(base, server.resolvedUrls.local[0])
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.ASTER_CHROMIUM || undefined })
  const page = await browser.newPage({ ...devices['iPhone 13'], acceptDownloads: true })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.url())
  })
  await page.goto(new URL('#/help', root).href)
  const href = await page.getByRole('link', { name: /coding and CDI walkthrough/ }).getAttribute('href')
  const watch = new URL(href, root)
  assert.equal(watch.pathname, base + 'video/')
  const video = page.locator('video')
  const picker = page.getByRole('combobox', { name: 'Jump to a chapter' })
  const ready = async (width) => {
    await page.waitForFunction((width) => {
      const v = document.querySelector('video')
      return v.videoWidth === width && v.readyState >= 1 && !v.seeking
    }, width)
    assert.ok(await video.evaluate((v) => !v.error && v.playsInline && v.controls))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  }
  const at = async (time) => {
    await page.waitForFunction((time) => {
      const v = document.querySelector('video')
      return v.readyState >= 2 && !v.seeking && v.currentTime >= time - 0.05 && v.currentTime < time + 2
    }, time)
  }
  async function verifyDownload(name) {
    const link = page.locator('.download')
    const path = 'public/video/' + name
    const size = (await stat(path)).size
    const url = await link.evaluate((a) => a.href)
    assert.equal(new URL(url).origin, watch.origin)
    const range = await fetch(url, { headers: { Range: 'bytes=0-1' } })
    assert.equal(range.status, 206)
    assert.equal(range.headers.get('content-range'), 'bytes 0-1/' + size)
    assert.equal((await range.arrayBuffer()).byteLength, 2)
    const [file] = await Promise.all([page.waitForEvent('download'), link.click()])
    assert.equal(file.suggestedFilename(), name)
    assert.equal(await hash(await file.path()), await hash(path))
    console.log(name, size, 'bytes, identical download')
    await file.delete()
  }
  await page.goto(watch.href + '#retrospective-cdi', { waitUntil: 'domcontentloaded' })
  await ready(1920)
  await at(14.767)
  assert.ok(await video.evaluate((v) => v.paused))
  await video.evaluate((v) => {
    for (const track of v.textTracks)
      if (track.kind === 'captions' || track.kind === 'chapters') track.mode = 'hidden'
  })
  await page.waitForFunction(() => {
    const tracks = Array.from(document.querySelector('video').textTracks)
    return (
      tracks.some((t) => t.kind === 'captions' && t.cues?.length) &&
      tracks.some((t) => t.kind === 'chapters' && t.cues?.length)
    )
  })
  const timeline = await video.evaluate((v) => {
    const track = (kind) => Array.from(v.textTracks).find((t) => t.kind === kind)
    return {
      chapters: Array.from(track('chapters').cues, (cue) => cue.startTime),
      captions: Array.from(track('captions').cues, (cue) => [cue.startTime, cue.endTime]),
      duration: v.duration,
    }
  })
  const options = await picker
    .locator('option[data-chapter]')
    .evaluateAll((items) => items.map((o) => ({ name: o.dataset.chapter, value: o.value })))
  assert.equal(timeline.chapters.length, 14)
  assert.deepEqual(
    timeline.chapters,
    options.map((o) => Number(o.value)),
  )
  assert.equal(timeline.captions.length, 133)
  let end = 0
  for (const [start, stop] of timeline.captions) {
    assert.ok(start >= end && start - end < 4)
    assert.ok(stop > start)
    end = stop
  }
  assert.ok(end <= timeline.duration && timeline.duration - end < 3)
  assert.ok(Math.abs(timeline.duration - 507.633) < 0.1)
  assert.ok(await video.evaluate((v) => v.videoHeight === 1080 && !v.muted && v.volume > 0 && !v.defaultMuted))
  assert.equal(new Set(options.map((o) => o.name)).size, options.length)
  assert.ok(options.some((o) => o.name === 'query'))
  assert.ok(options.some((o) => o.name === 'pre-bill'))
  assert.ok(options.some((o) => o.name === 'exports'))
  for (const option of options) {
    await picker.selectOption(option.value)
    assert.equal(new URL(page.url()).hash, '#' + option.name)
    await at(Number(option.value))
    assert.ok(await video.evaluate((v) => !v.paused))
    await video.evaluate((v) => v.pause())
  }
  await verifyDownload('Aster-CDI.mp4')
  const { width, height } = page.viewportSize()
  await video.evaluate((v) => {
    v.playbackRate = 1.25
    v.currentTime = 171
  })
  await at(171)
  await page.setViewportSize({ width: height, height: width })
  await ready(1920)
  await at(171)
  assert.ok(await video.evaluate((v) => v.paused && v.playbackRate === 1.25))
  assert.equal(
    await video.evaluate((v) => v.currentSrc),
    await page.locator('.download').evaluate((a) => a.href),
  )
  assert.equal(await hash('public/video/Aster-CDI.mp4'), await hash('public/video/Aster-CDI-wide.mp4'))
  const box = await video.boundingBox()
  assert.ok(box.width >= height - 1 && box.height >= width - 1)
  await page.locator('.controls').scrollIntoViewIfNeeded()
  await picker.selectOption({ label: '5:51 · CDI and clinician clarification' })
  await at(350.7)
  assert.ok((await video.boundingBox()).y >= -1)
  await video.evaluate((v) => {
    v.pause()
    v.currentTime = 171
  })
  await at(171)
  await video.evaluate((v) => v.play())
  await page.waitForFunction(() => document.querySelector('video').currentTime > 171.25)
  await page.setViewportSize({ width, height })
  await ready(1920)
  await page.waitForFunction(() => {
    const v = document.querySelector('video')
    return !v.paused && v.currentTime > 171.5 && v.currentTime < 180 && v.playbackRate === 1.25
  })
  // Check the browser decoded the voice track, not just the metadata.
  await page.waitForFunction(() => document.querySelector('video').webkitAudioDecodedByteCount > 0)
  await video.evaluate((v) => v.pause())
  assert.deepEqual(errors, [])
  console.log(
    'Player verified. Audio playback, deep link, chapter jumps, captions, range requests and rotation passed.',
  )
} finally {
  await browser?.close()
  await server.close()
}
