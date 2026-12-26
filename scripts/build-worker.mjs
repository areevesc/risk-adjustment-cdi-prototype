import { build } from 'esbuild'
import { readdir, readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises'
import { extname, relative, sep } from 'node:path'
import { existsSync } from 'node:fs'

const types = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.html': 'text/html; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
}
const assets = {}
for (const name of await readdir('dist', { recursive: true, withFileTypes: true })) {
  if (!name.isFile()) continue
  const path = name.parentPath + '/' + name.name
  // The standalone training video is distributed by GitHub Pages only.
  if (relative('dist', path).startsWith('video' + sep)) continue
  const mime = types[extname(name.name)]
  if (!mime) throw Error('Missing MIME type for ' + path)
  assets[path.slice(4)] = [mime, (await readFile(path)).toString('base64')]
}
if (!assets['/index.html']) throw Error('Build the client with Vite first.')
const manifest = '.openai/hosting.json'
const config = existsSync(manifest) ? JSON.parse(await readFile(manifest, 'utf8')) : { d1: 'DB', r2: null }
if (config.d1 !== 'DB' || config.static) throw Error('Expected a server project with the DB binding.')
// The Sites Worker is self-contained. Vite always cleans the generated dist/
// before this build. Never place user files in that directory.
const result = await build({
  entryPoints: ['worker/index.ts'],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  platform: 'browser',
  write: false,
  define: { ASTER_ASSETS: JSON.stringify(assets) },
})
await rm('dist', { recursive: true })
await mkdir('dist/server', { recursive: true })
await mkdir('dist/.openai', { recursive: true })
await writeFile('dist/server/index.js', result.outputFiles[0].contents)
await writeFile('dist/' + manifest, JSON.stringify(config, null, 2) + '\n')
await cp('drizzle', 'dist/drizzle', { recursive: true })
console.log(
  'Site built with ' +
    Object.keys(assets).length +
    ' embedded files, ' +
    result.outputFiles[0].contents.length +
    ' bytes and binding DB.',
)
if (!config.project_id)
  console.log('Local verification build only. A registered Sites project ID is required for release.')
