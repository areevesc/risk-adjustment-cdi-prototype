// Compare the TypeScript estimates with a local copy of the original CMS 2026
// Python model. Takes the path containing software/CMS_HCC_v28. No network I/O.
import { build } from 'esbuild'
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
if (!process.argv[2]) throw Error('Pass the folder containing the extracted CMS software directory.')
const work = await mkdtemp(join(tmpdir(), 'aster-cms-'))
try {
  const out = join(work, 'compare.mjs')
  await build({
    stdin: {
      contents:
        "export {baseCharts,feedCharts} from './src/fixtures/charts';export {score} from './src/domain/risk'",
      resolveDir: process.cwd(),
    },
    outfile: out,
    platform: 'node',
    format: 'esm',
    bundle: true,
  })
  const { baseCharts, feedCharts, score } = await import(pathToFileURL(out))
  const tests = []
  for (const c of [...baseCharts, ...feedCharts]) {
    for (const set of [c.findings.filter((f) => f.claim), c.findings]) {
      tests.push({ dob: c.dob, sex: c.sex, codes: set.map((f) => f.code) })
    }
  }
  for (const sex of ['F', 'M'])
    for (const codes of [
      ['D66'],
      ['D67'],
      ['I10'],
      ['E11.22', 'E11.65', 'I50.32', 'I50.33', 'J44.9', 'N18.32', 'N18.4'],
      ['E11.311', 'E11.621', 'E66.01', 'F33.1', 'I50.33', 'J44.9', 'N18.4'],
    ]) {
      tests.push({ dob: '1951-02-01', sex, codes })
    }
  const { mappings } = JSON.parse(await readFile('src/domain/cms-model.json', 'utf8'))
  const codes = Object.keys(mappings)
  for (let i = 0; i < 72; i++) {
    tests.push({
      dob: 1925 + (i % 36) + '-01-06',
      sex: i % 2 ? 'F' : 'M',
      codes: Array.from({ length: (i % 16) + 1 }, (_, j) => codes[(i * 7919 + j * 613) % codes.length]),
    })
  }
  const expected = tests.map((t, i) => ({
    id: i + 1,
    dob: t.dob,
    sex: t.sex,
    codes: t.codes,
    score: score(t, t.codes).total,
  }))
  await writeFile(join(work, 'tests.json'), JSON.stringify(expected))
  const run = spawnSync(
    'python',
    ['-W', 'ignore', resolve('scripts/verify-model.py'), resolve(process.argv[2]), work],
    { encoding: 'utf-8', stdio: 'inherit' },
  )
  if (run.status !== 0) process.exitCode = run.status ?? 1
} finally {
  await rm(work, { recursive: true, force: true })
}
