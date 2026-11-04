// Shell smoke test: the React screens are rendered outside a browser, with a
// stubbed device storage, to prove that a roster in storage can never blank the
// app. The maze itself is covered by scripts/render-test.mjs.
import { readFileSync } from 'fs'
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
const { ChallengeOverlay } = require('./.app-render.cjs')

/**
 * `checks` are alternative wordings: the same fact has to show in whichever
 * language this run picked (the suite also runs with DASH_LANG=el), so no test
 * may pin English copy. The catalog guard covers the translations themselves.
 */
const renderEl = (label, el, checks, minChars = 2000) => {
  let html = ''
  try {
    html = renderToString(el)
  } catch (e) {
    fail(`${label} threw: ${e && e.message}`)
    return ''
  }
  // the floor is for a whole screen: one overlay is a legitimately small document
  if (html.length < minChars) fail(`${label} rendered almost nothing (${html.length} chars)`)
  for (const c of checks) {
    const alts = Array.isArray(c) ? c : [c]
    const hit = alts.find((t) => html.includes(t))
    if (hit) ok(`${label} shows ${JSON.stringify(hit)}`)
    else fail(`${label} is missing any of ${JSON.stringify(alts)}`)
  }
  return html
}
const render = (label, checks) => renderEl(label, React.createElement(App), checks)
const renderCard = (label, props, checks) =>
  renderEl(label, React.createElement(ChallengeOverlay, { onPick() {}, onContinue() {}, onFreeze() {}, ...props }), checks, 600)
/** assert the html does NOT contain any of these (a control that must not exist) */
const absent = (label, html, words) => {
  const hit = words.find((t) => html.includes(t))
  if (hit) fail(`${label} must not show ${JSON.stringify(hit)}`)
  else ok(`${label} does not show ${JSON.stringify(words[0])}`)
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

// 6. an educator can stop the clock ON a question and keep the card on screen.
//    The overlay is rendered here directly, because it is the card that has to hold
//    still: the maze is already frozen while a question is open, so the only clock a
//    freeze has to catch is the card's own — and the card must not be covered.
{
  const card = (over = {}) => ({
    actor: 'blinky',
    actorName: 'BLINKY',
    shout: 'Click the link, I dare you!',
    kind: 'question',
    prompt: 'Which link is safe to open?',
    riddle: 'I look like a shop but I eat addresses.',
    title: '',
    risk: 'A fake shop page took your address.',
    goal: 'Check the domain before you type anything.',
    items: [
      { text: 'megamart-free.net/login', icon: 0, picked: false, wrong: false },
      { text: 'megamart.com', icon: 0, picked: false, wrong: false },
      { text: 'bit.ly/3xk9', icon: 0, picked: false, wrong: false },
      { text: 'megamart.com.net', icon: 0, picked: false, wrong: false },
    ],
    qid: 'q-1',
    time: 9,
    timeMax: 14,
    result: null,
    ...over,
  })
  const disabledCount = (html) => (html.match(/disabled=""/g) || []).length

  // 6a. an educator, mid-question: the freeze is offered, the tiles are live
  const armed = renderCard(
    "an educator's question card",
    { scn: card(), canFreeze: true, frozen: false },
    [['STOP TIME', 'ΣΤΑΜΑΤΑ ΤΟΝ ΧΡΟΝΟ'], 'Which link is safe to open?', 'I look like a shop but I eat addresses.']
  )
  if (armed && !armed.includes('width:64.2')) fail('the countdown bar disappeared while time was running')
  else ok('an unpaused card still shows its countdown bar')
  if (armed && disabledCount(armed) !== 0) fail('tiles were locked on a live question card')
  else ok('every tile is answerable while the clock runs')

  // 6b. frozen: the question, its riddle and every option stay on screen — the
  //     countdown bar is gone, the tiles cannot be tapped, and RESUME is offered
  const stopped = renderCard(
    "an educator's frozen question card",
    { scn: card(), canFreeze: true, frozen: true },
    [
      ['TIME STOPPED', 'ΧΡΟΝΟΣ ΣΕ ΠΑΥΣΗ'],
      ['RESUME', 'ΣΥΝΕΧΙΣΕ'],
      'Which link is safe to open?',
      'I look like a shop but I eat addresses.',
      'megamart-free.net/login',
      'megamart.com.net',
    ]
  )
  if (stopped && stopped.includes('width:64.2')) fail('the countdown bar kept showing on a frozen card')
  else ok('a frozen card drops the countdown bar instead of faking a running clock')
  if (stopped && disabledCount(stopped) !== 4) fail(`a frozen card left ${4 - disabledCount(stopped)} tile(s) answerable`)
  else ok('all four tiles are disabled while the clock is stopped')
  absent('a frozen card', stopped, [['STOP TIME', 'ΣΤΑΜΑΤΑ ΤΟΝ ΧΡΟΝΟ']])

  // 6c. the lesson card after an answer: same rule, because its auto-dismiss is a
  //     React timer that the engine freeze does not touch
  const lesson = renderCard(
    "an educator's frozen result card",
    { scn: card({ result: { verdict: 'win', effects: ['+250 XP'] } }), canFreeze: true, frozen: true },
    [['TIME STOPPED', 'ΧΡΟΝΟΣ ΣΕ ΠΑΥΣΗ'], ['RESUME', 'ΣΥΝΕΧΙΣΕ'], 'Check the domain before you type anything.']
  )
  if (lesson && !lesson.includes('+250 XP')) fail('the frozen result card lost its effect chips')
  else ok('the lesson card keeps its risk, goal and payout chips on screen while frozen')
  renderCard(
    "an educator's running result card",
    { scn: card({ result: { verdict: 'win', effects: ['+250 XP'] } }), canFreeze: true, frozen: false },
    [['STOP TIME', 'ΣΤΑΜΑΤΑ ΤΟΝ ΧΡΟΝΟ'], ['CONTINUE', 'ΣΥΝΕΧΕΙΑ']]
  )

  // 6d. a classmate never gets the control: the countdown is what makes the call
  //     a lesson, and a freeze button would only teach them to dodge it
  const kid = renderCard('a classmate’s question card', { scn: card(), canFreeze: false, frozen: false }, ['Which link is safe to open?'])
  absent('a classmate’s card', kid, [['STOP TIME', 'ΣΤΑΜΑΤΑ ΤΟΝ ΧΡΟΝΟ'], ['TIME STOPPED', 'ΧΡΟΝΟΣ ΣΕ ΠΑΥΣΗ']])
  if (kid && disabledCount(kid) !== 0) fail('a classmate’s tiles were locked without a freeze')
  else ok('a classmate plays the same card with the same pressure')

  // 6e. the wiring the whole feature rests on: while a card owns the screen, the
  //     pause panel must not mount (the card is z-50, so the panel would bury the
  //     question it was asked to keep visible, and hide its own buttons underneath)
  const src = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  if (/sub === 'paused' && !ui\?\.scn && \(/.test(src)) ok('the pause panel yields to an open question card')
  else fail('the pause panel mounts over an open question card again — it hides the question')
  if (/if \(subRef\.current === 'paused'\) return/.test(src)) ok('a stopped clock blocks the 1–9 answer keys as well as the taps')
  else fail('the number keys can answer a frozen question')
  if (/canFreezeRef\.current && \(k === 'p' \|\| k === 'escape'\)/.test(src)) ok('P and Esc reach the freeze while a card owns the screen')
  else fail('no keyboard route to stop the clock during a question — a tablet demo is stuck with the timer')
  if (/const canFreeze = canHoldTime\(me\)/.test(src)) ok('the freeze is granted by the profile role, not by the screen')
  else fail('the educator-only rule for stopping the clock is not derived from the profile')
}

console.log(fails ? `\nAPP RENDER RESULT: FAIL (${fails})` : '\nAPP RENDER RESULT: OK')
process.exit(fails ? 1 : 0)
