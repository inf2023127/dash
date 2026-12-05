#!/usr/bin/env node
// Build the two downloadable bundles: a classroom kit and a source archive.
//
//   npm run dist
//
// Why a script instead of a manual zip: the kit has to stay byte-identical to what
// `npm run build` just produced, it must not pick up local junk, and the launchers
// need platform-correct line endings / file modes that are easy to lose by hand.
//
// Everything it writes is gitignored (see .gitignore); the script exits non-zero if
// any of its own invariants fail, so a broken bundle is never silently produced.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const kitDir = path.join(root, 'download')
const srcDir = path.join(kitDir, 'source')
const built = path.join(root, 'dist', 'index.html')
const kitZip = path.join(root, 'Data-Dash-kit.zip')
const srcZip = path.join(root, 'Data-Dash-source.zip')
const template = path.join(root, 'dist-kit')

const fail = (msg) => {
  console.error(`✗ ${msg}`)
  process.exit(1)
}
const step = (msg) => console.log(`• ${msg}`)

// ── 1. the build must exist and be self-contained ────────────────────────────
if (!fs.existsSync(built)) fail('dist/index.html is missing — run `npm run build` first')
const html = fs.readFileSync(built, 'utf8')
const bytes = Buffer.byteLength(html)
// A single-file build must not point at sibling asset files; if it does, the zip
// would be a broken download for anyone opening it offline.
const external = html.match(/\b(?:src|href)="\/(?!\/)[^"]*"/g) || []
if (external.length) fail(`the build still references external files: ${external.slice(0, 3).join(', ')}`)
if (!html.includes('id="root"')) fail('the build has no #root mount point')
if (html.length < 100_000) fail(`the build looks too small (${bytes} B) to contain the game`)
step(`build is self-contained (${(bytes / 1024).toFixed(1)} kB, no external assets)`)

// ── 2. lay out the kit from scratch ──────────────────────────────────────────
fs.rmSync(kitDir, { recursive: true, force: true })
fs.mkdirSync(srcDir, { recursive: true })
fs.copyFileSync(built, path.join(kitDir, 'Data-Dash.html'))
// Same bytes both ways — the zip is worthless if the copy drifted.
if (!fs.readFileSync(path.join(kitDir, 'Data-Dash.html')).equals(fs.readFileSync(built)))
  fail('the copied Data-Dash.html does not match dist/index.html')
step('copied dist/index.html → Data-Dash.html (identical bytes)')

for (const f of ['READ-ME-FIRST.txt', 'Start (Mac-Linux).command', 'Start (Windows).bat']) {
  fs.copyFileSync(path.join(template, f), path.join(kitDir, f))
}
// Windows needs CRLF in .bat; editors and git happily give us LF.
const bat = path.join(kitDir, 'Start (Windows).bat')
fs.writeFileSync(bat, fs.readFileSync(bat, 'utf8').replace(/\r?\n/g, '\r\n'))
const crlf = fs.readFileSync(bat, 'utf8').match(/\r\n/g)?.length ?? 0
if (crlf < 5 || /\r\n/.test(fs.readFileSync(bat, 'utf8').replace(/\r\n/g, '')))
  fail('Start (Windows).bat is not uniformly CRLF')
fs.chmodSync(path.join(kitDir, 'Start (Mac-Linux).command'), 0o755)
step(`launchers ready (bat: ${crlf} CRLF lines, .command: mode 755)`)

// ── 3. the source tree, from git so only tracked files travel ────────────────
// `git archive` is the guarantee: no node_modules, no dist, no .env, no notes.
execFileSync('git', ['archive', '--format=tar', 'HEAD', '-o', '/tmp/datadash-src.tar'], { cwd: root })
execFileSync('tar', ['-x', '-f', '/tmp/datadash-src.tar', '-C', srcDir], { cwd: root })
fs.rmSync('/tmp/datadash-src.tar', { force: true })
const shipped = fs.readdirSync(srcDir)
if (shipped.includes('node_modules') || shipped.includes('dist'))
  fail('the source export picked up node_modules or dist')
if (!shipped.includes('package.json') || !shipped.includes('src'))
  fail('the source export is missing package.json or src/')
step(`source exported from git HEAD (${shipped.length} top-level entries)`)

// ── 4. zip, then read the archives back ──────────────────────────────────────
const zip = (out, cwd) => {
  fs.rmSync(out, { force: true })
  execFileSync('zip', ['-r', '-q', out, '.'], { cwd, stdio: 'inherit' })
}
zip(kitZip, kitDir)
zip(srcZip, srcDir)
for (const z of [kitZip, srcZip]) {
  const listing = execFileSync('unzip', ['-t', z], { encoding: 'utf8' })
  if (!/No errors detected/.test(listing)) fail(`${path.basename(z)} failed its integrity test`)
}
const kitNames = execFileSync('unzip', ['-Z1', kitZip], { encoding: 'utf8' }).split('\n')
for (const need of ['Data-Dash.html', 'READ-ME-FIRST.txt', 'Start (Windows).bat', 'Start (Mac-Linux).command', 'source/package.json'])
  if (!kitNames.includes(need)) fail(`the kit zip has no ${need}`)
step('both zips verified (integrity + required members)')

const kb = (p) => (fs.statSync(p).size / 1024).toFixed(0) + ' kB'
console.log(`\nDIST RESULT: OK\n  Data-Dash-kit.zip     ${kb(kitZip)}  (game + README + launchers + source/)\n  Data-Dash-source.zip  ${kb(srcZip)}  (source only)`)
