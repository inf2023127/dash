// Shell smoke test: the React screens are rendered outside a browser, with a
// stubbed device storage, to prove that a roster in storage can never blank the
// app. The maze itself is covered by scripts/render-test.mjs.
import { build } from 'esbuild'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)

let fails = 0
const fail = (m) => {
  fails++
  console.error('  ✗ ' + m)
}
const ok = (m) => console.log('  ✓ ' + m)

const KEY = 'datadash-profiles'
const PACK = 'datadash-classroom:p-t'
const roster = (activeId, profiles) => JSON.stringify({ v: 1, activeId, profiles })
const student = { id: 'p-a', name: 'Maria', kind: 'student', hi: 1200, unlocked: 2, runs: 4, last: 1, teacher: 'p-t', q: { seen: { 'cq-1': 3 }, fail: { 'cq-1': 2 }, last: 'cq-1' } }
const teacher = { id: 'p-t', name: 'Ms Danai', kind: 'educator', hi: 90, unlocked: 3, runs: 1, last: 2, teacher: '', q: { seen: {}, fail: {} } }

let store = {}
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v)
  },
  removeItem: (k) => {
    delete store[k]
  },
}
// the few browser globals the shell touches on the way in; effects never run here
globalThis.window = globalThis
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
globalThis.location = { reload() {}, href: 'http://localhost/', search: '' }
globalThis.document = { documentElement: { style: {}, classList: { add() {}, remove() {} } }, addEventListener() {}, removeEventListener() {}, createElement: () => ({ style: {}, setAttribute() {} }) }

await build({
  entryPoints: ['src/App.tsx'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  jsx: 'automatic',
  loader: { '.css': 'empty' },
  outfile: 'scripts/.app-render.cjs',
  define: { 'process.env.NODE_ENV': '"production"' },
})
const React = require('react')
const { renderToString } = require('react-dom/server')
const App = require('./.app-render.cjs').default

/**
 * `checks` are alternative wordings: the same fact has to show in whichever
 * language this run picked (the suite also runs with DASH_LANG=el), so no test
 * may pin English copy. The catalog guard covers the translations themselves.
 */
const render = (label, checks) => {
  let html = ''
  try {
    html = renderToString(React.createElement(App))
  } catch (e) {
    fail(`${label} threw: ${e && e.message}`)
    return ''
  }
  if (html.length < 2000) fail(`${label} rendered almost nothing (${html.length} chars)`)
  for (const c of checks) {
    const alts = Array.isArray(c) ? c : [c]
    const hit = alts.find((t) => html.includes(t))
    if (hit) ok(`${label} shows ${JSON.stringify(hit)}`)
    else fail(`${label} is missing any of ${JSON.stringify(alts)}`)
  }
}

// The roster is cached in the module, exactly as in the browser, so the first
// render is the one that sees an empty device — migration before anything else.
// 1. a device that never saw profiles: the old save is folded into a player
store = {}
store['datadash-save'] = JSON.stringify({ hi: 4321, unlocked: 3 })
render('the title screen after migrating an old save', ['4321'])

// 2. junk in storage must degrade, not white-screen
store = {}
store[KEY] = '{{ not json'
render('the title screen with an unreadable roster', [['NEW GAME', 'ΝΕΟ ΠΑΙΧΝΙΔΙ']])

// 3. a classmate on stage: their name and kind, and the entry to the roster
store = {}
store[KEY] = roster(student.id, [student, teacher])
store[PACK] = JSON.stringify({
  mode: 'only',
  questions: [
    {
      id: 'cq-1',
      q: 'Which password is hardest to guess?',
      topic: 'Passwords',
      cats: ['auth'],
      options: ['sunshine1', 'Xk9#Lm2q', 'qwerty12345'],
      correct: 1,
      why: 'Mixed case, digits and a symbol with no words in them.',
    },
  ],
})
render('the title screen with a classmate signed in', [
  'Maria',
  ['CLASSMATE', 'ΣΥΜΜΑΘΗΤΗΣ'],
  ['SWITCH PROFILE', 'ΑΛΛΑΓΗ ΠΡΟΦΙΛ'],
  // a classmate gets a read-only look at the pack, so the entry is not called educator mode
  ['MY TEACHER’S PACK', 'ΤΟ ΠΑΚΕΤΟ ΤΟΥ ΚΑΘΗΓΗΤΗ ΜΟΥ'],
])

// 4. an educator on stage sees their own role, and the same roster entry
store[KEY] = roster(teacher.id, [student, teacher])
render('the title screen with an educator signed in', [
  'Ms Danai',
  ['EDUCATOR', 'ΕΚΠΑΙΔΕΥΤΗΣ'],
  ['EDUCATOR MODE', 'ΛΕΙΤΟΥΡΓΙΑ ΕΚΠΑΙΔΕΥΤΗ'],
])

// 5. a profile that cannot exist is repaired before it reaches the screen
store = {}
store[KEY] = roster('p-zombie', [
  { id: 'bad', name: 42, kind: 'wizard', hi: 'lots', unlocked: -9, runs: null, q: 'nope' },
])
render('the title screen with an impossible profile', [['PLAYER', 'ΠΑΙΚΤΗΣ']])

console.log(fails ? `\nAPP RENDER RESULT: FAIL (${fails})` : '\nAPP RENDER RESULT: OK')
process.exit(fails ? 1 : 0)
