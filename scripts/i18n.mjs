// i18n guard-rail: every txt('…') source string must have a catalog entry,
// and every catalog entry must still be referenced by the code.
// Also sanity-checks the Greek values (no stray non-Greek scripts, no empty
// strings) so a translation can never render as a blank label.
import { build } from 'esbuild'
import { createRequire } from 'module'
import ts from 'typescript'
import fs from 'fs'
import path from 'path'

const require = createRequire(import.meta.url)
const SRC = 'src'

await build({
  entryPoints: [path.join(SRC, 'game/i18n-greek.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'scripts/.i18n.cjs',
})
const { EL, EN } = require('./.i18n.cjs')

// Strings deliberately identical in both languages: urls, passwords, handles,
// brand/product names, single tiles, numbers and score deltas.
const NO_TRANSLATE = [
  /^https?:/,
  /^www\./,
  /(?:^|\s)[\w-]+\.(com|net|org|xyz|win|ru|site|online|shop|click|io)(?:\/|$|\s)/,
  /^[A-Za-z]$/, // single tile glyphs / unit suffixes: A, s
  /^[+#\-]?\d+([.,]\d+)?( ?(XP|xp|credits|s|δευτ\.))?$/, // numbers / deltas
  /^[^a-zA-Z\u0370-\u03ff]{2,}$/, // symbols only
  /^rgba?\(|^#[0-9a-fA-F]{3,8}$|\d+px|sans-serif/, // css values
  /^M\d/, // svg path data
  /^(Troll\$42|Mn7!qRz|Xk9#Lm2|Vb3@Zk9|Qw8!Rx4|Mn5\$Tt7|Gh4#Pq2|Zx9!Wm6|Kt3@Vb8|blue123|sunshine|password|dragon|admin|qwerty|love123|12345|2015|mybirthday2014|Xk9\$Mn7!Pqz|20150314)$/, // challenge values
  /^(DATA|-DASH|DATA-DASH|BLINKY|PINKY|INKY|CLYDE|VPN|HTTPS|EXIF|ACR|GPS|URL|PII|AI|Wi-Fi|Snap Map|Viber|Discord|TikTok|Instagram|FaceAnime App|PopFilter App|Transit WiFi Portal|TV Setup Assistant|Gamer_X|Unknown_User|Sam|Alex|Nick|Jake)$/, // brands / names / acronyms
  /^(Gamer_X|Unknown_User) \(/, // handles keep their shape in both languages
  /^MegaMart Rewards$/, // brand name
  /^[A-Z] \+\d+$/, // entropy tile score pops: A +100
  /^L — English \/ Ελληνικά$/ // this row is bilingual by design
]
const needsNoTranslation = (s) => NO_TRANSLATE.some((re) => re.test(s))

const files = []
const walk = (d) =>
  fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name)
    if (e.isDirectory()) walk(f)
    else if (/\.(ts|tsx)$/.test(e.name) && !/i18n/.test(e.name)) files.push(f)
  })
walk(SRC)

const used = new Map() // source string → [file:line]
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8')
  const sf = ts.createSourceFile(f, src, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX)
  const visit = (n) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'txt') {
      const a = n.arguments[0]
      if (a && ts.isStringLiteralLike(a)) {
        const at = `${f}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`
        const list = used.get(a.text) || []
        list.push(at)
        used.set(a.text, list)
      } else {
        console.error(`  ✗ txt() without a literal argument in ${f}`)
        process.exitCode = 1
      }
    }
    n.forEachChild(visit)
  }
  visit(sf)
}

let bad = 0
const fail = (m) => {
  bad++
  console.error('  ✗ ' + m)
}
const ok = (m) => console.log('  ✓ ' + m)

const greek = /[\u0370-\u03FF\u1F00-\u1FFF]/
const latin = /[a-zA-Z]/

// 1) coverage: English sources need EL, Greek sources need EN
const missing = []
for (const [src, at] of used) {
  const isGrSrc = greek.test(src)
  const entry = isGrSrc ? EN[src] : EL[src]
  if (entry === undefined || entry === '') {
    if (!needsNoTranslation(src)) missing.push([src, isGrSrc, at[0]])
  } else if (!isGrSrc && !greek.test(entry) && !needsNoTranslation(entry)) {
    missing.push([src + '  →  ' + entry, false, at[0]])
  }
}
if (missing.length) {
  for (const [s, gr, at] of missing) fail(`no ${gr ? 'English' : 'Greek'} for ${at}  ${JSON.stringify(s.slice(0, 70))}`)
} else ok(`all ${used.size} txt() sources covered (${[...used.keys()].filter((s) => needsNoTranslation(s)).length} intentionally shared)`)

// 2) orphans: catalog entries no longer referenced anywhere (stale strings)
const orphanEL = Object.keys(EL).filter((k) => !used.has(k))
const orphanEN = Object.keys(EN).filter((k) => !used.has(k))
if (orphanEL.length || orphanEN.length) {
  for (const k of orphanEL.slice(0, 20)) fail(`EL orphan: ${JSON.stringify(k.slice(0, 70))}`)
  for (const k of orphanEN.slice(0, 20)) fail(`EN orphan: ${JSON.stringify(k.slice(0, 70))}`)
} else ok('no orphan catalog entries')

// 3) Greek values must not contain alien scripts or empty output
let weird = 0
for (const [k, v] of Object.entries(EL)) {
  if (typeof v !== 'string' || v.trim() === '') {
    fail(`empty Greek value for ${JSON.stringify(k.slice(0, 50))}`)
    continue
  }
  const junk = v.match(/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\u0400-\u04ff]/g)
  if (junk) {
    weird++
    fail(`non-Greek/Latin script in ${JSON.stringify(k.slice(0, 40))} → ${junk.join('')}`)
  }
  if (/\{\{|\}\}|%s|%d|\\n/.test(v) && !/\{\{|\}\}|%s|%d|\\n/.test(k)) fail(`placeholder mismatch in ${JSON.stringify(k.slice(0, 40))}`)
}
if (!weird) ok(`Greek values are clean (${Object.keys(EL).length} entries)`)

// 4) untranslated-but-shared strings must be intentional, listed for review
const shared = [...used.keys()].filter((s) => !EL[s] && !EN[s] && !needsNoTranslation(s))
if (shared.length) for (const s of shared) fail(`untranslated & unexpected: ${JSON.stringify(s.slice(0, 60))}`)

const stats = `distinct sources: ${used.size} · EL: ${Object.keys(EL).length} · EN: ${Object.keys(EN).length}`
if (bad) {
  console.log('\n' + stats)
  console.error(`\nI18N RESULT: ${bad} problem(s)`)
  process.exit(1)
}
console.log('  · ' + stats)
console.log('\nI18N RESULT: OK')
