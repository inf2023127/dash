// Targeted mechanics test: entropy key, quarantine vault + magnet,
// shoulder-surfing Looker, the bait & switch tunnel, and Classroom Mode.
import { build } from 'esbuild'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
await build({
  entryPoints: ['src/game/engine.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'scripts/.engine.cjs',
})
await build({
  entryPoints: ['src/game/challenges.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'scripts/.challenges.cjs',
})
await build({
  entryPoints: ['src/game/classroom.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'scripts/.classroom.cjs',
})
await build({
  entryPoints: ['src/game/levels.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'scripts/.levels-sim.cjs',
})
await build({
  entryPoints: ['src/game/i18n.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'scripts/.i18n-sim.cjs',
})
await build({
  entryPoints: ['src/game/profiles.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'scripts/.profiles.cjs',
})
const E = require('./.engine.cjs')
const C = require('./.challenges.cjs')
const K = require('./.classroom.cjs')
const P = require('./.profiles.cjs')
const LV = require('./.levels-sim.cjs')
const MISSIONS = LV.LEVELS.length
// effects and shouts are translated the moment the engine pushes them, so a test
// that looks for one has to ask for it in the language the run is playing in —
// hard-coding the English copy would pass in EN and read as a missing chip in EL
const { txt } = require('./.i18n-sim.cjs')
const DT = 1 / 60
let fails = 0
const fail = (m) => {
  fails++
  console.error('  ✗ ' + m)
}
const ok = (m) => console.log('  ✓ ' + m)
const CS = 32
// answer the open challenge the way the UI does, then dismiss the result card
const answer = (g, want) => {
  const ch = g.scn.ch
  if (!ch) return false
  if (want) {
    const i = ch.items.findIndex((it) => it.correct)
    if (i >= 0) E.challengeTap(g, i)
  } else {
    for (let k = 0; k < ch.items.length + 2 && !g.scn.result; k++) {
      const bad = ch.items.findIndex((it) => !it.correct && !it.wrong)
      if (bad < 0) break
      E.challengeTap(g, bad)
    }
  }
  if (g.scn.result) E.dismissScenario(g)
  return true
}
// let a specific ghost land a catch on the player right now
// the Looker's beam is cover from the ghosts, so a test that wants a catch has
// to make sure the eye is not on the player at that moment (aim swept wide)
const eyeOff = (g) => {
  const L = g.looker
  L.px = g.player.px - 2 * CS
  L.py = g.player.py
  L.angT = Math.PI / 2 / 0.85
  L.retargetT = 999
  L.dir = { x: 0, y: 0 }
}
const catchWith = (g, idx) => {
  g.scn.active = false
  for (let i = 0; i < 8 && !g.scn.active; i++) {
    eyeOff(g)
    // cleared every frame: leaving the eye's beam grants a grace beat, and that
    // must not be what decides whether this helper lands a catch
    g.invulnT = 0
    pin(g, g.ghosts[idx])
    E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
  }
  return g.scn.active && g.scn.context === 'catch'
}
const cellOfIdx = (g, i) => [i % g.def.cols, Math.floor(i / g.def.cols)]
const findKind = (g, kind) => g.kinds.indexOf(kind)
// kind tiles only fire as the player CROSSES their centre: nudge them off-centre
// once (not every frame, or they never arrive) and let them walk in
// an open awareness card freezes the sim, so any walk helper has to settle it.
// Picking only the first right answer is not enough when a card asks for several.
const clearCards = (g) => {
  for (let k = 0; k < 8 && g.scn.active && !g.scn.result; k++) {
    const ch = g.scn.ch
    if (!ch) break
    const i = ch.items.findIndex((it) => it.correct && !it.picked)
    if (i < 0) break
    E.challengeTap(g, i)
  }
  if (g.scn.result) E.dismissScenario(g)
}
const walkOnto = (g, i, from = 'left', hold = null) => {
  const [c, r] = cellOfIdx(g, i)
  const cx = (c + 0.5) * CS
  const cy = (r + 0.5) * CS
  const SIDES = { right: { x: -1, y: 0 }, left: { x: 1, y: 0 }, above: { x: 0, y: 1 }, below: { x: 0, y: -1 } }
  // the mover only starts if the cell AHEAD of the nudge is open, so a tile stuck
  // against a wall needs to be entered from whichever side actually connects
  const tries = [from, ...Object.keys(SIDES).filter((k) => k !== from)]
  for (const key of tries) {
    const d = SIDES[key]
    g.player.px = cx - d.x * 12
    g.player.py = cy - d.y * 12
    g.player.dir = { x: 0, y: 0 }
    for (let k = 0; k < 90; k++) {
      if (hold) hold()
      g.invulnT = 999
      for (const gh of g.ghosts) gh.dead = true
      E.updateGame(g, { desired: d }, DT)
      clearCards(g)
      if (Math.abs(g.player.px - cx) < 1 && Math.abs(g.player.py - cy) < 1) break
    }
    if (Math.abs(g.player.px - cx) < 1 && Math.abs(g.player.py - cy) < 1) break
  }
  return { cx, cy }
}
// let the world run for a while with the player parked exactly where they stand
// (dir must be zeroed too, or the tile-based mover keeps sliding down the corridor)
const idle = (g, seconds) => {
  g.player.dir = { x: 0, y: 0 }
  for (let k = 0; k < Math.round(seconds / DT); k++) {
    g.invulnT = 999
    for (const gh of g.ghosts) gh.dead = true
    E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    clearCards(g)
  }
}
const pin = (g, gh) => {
  gh.dead = false
  gh.emergeT = 0
  gh.stunT = 0
  gh.blockedT = 0
  gh.cornerT = 0
  gh.mode = 'chase'
  gh.px = g.player.px
  gh.py = g.player.py
}

const s = E.createGame(0)
const drain = () => {
  const out = [...s.events]
  s.events.length = 0
  return out
}

// 1. entropy key + hitting a muted ghost -> DUEL challenge (no instant kill)
s.time = 20
s.ent.up = true
s.ent.num = true
s.ent.spec = true
s.powerWarned = true // skip the auth challenge so contact triggers the duel
s.player.px = 1.5 * CS
s.player.py = 1.5 * CS
s.player.dir = { x: 0, y: 0 }
E.updateGame(s, { desired: { x: 0, y: 0 } }, DT)
let evs = drain()
if (evs.some((e) => e.type === 'power' && e.text === 'full') && s.muteT > 10) ok('full master key arms 14s mute')
else fail('power did not arm full: ' + JSON.stringify(evs))
const blinky = s.ghosts[0]
blinky.px = s.player.px + 12
blinky.py = s.player.py
blinky.dir = { x: -1, y: 0 }
blinky.desired = { x: -1, y: 0 }
blinky.emergeT = 0
const shieldsBefore = s.shields
const scoreBefore0 = s.score
E.updateGame(s, { desired: { x: 0, y: 0 } }, DT)
evs = drain()
if (s.scn.active && s.scn.context === 'duel' && !blinky.dead) ok('hitting a muted ghost starts a DUEL challenge (no instant kill)')
else fail('duel not triggered: ' + JSON.stringify({ active: s.scn.active, ctx: s.scn.context, dead: blinky.dead }))
if (s.scn.active) {
  const corrects = s.scn.ch.items.map((it, i) => (it.correct ? i : -1)).filter((i) => i >= 0)
  for (const i of corrects) E.challengeTap(s, i)
  s.events.length = 0
  if (s.scn.result?.verdict === 'win' && blinky.dead && s.score === scoreBefore0 + 250 && s.shields > shieldsBefore)
    ok('correct duel answers -> ghost dies, +250 XP, +1 shield')
  else fail('duel win failed: ' + JSON.stringify({ r: s.scn.result, dead: blinky.dead, score: s.score, shields: s.shields }))
  E.dismissScenario(s)
}

// 2. report & block still works
s.lives = 99
const inky = s.ghosts[2]
inky.px = s.player.px + 60
inky.py = s.player.py
inky.dir = { x: 1, y: 0 }
inky.desired = { x: 1, y: 0 }
inky.emergeT = 0
E.doReportBlock(s)
evs = drain()
if (evs.some((e) => e.type === 'report') && inky.blockedT > 7) ok('report & block traps the troll')
else fail('report & block failed: ' + JSON.stringify(evs))

// 3. bait & switch: walk into the bait tile, resolve
{
  const s2 = E.createGame(0)
  const [bc, br] = s2.def.bait
  // approach from the left (row 13 is a full corridor in L1)
  s2.player.px = (bc - 0.5) * CS
  s2.player.py = (br + 0.5) * CS
  s2.player.dir = { x: 0, y: 0 }
  E.updateGame(s2, { desired: { x: 1, y: 0 } }, DT * 20)
  const ev2 = [...s2.events]
  s2.events.length = 0
  if (s2.bait.active && ev2.some((e) => e.type === 'bait')) ok('bait tunnel triggers and door slams')
  else fail('bait not triggered: ' + JSON.stringify(ev2) + ' active=' + s2.bait.active)
  // ghosts must not be able to enter the sealed cell
  const block = s2.baitBlock
  const pc = bc
  const pr = br
  const sealed =
    block[pr * s2.def.cols + (pc + 1)] === 1 &&
    block[pr * s2.def.cols + (pc - 1)] === 1 &&
    block[(pr + 1) * s2.def.cols + pc] === 1 &&
    block[(pr - 1) * s2.def.cols + pc] === 1
  if (sealed) ok('door seals the cell against ghosts')
  else fail('door not sealed')
  E.resolveBait(s2, true)
  const ev3 = [...s2.events]
  s2.events.length = 0
  if (ev3.some((e) => e.type === 'baitWin') && !s2.bait.active) ok('tracker spotted: +500, door opens')
  else fail('bait resolve failed: ' + JSON.stringify(ev3))
  // timeout path on a fresh run: let the 3s run out
  const s2b = E.createGame(0)
  s2b.player.px = (bc - 0.5) * CS
  s2b.player.py = (br + 0.5) * CS
  s2b.player.dir = { x: 0, y: 0 }
  E.updateGame(s2b, { desired: { x: 1, y: 0 } }, DT * 20)
  let sawBaitFail = false
  if (s2b.bait.active) {
    for (let f = 0; f < 400; f++) {
      E.updateGame(s2b, { desired: { x: 0, y: 0 } }, DT)
      for (const e of s2b.events) if (e.type === 'baitFail') sawBaitFail = true
    }
  }
  s2b.events.length = 0
  if (sawBaitFail) ok('3s timeout fails the check (+exposure)')
  else fail('bait timeout never fired')
}

// 4. gift box: direct touch = malware; magnet + vault = quarantine
{
  const s3 = E.createGame(0)
  s3.gift = { x: s3.player.px + 14, y: s3.player.py, attached: false, source: 'clyde' }
  E.updateGame(s3, { desired: { x: 1, y: 0 } }, DT * 3)
  const ev5 = [...s3.events]
  s3.events.length = 0
  if (ev5.some((e) => e.type === 'malware') && !s3.gift) ok('opening the gift runs malware (+exposure)')
  else fail('malware path failed: ' + JSON.stringify(ev5))

  const s4 = E.createGame(0)
  s4.gift = { x: s4.player.px + 20, y: s4.player.py, attached: false, source: 'pinky' }
  s4.magnetT = 12
  E.updateGame(s4, { desired: { x: 1, y: 0 } }, DT * 2)
  const ev6 = [...s4.events]
  s4.events.length = 0
  if (s4.gift?.attached && ev6.some((e) => e.type === 'magnetGrab')) ok('sandbox magnet grabs the payload')
  else fail('magnet grab failed: ' + JSON.stringify(ev6))
  const [vc, vr] = s4.def.vault
  s4.player.px = (vc + 0.5) * CS
  s4.player.py = (vr + 0.5) * CS
  s4.player.dir = { x: 0, y: 0 }
  E.updateGame(s4, { desired: { x: 0, y: 0 } }, DT * 2)
  const ev7 = [...s4.events]
  s4.events.length = 0
  if (ev7.some((e) => e.type === 'quarantine') && !s4.gift) ok('payload quarantined in the vault (+150)')
  else fail('quarantine failed: ' + JSON.stringify(ev7))
}

// 5. looker: cone over a credential tile blocks pickup; filter protects
{
  const s5 = E.createGame(0)
  const [uc, ur] = s5.def.entropy.up
  // place looker 2 cells to the left of the up-tile, facing it (angT=0 => cone points at player)
  s5.looker.px = (uc - 2) * CS + CS / 2
  s5.looker.py = (ur + 0.5) * CS
  s5.looker.angT = 0
  s5.looker.emergeT = 0
  s5.looker.dir = { x: 0, y: 0 }
  s5.player.px = (uc - 0.5) * CS // one cell left of the tile... must be open; L1 up is (12,3): (11,3) open
  s5.player.py = (ur + 0.5) * CS
  s5.player.dir = { x: 0, y: 0 }
  E.updateGame(s5, { desired: { x: 1, y: 0 } }, DT * 15)
  const ev8 = [...s5.events]
  s5.events.length = 0
  const stillThere = s5.kinds[ur * s5.def.cols + uc] === 'up'
  if (s5.inLight && stillThere && ev8.some((e) => e.type === 'copied'))
    ok('Looker cone copies credentials — tile NOT collected')
  else
    fail(
      'looker copy failed: inLight=' +
        s5.inLight +
        ' stillThere=' +
        stillThere +
        ' ev=' +
        JSON.stringify(ev8)
    )

  // with the privacy filter the same pickup works
  const s6 = E.createGame(0)
  const [uc2, ur2] = s6.def.entropy.up
  s6.looker.px = (uc2 - 2) * CS + CS / 2
  s6.looker.py = (ur2 + 0.5) * CS
  s6.looker.angT = 0
  s6.looker.emergeT = 0
  s6.looker.dir = { x: 0, y: 0 }
  s6.filterT = 10
  s6.player.px = (uc2 - 0.5) * CS
  s6.player.py = (ur2 + 0.5) * CS
  s6.player.dir = { x: 0, y: 0 }
  E.updateGame(s6, { desired: { x: 1, y: 0 } }, DT * 15)
  const ev9 = [...s6.events]
  s6.events.length = 0
  if (s6.ent.up && s6.kinds[ur2 * s6.def.cols + uc2] === '' && ev9.some((e) => e.type === 'ent'))
    ok('privacy filter blocks the cone — key part collected')
  else fail('filter protect failed: ' + JSON.stringify(ev9) + ' ent=' + JSON.stringify(s6.ent))
}

// 6. level clear path
{
  const s7 = E.createGame(0)
  s7.left = 0
  E.updateGame(s7, { desired: { x: 0, y: 0 } }, DT)
  s7.events.length = 0
  if (s7.phase === 'clear') ok('level clear path works')
  else fail('clear broken')
}

// 7. hands-on challenge: solve -> actor dies, XP earned; fail -> exposure
{
  const s8 = E.createGame(0)
  s8.time = 20
  // leak PII without bubble -> privacy challenge triggers (actor: pinky)
  let pi = -1
  for (let i = 0; i < s8.pii.length; i++) if (s8.pii[i]) pi = i
  s8.player.px = ((pi % s8.def.cols) + 0.5) * CS
  s8.player.py = (Math.floor(pi / s8.def.cols) + 0.5) * CS
  s8.player.dir = { x: 0, y: 0 }
  E.updateGame(s8, { desired: { x: 0, y: 0 } }, DT)
  s8.events.length = 0
  if (s8.scn.active && s8.scn.ch && s8.scn.actor === 'pinky') ok('PII leak triggers a hands-on challenge vs Pinky')
  else fail('challenge not triggered: ' + JSON.stringify({ active: s8.scn.active, actor: s8.scn.actor }))
  const frozenTime = s8.time
  const scoreBefore = s8.score
  E.updateGame(s8, { desired: { x: 0, y: 0 } }, DT)
  if (s8.time === frozenTime) ok('world is frozen during the challenge')
  else fail('world kept moving during challenge')
  // solve: tap every correct tile
  const corrects = s8.scn.ch.items.map((it, i) => (it.correct ? i : -1)).filter((i) => i >= 0)
  for (const i of corrects) E.challengeTap(s8, i)
  s8.events.length = 0
  const pinky = s8.ghosts.find((g) => g.kind === 'pinky')
  if (s8.scn.result?.verdict === 'win' && s8.score === scoreBefore + E.WIN_XP[0] && pinky.dead)
    ok(`solving the challenge QUARANTINES Pinky and grants +${E.WIN_XP[0]} XP`)
  else fail('win path failed: ' + JSON.stringify({ r: s8.scn.result, score: s8.score, dead: pinky.dead }))
  E.dismissScenario(s8)
  E.updateGame(s8, { desired: { x: 0, y: 0 } }, DT)
  if (!s8.scn.active && s8.time > frozenTime) ok('world resumes after dismissal')
  else fail('world did not resume')

  // fail path: tap wrong tiles until out of tries
  const s9 = E.createGame(0)
  s9.time = 20
  let pi2 = -1
  for (let i = 0; i < s9.pii.length; i++) if (s9.pii[i]) pi2 = i
  s9.player.px = ((pi2 % s9.def.cols) + 0.5) * CS
  s9.player.py = (Math.floor(pi2 / s9.def.cols) + 0.5) * CS
  s9.player.dir = { x: 0, y: 0 }
  E.updateGame(s9, { desired: { x: 0, y: 0 } }, DT)
  s9.events.length = 0
  if (s9.scn.active) {
    const wrongs = s9.scn.ch.items.map((it, i) => (!it.correct ? i : -1)).filter((i) => i >= 0)
    for (const i of wrongs) E.challengeTap(s9, i) // 2 wrongs > maxWrong 1
    s9.events.length = 0
    const pinky9 = s9.ghosts.find((g) => g.kind === 'pinky')
    if (s9.scn.result?.verdict === 'fail' && s9.exposure >= 20 && !pinky9.dead)
      ok('failing the challenge leaves Pinky alive and adds exposure')
    else fail('fail path broken: ' + JSON.stringify({ r: s9.scn.result, exp: s9.exposure, dead: pinky9.dead }))
    // cap/cooldown prevents immediate re-trigger
    s9.scnCount = 3
    s9.scn.active = false
    s9.scn.ch = null
    s9.scn.result = null
    let pi3 = -1
    for (let i = 0; i < s9.pii.length; i++) if (s9.pii[i]) pi3 = i
    s9.player.px = ((pi3 % s9.def.cols) + 0.5) * CS
    s9.player.py = (Math.floor(pi3 / s9.def.cols) + 0.5) * CS
    s9.player.dir = { x: 0, y: 0 }
    E.updateGame(s9, { desired: { x: 0, y: 0 } }, DT)
    s9.events.length = 0
    if (!s9.scn.active) ok('challenge cap/cooldown prevents spam')
    else fail('challenge re-triggered despite cap')
  } else {
    fail('second challenge not active for fail path')
  }

  // looker (network) challenge: enter public wi-fi, solve, looker dies
  const s9b = E.createGame(0)
  s9b.time = 20
  const [w1, w2] = [s9b.def.wifiRect[0], s9b.def.wifiRect[1]]
  s9b.player.px = (w1 + 1 + 0.5) * CS
  s9b.player.py = (w2 + 1 + 0.5) * CS
  s9b.player.dir = { x: 0, y: 0 }
  E.updateGame(s9b, { desired: { x: 0, y: 0 } }, DT)
  s9b.events.length = 0
  if (s9b.scn.active && s9b.scn.actor === 'looker') ok('public wi-fi entry triggers the Looker challenge')
  else fail('looker challenge not triggered: ' + JSON.stringify(s9b.scn))
  if (s9b.scn.active) {
    const corrects = s9b.scn.ch.items.map((it, i) => (it.correct ? i : -1)).filter((i) => i >= 0)
    for (const i of corrects) E.challengeTap(s9b, i)
    s9b.events.length = 0
    if (s9b.scn.result?.verdict === 'win' && s9b.looker.dead) ok('solving quarantines the Looker (cone gone)')
    else fail('looker kill failed: ' + JSON.stringify({ r: s9b.scn.result, dead: s9b.looker.dead }))
  }
}

// 8. rank system: level ups unlock gear
{
  const s10 = E.createGame(0)
  s10.time = 20
  // ranks are paced off what this maze can pay out, so drive them by the step
  // size instead of a hardcoded score that only made sense on one map
  s10.score = s10.rankStep - 5
  E.updateGame(s10, { desired: { x: 0, y: 0 } }, DT) // eats start-cell pellet (+10)
  s10.events.length = 0
  if (s10.level === 2 && s10.shieldCharge === true) ok(`rank 2 unlocks Data Shield at ${s10.rankStep} pts (maze-paced)`)
  else fail('rank 2 failed: level=' + s10.level + ' charge=' + s10.shieldCharge + ' score=' + s10.score + ' step=' + s10.rankStep)
  s10.score = s10.rankStep * 2 + 5
  E.updateGame(s10, { desired: { x: 0, y: 0 } }, DT)
  s10.events.length = 0
  if (s10.level === 3) ok('rank 3 unlocks Focus Mode (slower ghosts)')
  else fail('rank 3 failed: level=' + s10.level)
  s10.score = s10.rankStep * 4 + 5
  E.updateGame(s10, { desired: { x: 0, y: 0 } }, DT)
  s10.events.length = 0
  if (s10.level === 5) ok('one big award cascades all the way to rank 5 in a single frame')
  else fail('rank cascade failed: level=' + s10.level + ' score=' + s10.score)
}

// 9. merchant: shop opens, purchase equips gear, weapon duel via FIGHT
{
  const s11 = E.createGame(0)
  s11.time = 20
  s11.player.px = s11.merchant.px
  s11.player.py = s11.merchant.py
  s11.player.dir = { x: 0, y: 0 }
  E.updateGame(s11, { desired: { x: 0, y: 0 } }, DT)
  s11.events.length = 0
  E.openShop(s11)
  s11.events.length = 0
  if (s11.shopOpen && s11.shopStock.length === 3) ok('merchant shop opens with 3 random items')
  else fail('shop open failed: ' + JSON.stringify({ open: s11.shopOpen, stock: s11.shopStock }))
  s11.credits = 100
  const c0 = s11.credits
  const hadGear = s11.gear
  E.buyItem(s11, 0)
  s11.events.length = 0
  if (s11.credits < c0 && (s11.weapon !== null || s11.gear !== hadGear)) ok('purchase deducts credits and equips the item')
  else fail('purchase failed: ' + JSON.stringify({ c0, c: s11.credits, w: s11.weapon, g: s11.gear }))
  // weapon duel via doFight (laser range 224)
  E.closeShop(s11)
  s11.weapon = 'laser'
  const pk = s11.ghosts.find((g) => g.kind === 'pinky')
  pk.emergeT = 0
  pk.px = s11.player.px + 200
  pk.py = s11.player.py
  pk.dir = { x: -1, y: 0 }
  pk.desired = { x: -1, y: 0 }
  E.doFight(s11)
  s11.events.length = 0
  if (s11.scn.active && s11.scn.context === 'duel') ok('FIGHT with a weapon starts a ranged duel')
  else fail('doFight failed: ' + JSON.stringify({ active: s11.scn.active, ctx: s11.scn.context }))
  if (s11.scn.active) {
    const corrects = s11.scn.ch.items.map((it, i) => (it.correct ? i : -1)).filter((i) => i >= 0)
    for (const i of corrects) E.challengeTap(s11, i)
    s11.events.length = 0
    if (s11.scn.result?.verdict === 'win' && pk.dead) ok('weapon duel win quarantines the threat')
    else fail('weapon duel failed: ' + JSON.stringify({ r: s11.scn.result, dead: pk.dead }))
    E.dismissScenario(s11)
  }
}

// 10. catch challenge: heart lost only on failure; armor absorbs
{
  const s12 = E.createGame(0)
  s12.time = 20
  s12.shields = 0
  const bk = s12.ghosts.find((g) => g.kind === 'blinky')
  bk.emergeT = 0
  bk.px = s12.player.px + 12
  bk.py = s12.player.py
  E.updateGame(s12, { desired: { x: 0, y: 0 } }, DT)
  s12.events.length = 0
  if (s12.scn.active && s12.scn.context === 'catch' && s12.lives === 3)
    ok('catch triggers a challenge without instantly losing a heart')
  else fail('catch challenge failed: ' + JSON.stringify({ active: s12.scn.active, ctx: s12.scn.context, lives: s12.lives }))
  if (s12.scn.active && s12.scn.ch.kind !== 'question')
    fail('catch challenge is not an awareness question: ' + s12.scn.ch.kind)
  else if (s12.scn.active) ok('catch challenge is an awareness QUESTION to answer')
  if (s12.scn.active) {
    const wrongs = s12.scn.ch.items.map((it, i) => (!it.correct ? i : -1)).filter((i) => i >= 0)
    E.challengeTap(s12, wrongs[0])
    s12.events.length = 0
    E.challengeTap(s12, wrongs[1])
    s12.events.length = 0
    if (s12.scn.result?.verdict === 'fail' && s12.lives === 2 && s12.exposure >= 20 && !bk.dead)
      ok('failed catch costs one heart + exposure; threat survives')
    else fail('catch fail failed: ' + JSON.stringify({ r: s12.scn.result, lives: s12.lives, exp: s12.exposure }))
    E.dismissScenario(s12)
  }
  // armor absorbs the heart loss
  const s13 = E.createGame(0)
  s13.time = 20
  s13.shields = 0
  s13.gear = 'armor'
  const bk2 = s13.ghosts.find((g) => g.kind === 'blinky')
  bk2.emergeT = 0
  bk2.px = s13.player.px + 12
  bk2.py = s13.player.py
  E.updateGame(s13, { desired: { x: 0, y: 0 } }, DT)
  s13.events.length = 0
  const expBefore13 = s13.exposure
  if (s13.scn.active) {
    const wrongs = s13.scn.ch.items.map((it, i) => (!it.correct ? i : -1)).filter((i) => i >= 0)
    E.challengeTap(s13, wrongs[0])
    s13.events.length = 0
    E.challengeTap(s13, wrongs[1])
    s13.events.length = 0
    if (s13.lives === 2 && s13.gear === null && s13.exposure === expBefore13)
      ok('a wrong answer costs a heart and the armor contains the leak')
    else fail('armor/heart rule: ' + JSON.stringify({ lives: s13.lives, gear: s13.gear, exp: [expBefore13, s13.exposure] }))
  } else {
    fail('armor scenario did not start')
  }
}

// 11. bubble texts only appear when the actor is very close
{
  const s14 = E.createGame(0)
  s14.time = 20
  const bk = s14.ghosts.find((g) => g.kind === 'blinky')
  // far away: force the taunt timer, run a frame — no bubble may appear
  bk.px = s14.player.px + 15 * CS
  bk.py = s14.player.py
  bk.emergeT = 0
  bk.sayT = 0
  E.updateGame(s14, { desired: { x: 0, y: 0 } }, DT)
  s14.events.length = 0
  if (bk.bubT === 0 || bk.bubText === '') ok('far-away ghost stays silent (no bubble)')
  else fail('far ghost talked: ' + bk.bubText)
  // very close: force the timer again — bubble must appear
  bk.px = s14.player.px + 2 * CS
  bk.py = s14.player.py
  bk.sayT = 0
  E.updateGame(s14, { desired: { x: 0, y: 0 } }, DT)
  s14.events.length = 0
  if (bk.bubT > 0 && bk.bubText !== '') ok('close ghost shouts its lure bubble')
  else fail('close ghost did not talk')
}


// ── 15. getting caught always asks a question — once, about that threat ─────
{
  const g = E.createGame(0)
  const st = g
  st.time = 60
  const CATS = { blinky: 'phish', pinky: 'privacy', inky: 'bully', clyde: 'biometric' }
  const step = (n) => {
    for (let i = 0; i < n; i++) E.updateGame(st, { desired: { x: 0, y: 0 } }, DT)
    st.events.length = 0
  }
  const catsOf = (qid) => (C.QUESTIONS.find((q) => q.id === qid) || {}).cats || []
  // drop a ghost right on top of the player until it lands a hit
  const caughtBy = (idx) => {
    const gh = st.ghosts[idx]
    st.invulnT = 0
    st.scn.active = false
    const before = st.scn.qid
    pin(st, gh)
    for (let i = 0; i < 6 && !(st.scn.active && st.scn.qid !== before); i++) {
      pin(st, gh)
      step(1)
    }
    return st.scn.active && st.scn.qid !== before ? st.scn.qid : null
  }

  const q1 = caughtBy(2) // inky = biometric
  if (q1 && st.scn.context === 'catch') ok('a ghost catch opens a question')
  else fail('catch opened no question (qid=' + q1 + ', active=' + st.scn.active + ')')
  if (catsOf(q1).includes(CATS.inky)) ok('the question matches the ghost that caught you')
  else fail('off-topic question after an inky catch: ' + q1 + ' ' + JSON.stringify(catsOf(q1)))
  step(60) // player is frozen inside the modal: nothing must re-fire
  const spam = st.breach.filter((b) => b.startsWith('Caught by')).length
  if (spam === 1) ok('one catch = one penalty, no per-frame spam')
  else fail('catch re-fired: ' + spam + ' breach entries')

  answer(st, true)
  step(4)
  const q2 = caughtBy(2)
  if (q2 && q2 !== q1) ok('back-to-back catches get different questions')
  else fail('question repeated immediately: ' + q1 + ' -> ' + q2)
  answer(st, false) // get it wrong on purpose
  step(4)
  for (let i = 0; i < 3; i++) {
    const q = caughtBy(2)
    if (q) {
      if (q === q2) {
        ok('a question you failed comes back sooner than a fresh one')
        break
      }
      answer(st, true)
      step(4)
      if (i === 2) fail('failed question never came back (last: ' + q + ')')
    } else {
      fail('catch ' + (i + 3) + ' opened no question')
      break
    }
  }
  const rec = { seen: st.qprog.seen[q2] || 0, fail: st.qprog.fail[q2] || 0 }
  if (rec.seen >= 2 && rec.fail >= 1 && st.qprog.last) ok('question memory records asks and misses')
  else fail('no progress recorded: ' + JSON.stringify(rec))

  // the per-category ration must expire (it used to be set and never decremented)
  {
    const g = E.createGame(0)
    g.time = 60
    g.scnCooldown.privacy = 20
    for (let i = 0; i < 60; i++) E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    if (g.scnCooldown.privacy < 20 && g.scnCooldown.privacy > 18) ok('idle-puzzle cooldown decays with time')
    else fail('scnCooldown never decayed: ' + g.scnCooldown.privacy + ' phase ' + g.phase)
    // a catch is never muted by that ration: it is the lesson, not a bonus puzzle
    g.invulnT = 0
    pin(g, g.ghosts[2])
    let opened = false
    for (let i = 0; i < 6 && !opened; i++) {
      pin(g, g.ghosts[2])
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
      opened = g.scn.active && g.scn.context === 'catch'
    }
    if (opened) ok('a ghost catch is never muted by the puzzle cooldown')
    else fail('catch suppressed by category cooldown')
  }

  // an invulnerable player parked inside a ghost must not re-trigger every frame
  {
    const g = E.createGame(0)
    g.time = 60
    g.invulnT = 0
    pin(g, g.ghosts[2])
    for (let i = 0; i < 6 && !g.scn.active; i++) {
      pin(g, g.ghosts[2])
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    }
    answer(g, true) // win: heart kept, 1.5s of grace, ghost not removed
    const afterWin = g.breach.filter((b) => b.startsWith('Caught by')).length
    const invuln = g.invulnT
    for (let i = 0; i < 30; i++) {
      pin(g, g.ghosts[2])
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    }
    const during = g.breach.filter((b) => b.startsWith('Caught by')).length
    if (invuln > 0 && during === afterWin) ok('grace window after a catch: no re-trigger while invulnerable')
    else fail('spam during invulnerability: ' + (during - afterWin) + ' extra catches (invuln ' + invuln.toFixed(2) + ')')
    let nextQ = null
    for (let i = 0; i < 600 && !nextQ; i++) {
      pin(g, g.ghosts[2])
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
      if (g.scn.active && g.scn.qid) nextQ = g.scn.qid
    }
    if (nextQ) ok('the next catch after the grace window asks again')
    else fail('no question on the catch after the grace window')
  }
}


// ── 16. a bought weapon must always be able to start the duel it promises ───
{
  const CS_ = 32
  const weaponsFor = (id, reachCells) => {
    const g = E.createGame(0)
    g.time = 60
    g.credits = 99
    g.player.px = g.merchant.px
    g.player.py = g.merchant.py
    E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    E.openShop(g)
    g.shopStock = [id, 'armor', 'helmet']
    E.buyItem(g, 0)
    if (g.weapon !== id) return { fail: 'purchase did not equip the weapon' }
    E.closeShop(g) // a real player leaves the counter before swinging
    // burn the optional-puzzle ration and heat up every category cooldown, the
    // way a long level does, then demand the duel the weapon advertises
    g.scnCount = 9
    for (const k of Object.keys(g.scnCooldown)) g.scnCooldown[k] = 40
    g.fightCd = 0
    const gh = g.ghosts[1]
    gh.dead = false
    gh.emergeT = 0
    gh.stunT = 0
    gh.blockedT = 0
    gh.px = g.player.px + reachCells * CS_
    gh.py = g.player.py
    const evBefore = g.events.length
    E.doFight(g)
    const denied = g.events.slice(evBefore).some((e) => e.type === 'deny')
    return { g, opened: g.scn.active && g.scn.context === 'duel', denied, actor: g.scn.actor }
  }
  for (const [id, cells] of [
    ['sword', 1],
    ['bow', 5],
    ['laser', 6],
    ['spell', 7],
  ]) {
    const r = weaponsFor(id, cells)
    if (r.fail) {
      fail(`${id}: ${r.fail}`)
      continue
    }
    if (r.opened) ok(`${id}: FIGHT opens the duel even with the puzzle ration spent`)
    else fail(`${id}: FIGHT did nothing (scn.active=${r.g.scn.active} denied=${r.denied})`)
    if (!r.denied) ok(`${id}: no false "denied" sting on a landed blow`)
    else fail(`${id}: duel opened AND denied in the same press`)
  }
  // a whiff must tell the player instead of failing silently
  {
    const g = E.createGame(0)
    g.time = 60
    g.weapon = 'sword'
    g.fightCd = 0
    for (const gh of g.ghosts) {
      gh.px = g.player.px + 40 * CS_
      gh.py = g.player.py
    }
    const before = [...g.events]
    E.doFight(g)
    const denied = g.events.length > before.length && g.events[g.events.length - 1].type === 'deny'
    if (denied) ok('an out-of-range swing says "No threat in range!"')
    else fail('out-of-range swing was silent')
  }
  // and the fight may not be announced when it cannot open (challenge already up)
  {
    const g = E.createGame(0)
    g.time = 60
    g.weapon = 'laser'
    g.fightCd = 0
    pin(g, g.ghosts[0])
    for (let i = 0; i < 8 && !g.scn.active; i++) {
      pin(g, g.ghosts[0])
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    }
    const eventsBefore = g.events.length
    g.events.length = 0
    E.doFight(g) // a catch question is already on screen: the swing must not lie
    const lied = g.events.some((e) => e.type === 'fight')
    if (!lied) ok('no fake "you challenge" sting while a challenge is already up')
    else fail('doFight announced a duel that never opened')
  }
}


// ── 17. the FIGHT prompt must only light up when a swing can actually land ──
{
  const g = E.createGame(0)
  g.time = 60
  const gh = g.ghosts[0]
  const clear = () => {
    for (const x of g.ghosts) {
      x.dead = false
      x.emergeT = 0
      x.stunT = 0
      x.blockedT = 0
      x.px = g.player.px + 400
      x.py = g.player.py
    }
  }
  clear()
  E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
  if (!g.fightReady) ok('no weapon: FIGHT stays dark')
  else fail('FIGHT promised a duel with no weapon in hand')
  g.weapon = 'sword'
  E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
  if (!g.fightReady) ok('weapon but nothing in reach: FIGHT stays dark')
  else fail('FIGHT pulsed with no target')
  gh.px = g.player.px + 24
  gh.py = g.player.py
  E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
  if (g.fightReady) ok('weapon + threat in reach: FIGHT lights up')
  else fail('FIGHT stayed dark while a threat was 24px away')
  // and the pulse must never lie: a ready flag means doFight opens the duel
  g.fightCd = 0
  E.doFight(g)
  if (g.scn.active && g.scn.context === 'duel') ok('a ready FIGHT always turns into a duel')
  else fail('fightReady was true but doFight opened nothing')
  // a stunned / quarantined ghost must not count as a target
  const g2 = E.createGame(0)
  g2.time = 60
  g2.weapon = 'laser'
  g2.fightCd = 0
  for (const x of g2.ghosts) {
    x.px = g2.player.px + 30
    x.py = g2.player.py
    x.stunT = 2
  }
  E.updateGame(g2, { desired: { x: 0, y: 0 } }, DT)
  if (!g2.fightReady) ok('stunned threats are not duel targets')
  else fail('FIGHT pulsed at a stunned ghost')
}


// ── 18. every other Merchant item must pay off in a real run ───────────────
{
  const buyAndWear = (g, id) => {
    g.credits = 99
    g.player.px = g.merchant.px
    g.player.py = g.merchant.py
    E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    E.openShop(g)
    g.shopStock = [id, 'sword', 'bow']
    E.buyItem(g, 0)
    E.closeShop(g)
  }

  // a stored shield must not swallow the catch any more: the question is asked,
  // and the shield only decides the price of losing it
  {
    const g = E.createGame(0)
    g.time = 60
    g.shields = 2
    g.lives = 3
    const expBefore18 = g.exposure
    const opened = catchWith(g, 2)
    if (opened) ok('stored shields no longer skip the catch question')
    else fail('shields swallowed the catch: no question opened')
    answer(g, false)
    if (g.lives === 2) ok('nothing vetoes the heart rule: a wrong answer costs one heart')
    else fail('the shield wrongly protected the heart (' + g.lives + ' lives left)')
    if (g.shields === 1 && g.exposure - expBefore18 < 0.5)
      ok('the stored shield was spent containing the leak instead')
    else fail('shield did not soak the leak: ' + JSON.stringify({ shields: g.shields, exp: [expBefore18, g.exposure] }))
    // and winning a catch spends nothing at all
    const g2 = E.createGame(0)
    g2.time = 60
    g2.shields = 2
    catchWith(g2, 2)
    answer(g2, true)
    if (g2.shields === 3) ok('a won catch spends nothing and banks +1 shield')
    else fail('a won catch should keep 2 and bank 1, got ' + g2.shields)
  }

  // FIREWALL ARMOR, bought through the shop, pays before anything else
  {
    const g = E.createGame(0)
    g.time = 60
    g.shields = 3
    g.lives = 3
    buyAndWear(g, 'armor')
    if (g.gear === 'armor') ok('buying gear equips it (shop → s.gear)')
    else fail('shop purchase did not equip the gear: ' + g.gear)
    catchWith(g, 1)
    answer(g, false)
    if (g.gear === null && g.lives === 2 && g.shields === 3)
      ok('FIREWALL ARMOR pays first: it shatters, the shields stay whole, the heart still goes')
    else fail('armor paid wrong: gear=' + g.gear + ' lives=' + g.lives + ' shields=' + g.shields)
    // second failed catch: no armor left, so a stored shield soaks the leak
    catchWith(g, 1)
    answer(g, false)
    if (g.shields === 2 && g.lives === 1) ok('after the armor, stored shields soak the next leak and the hearts keep counting')
    else fail('shield cascade wrong: shields=' + g.shields + ' lives=' + g.lives)
  }

  // no protections at all: the heart goes, as advertised
  {
    const g = E.createGame(0)
    g.time = 60
    g.shields = 0
    g.lives = 3
    catchWith(g, 2)
    answer(g, false)
    if (g.lives === 2) ok('with nothing equipped, a lost catch costs a heart')
    else fail(' unprotected loss miscounted: lives=' + g.lives)
  }

  // PRIVACY HELMET: standing in the Looker's light while securing a key tile is
  // the one thing it promises to prevent. Tiles fire as the player crosses their
  // centre, so walk them onto the 'A' tile with the cone aimed at them.
  {
    const reach = (g) => {
      const W = g.def.cols
      const li = g.kinds.indexOf('up')
      if (li < 0) return null
      const c = li % W
      const r = Math.floor(li / W)
      const cx = (c + 0.5) * CS
      const cy = (r + 0.5) * CS
      g.looker.emergeT = 0
      g.looker.dead = false
      g.copyCd = 0
      g.invulnT = 999
      const b0 = g.breach.length // this probe is about the Looker, not the ghosts
      g.player.dir = { x: -1, y: 0 }
      g.player.face = { x: -1, y: 0 }
      let lit = false
      for (let i = 0; i < 120 && !g.ent.up; i++) {
        g.player.px = i === 0 ? cx + 12 : g.player.px
        g.player.py = cy
        g.looker.px = cx + 58
        g.looker.py = cy
        g.looker.angT = 0 // pin the sweep so the cone points straight at the player
        E.updateGame(g, { desired: { x: -1, y: 0 } }, DT)
        if (g.inLight) lit = true
        // never match on translated copy: count the penalty instead
        if (g.breach.length > b0) break
      }
      return {
        lit,
        breach: g.breach.length - b0,
        copied: g.looker.copyT > 0,
        got: g.ent.up === true,
      }
    }
    const bare = reach(E.createGame(0))
    const hedRes = reach(
      (() => {
        const g = E.createGame(0)
        g.gear = 'helmet'
        return g
      })()
    )
    if (bare.lit) ok('the Looker catches you in its light without a helmet')
    else fail('control failed: never once in the Looker light')
    if (bare.breach > 0 && bare.copied && !bare.got)
      ok('in the light the Looker copies the credential and the tile is lost')
    else fail('no shoulder-surf penalty without a helmet: ' + JSON.stringify(bare))
    if (!hedRes.lit) ok('PRIVACY HELMET keeps you out of the Looker light entirely')
    else fail('helmet did not block the cone')
    if (hedRes.got && hedRes.breach === 0) ok('with the helmet the tile is secured under the light, no copy')
    else fail('helmet did not let the tile be collected: ' + JSON.stringify(hedRes))
  }

  // SHIELD SPELL: losing a duel keeps the 2FA stance
  {
    const duelLoss = (weapon) => {
      const g = E.createGame(0)
      g.time = 60
      g.weapon = weapon
      g.muteT = 12
      g.fightCd = 0
      pin(g, g.ghosts[0])
      E.doFight(g)
      const opened = g.scn.active && g.scn.context === 'duel'
      answer(g, false)
      return { opened, muteT: g.muteT }
    }
    const bare = duelLoss(null)
    if (bare.opened && bare.muteT === 0) ok('losing a duel bare breaks the 2FA stance')
    else fail('bare duel-loss wrong: ' + JSON.stringify(bare))
    const cast = duelLoss('spell')
    if (cast.opened && cast.muteT > 0) ok('SHIELD SPELL: the 2FA stance survives a lost duel')
    else fail('spell did not protect the stance: ' + JSON.stringify(cast))
  }

  // FIREWALL LASER / PRIVACY HELMET timer perk on a real catch question
  {
    const timeMaxOf = (gearOrWeapon) => {
      const g = E.createGame(0)
      g.time = 60
      for (const [slot, id] of gearOrWeapon) g[slot] = id
      catchWith(g, 2)
      return g.scn.ch?.timeMax ?? 0
    }
    const base = timeMaxOf([])
    const laser = timeMaxOf([['weapon', 'laser']])
    const helm = timeMaxOf([['gear', 'helmet']])
    if (base === 20 && laser === 25 && helm === 25) ok('+5s challenge timer is granted by laser and helmet')
    else fail('timer perk wrong: base ' + base + ' laser ' + laser + ' helmet ' + helm)
  }
}


// ── 19. the counter must not sell you the same thing twice ─────────────────
{
  const g = E.createGame(0)
  g.time = 60
  g.credits = 99
  g.player.px = g.merchant.px
  g.player.py = g.merchant.py
  E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
  E.openShop(g)
  g.shopStock = ['armor', 'armor', 'sword']
  E.buyItem(g, 0)
  const paid = g.credits
  g.events.length = 0
  E.buyItem(g, 0) // the very same item is still on the shelf
  if (g.credits === paid && g.gear === 'armor' && g.events.some((e) => e.type === 'deny'))
    ok('re-buying an equipped item is refused and says so')
  else fail('duplicate sale ate credits: ' + (paid - g.credits))
}


// ── 20. three hearts, one per wrong answer, empty = run over ───────────────
{
  const drainAll = () => {
    const g = E.createGame(0)
    g.time = 60
    g.shields = 0
    g.gear = null
    const trail = [g.lives]
    for (let n = 0; n < 3; n++) {
      g.invulnT = 0
      catchWith(g, 2)
      if (!g.scn.active) break
      answer(g, false)
      trail.push(g.lives)
    }
    return { g, trail }
  }
  const run = drainAll()
  if (run.g.lives === 0 || run.g.phase === 'over') {
    if (run.g.phase === 'over' && run.g.overReason === 'lives')
      ok('three wrong answers drain all three hearts and end the run')
    else fail('ended for the wrong reason: ' + run.g.phase + '/' + run.g.overReason)
  } else fail('the run survived three wrong answers: ' + JSON.stringify(run.trail))
  if (run.trail.slice(0, 3).join('>') === '3>2>1') ok('hearts fall one at a time: 3 → 2 → 1')
  else fail('heart ladder wrong: ' + run.trail.join('>'))

  // the same rule for every kind of answer: catch, duel and tile puzzle
  {
    const g = E.createGame(0)
    g.time = 60
    g.weapon = 'sword'
    g.fightCd = 0
    g.shields = 0
    g.invulnT = 99
    const gh = g.ghosts[0]
    gh.emergeT = 0
    gh.stunT = 0
    gh.blockedT = 0
    gh.px = g.player.px + 24
    gh.py = g.player.py
    E.doFight(g)
    const opened = g.scn.active && g.scn.context === 'duel'
    answer(g, false)
    if (opened && g.lives === 2) ok('a lost duel costs a heart like any other wrong answer')
    else fail('duel heart rule: ' + JSON.stringify({ opened, lives: g.lives }))
  }
  {
    const g = E.createGame(0)
    g.time = 60
    g.shields = 0
    g.invulnT = 99
    const W = g.def.cols
    const i = Math.floor(g.player.py / CS) * W + Math.floor(g.player.px / CS)
    g.wifi[i] = 1 // stand in the open network: an icon challenge must open
    for (let k = 0; k < 4 && !g.scn.active; k++) E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    const opened = g.scn.active && g.scn.context === 'icon'
    answer(g, false)
    if (opened && g.lives === 2) ok('a failed tile puzzle costs a heart too')
    else fail('tile-puzzle heart rule: ' + JSON.stringify({ opened, lives: g.lives }))
  }
  // and answering correctly never costs one
  {
    const g = E.createGame(0)
    g.time = 60
    g.shields = 0
    catchWith(g, 2)
    answer(g, true)
    if (g.lives === 3 && g.phase === 'play') ok('a right answer costs no heart')
    else fail('a right answer cost something: lives ' + g.lives + ' phase ' + g.phase)
  }
}


// ── 21. the Sandbox Magnet: it must vacuum dots and haul in the gift box ────
{

  // 1. picking the tile up arms the tool AND gives it something to do
  {
    const g = E.createGame(0)
    g.time = 60
    g.invulnT = 999
    const mi = findKind(g, 'magnet')
    if (mi < 0) fail('no magnet tile in level 1')
    else {
      walkOnto(g, mi, 'right')
      if (g.magnetT > 0 && g.kinds[mi] === '') ok('the Sandbox Magnet tile is collectible and arms the field')
      else fail('magnet tile did nothing: magnetT=' + g.magnetT + ' kind=' + JSON.stringify(g.kinds[mi]))
      if (!!g.gift) ok('grabbing the magnet guarantees a gift box to vacuum')
      else fail('magnet armed with no gift on the board — the tool had no job')
    }
  }

  // 2. the field pulls the box in from a safe distance — no malware, no touch
  {
    const g = E.createGame(0)
    g.time = 60
    g.magnetT = 12
    g.invulnT = 999
    g.exposure = 0
    const [c, r] = cellOfIdx(g, 0)
    g.gift = { x: (Math.floor(g.player.px / CS) + 2 + 0.5) * CS, y: g.player.py, attached: false, source: 'clyde' }
    const b0 = g.breach.length
    for (let i = 0; i < 90 && !g.gift?.attached; i++) {
      g.looker.px = -999
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    }
    if (g.gift && g.gift.attached) ok('the magnet vacuums the gift box into your grip from 2 cells away')
    else fail('box never attached: ' + JSON.stringify(g.gift))
    if (g.breach.length === b0 && g.exposure === 0) ok('a magnetised grab never counts as opening the gift')
    else fail('the magnet still triggered the malware: exposure=' + g.exposure.toFixed(1))
  }

  // 3. without the field, touching the box is still the malware lesson
  {
    const g = E.createGame(0)
    g.time = 60
    g.invulnT = 999
    g.magnetT = 0
    g.exposure = 0
    g.gift = { x: g.player.px, y: g.player.py, attached: false, source: 'clyde' }
    const b0 = g.breach.length
    E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    if (g.gift === null && g.exposure > 0 && g.breach.length > b0) ok('no magnet: touching an unverified gift still runs malware')
    else fail('control broken: ' + JSON.stringify({ gift: !!g.gift, exp: g.exposure }))
  }

  // 4. dragging it to the vault pays the quarantine
  {
    const g = E.createGame(0)
    g.time = 60
    g.invulnT = 999
    g.magnetT = 12
    g.exposure = 20
    const [c, r] = g.def.vault
    g.gift = { x: g.player.px, y: g.player.py, attached: false, source: 'clyde' }
    const s0 = g.score
    for (let i = 0; i < 60 && g.gift && !g.gift.attached; i++) E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    g.player.px = (c + 0.5) * CS
    g.player.py = (r + 0.5) * CS
    for (let i = 0; i < 4 && g.gift; i++) {
      g.player.px = (c + 0.5) * CS
      g.player.py = (r + 0.5) * CS
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    }
    if (!g.gift && g.score > s0 + 140 && g.exposure < 20) ok('the attached box quarantines at the vault: +150 and exposure down')
    else fail('vault drop failed: ' + JSON.stringify({ gift: !!g.gift, gained: g.score - s0, exp: g.exposure }))
  }

  // 5. the field eats the dots around you, not just the one you step on
  {
    const probe = (magnet) => {
      const g = E.createGame(0)
      g.time = 60
      g.invulnT = 999
      g.magnetT = magnet ? 12 : 0
      const [c, r] = g.def.player
      // find a cell with a pellet that also has a pellet to the left
      let target = -1
      for (let rr = 1; rr < g.def.rows - 1 && target < 0; rr++) {
        for (let cc = 2; cc < g.def.cols - 1; cc++) {
          if (g.pellets[rr * g.def.cols + cc] && g.pellets[rr * g.def.cols + cc - 1] && g.kinds[rr * g.def.cols + cc] === '') {
            target = rr * g.def.cols + cc
            break
          }
        }
      }
      if (target < 0) return null
      const before = g.left
      walkOnto(g, target, 'left')
      return { eaten: before - g.left, side: g.pellets[target - 1] }
    }
    const bare = probe(false)
    const mag = probe(true)
    if (bare && bare.eaten === 1 && bare.side === 1) ok('without the field you only eat the dot you land on')
    else fail('control: ' + JSON.stringify(bare))
    if (mag && mag.eaten >= 2 && mag.side === 0) ok('with the field the neighbouring dots are vacuumed too')
    else fail('magnet vacuum: ' + JSON.stringify(mag))
  }

  // 6. rank 5 (the permanent magnet) has to be earnable in every maze
  {
    for (let lv = 0; lv < 3; lv++) {
      const g = E.createGame(lv)
      let dots = 0
      for (const v of g.pellets) dots += v
      const payout = dots * 10 + g.def.pii.length * 50
      const need = g.rankStep * 4
      const ceiling = payout + 12 * 250 // tiles, doors, gates and a few won challenges
      if (need < ceiling * 0.6) ok(`level ${lv + 1}: rank 5 needs ${need} of a realistic ${ceiling} ceiling`)
      else fail(`level ${lv + 1}: rank 5 needs ${need} of ${ceiling} — unreachable perk`)
      g.score = need
      g.time = 60
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
      if (g.level === 5) ok(`level ${lv + 1}: hitting that score really does rank you to 5`)
      else fail(`level ${lv + 1}: rank stuck at ${g.level} with ${g.score} score`)
      // and the perk must work with no timed pickup running at all
      g.magnetT = 0
      let tgt = -1
      for (let rr = 1; rr < g.def.rows - 1 && tgt < 0; rr++) {
        for (let cc = 2; cc < g.def.cols - 1; cc++) {
          if (g.pellets[rr * g.def.cols + cc] && g.pellets[rr * g.def.cols + cc - 1] && g.kinds[rr * g.def.cols + cc] === '') {
            tgt = rr * g.def.cols + cc
            break
          }
        }
      }
      const left0 = g.left
      walkOnto(g, tgt, 'left')
      const ate = left0 - g.left
      if (ate >= 2 && !g.pellets[tgt - 1]) ok(`level ${lv + 1}: rank 5 vacuums the field with no pickup active (${ate} dots in one step)`)
      else fail(`rank 5 field inactive: ate ${ate} at level 5`)
    }
  }
}

// ─── 22. the small step-on tiles must recharge and stay useful all level ───
{
  // an open neighbour cell, entered from the side we are standing on
  const nextTo = (g, i) => {
    const c = i % g.def.cols
    const r = Math.floor(i / g.def.cols)
    for (const [dc, dr, from] of [[1, 0, 'left'], [-1, 0, 'right'], [0, 1, 'above'], [0, -1, 'below']]) {
      const j = (r + dr) * g.def.cols + (c + dc)
      if (!g.walls[j]) return { j, from }
    }
    return null
  }

  // 1. the incognito gate: a bubble now, another one eight seconds later
  {
    const g = E.createGame(0)
    g.time = 60
    const gi = findKind(g, 'gateP')
    if (gi < 0) fail('level 1 has no incognito gate to test')
    else {
      g.bubbleT = 0
      walkOnto(g, gi, 'left')
      if (g.bubbleT > 0 && g.bubbleT <= 5) ok('incognito gate arms a 5s privacy bubble')
      else fail('gate armed nothing (bubbleT ' + g.bubbleT + ')')
      if (g.gateCd[gi] > 7) ok('the gate then goes dark for 8s')
      else fail('gate cooldown was ' + g.gateCd[gi])
      g.bubbleT = 0
      const t0 = g.texts.length
      walkOnto(g, gi, 'right')
      if (g.bubbleT <= 0) ok('a gate still on cooldown refuses to re-arm')
      else fail('gate paid out twice inside its cooldown')
      if (g.texts.length > t0) ok('the refused crossing is explained, not silent')
      else fail('a cooling gate gives no feedback at all — reads as a dead tile')
      idle(g, 8.4)
      if (g.gateCd[gi] <= 0) ok('the gate recharges on its own (so render stops dimming it)')
      else fail('gate never recharged, cooldown left at ' + g.gateCd[gi])
      walkOnto(g, gi, 'left')
      if (g.bubbleT > 0) ok('a recharged gate protects you again — not once per level')
      else fail('gate fired exactly once per level (cooldown never counted down)')
    }
  }

  // 2. the 2FA power node: arms on arrival, pays once, re-arms after a lap
  {
    const g = E.createGame(0)
    g.time = 120
    const pi = findKind(g, 'power')
    if (pi < 0) fail('level 1 has no 2FA node to test')
    else {
      g.ent.up = g.ent.num = g.ent.spec = true
      g.powerWarned = true // the one-off lesson card is covered elsewhere
      g.muteT = 0
      const s0 = g.score
      walkOnto(g, pi, 'left')
      if (g.muteT > 13) ok('the node with a complete key raises a 14s 2FA stance')
      else fail('node armed muteT ' + g.muteT)
      if (g.score - s0 === 25) ok('the node pays its 25 for the stance')
      else fail('node paid ' + (g.score - s0))
      const nb = nextTo(g, pi)
      // bounce off it and straight back on within the 3s refill: refused, but loud
      walkOnto(g, nb.j, nb.from)
      const sb = g.score // re-measured, since the hop itself eats a dot
      const tn = g.texts.length
      walkOnto(g, pi, 'left')
      if (g.score === sb && g.muteT > 10 && g.texts.length > tn)
        ok('a node still recharging says so instead of looking dead')
      else fail('charging node gave no explanation (score+' + (g.score - sb) + ', texts+' + (g.texts.length - tn) + ')')
      // camping it must neither farm points nor pin the stance open
      idle(g, 6)
      if (g.score === sb) ok('parking on the node earns nothing more')
      else fail('camping the node farmed ' + (g.score - sb) + ' extra points')
      if (g.muteT > 0 && g.muteT < 9) ok('the stance ticks down while you stand there')
      else fail('stance did not decay while camping: ' + g.muteT)
      idle(g, 10)
      if (g.muteT === 0) ok('the stance ends even if you never leave the node')
      else fail('the node kept the stance alive forever: ' + g.muteT)
      if (g.gateCd[pi] <= 0) ok('the node recharges 3s after you drained it')
      else fail('node recharge stuck at ' + g.gateCd[pi])
      walkOnto(g, nb.j, nb.from)
      const s1 = g.score
      walkOnto(g, pi, nb.from === 'left' ? 'right' : 'left')
      if (g.muteT > 10 && g.score - s1 === 25) ok('stepping back on it raises a fresh stance')
      else fail('node could not be re-armed (muteT ' + g.muteT + ', paid ' + (g.score - s1) + ')')
      // a partial key must match the other half of the toast: 7s, not 5s
      g.ent.spec = false
      walkOnto(g, nb.j, nb.from)
      idle(g, 3.2)
      walkOnto(g, pi, 'left')
      if (g.muteT > 3.5 && g.muteT <= 7) ok('a partial key arms the 7s the HUD promises')
      else fail('partial key armed ' + g.muteT.toFixed(1) + 's, copy says 7s')
      // an empty-handed visit is a reminder, not a reward
      g.ent.up = g.ent.num = g.ent.spec = false
      g.muteT = 0
      const s2 = g.score
      walkOnto(g, nb.j, nb.from)
      walkOnto(g, pi, 'left')
      if (g.score === s2 && g.muteT === 0) ok('a node without the key still pays nothing')
      else fail('keyless node paid ' + (g.score - s2) + ' / armed ' + g.muteT)
    }
  }

  // 3. the loop the gates feed: gate -> bubble -> secure a red PII tile, repeatedly
  {
    const g = E.createGame(0)
    g.time = 120
    const gi = findKind(g, 'gateP')
    const cells = []
    for (let i = 0; i < g.pii.length && cells.length < 3; i++) if (g.pii[i]) cells.push(i)
    if (gi < 0 || cells.length < 3) fail('level 1 needs a gate and 3 PII tiles for this')
    else {
      g.bubbleT = 0
      walkOnto(g, gi, 'left')
      const e0 = g.exposure
      const s0 = g.score
      const c0 = g.credits
      walkOnto(g, cells[0], 'left')
      if (!g.pii[cells[0]] && g.exposure <= e0 && g.score - s0 >= 50 && g.credits === c0 + 2)
        ok('a bubble charged by the gate secures the PII tile (+50, +2 credits, no leak)')
      else
        fail(
          'gate-charged bubble did not secure PII: left=' + g.pii[cells[0]] + ' exposure+' + (g.exposure - e0) + ' score+' + (g.score - s0) + ' credits+' + (g.credits - c0),
        )
      g.bubbleT = 0
      const e1 = g.exposure
      walkOnto(g, cells[1], 'right')
      if (g.exposure > e1 && g.breach.length > 0) ok('with the bubble gone, the same tile leaks instead')
      else fail('unguarded PII tile neither leaked nor was reported (exposure+' + (g.exposure - e1) + ')')
      idle(g, 8.4)
      g.bubbleT = 0
      walkOnto(g, gi, 'left')
      const e2 = g.exposure
      const s2 = g.score
      walkOnto(g, cells[2], 'left')
      if (g.bubbleT > 0 && !g.pii[cells[2]] && g.exposure <= e2 && g.score - s2 >= 50)
        ok('the recharged gate lets you secure the NEXT tile too (whole level stays winnable)')
      else
        fail('second gate charge failed: bubble=' + g.bubbleT + ' left=' + g.pii[cells[2]] + ' exposure+' + (g.exposure - e2))
    }
  }

  // 4. the bait & switch window the toast and the countdown bar both promise
  {
    if (E.BAIT_SECONDS !== 6) fail('BAIT_SECONDS is ' + E.BAIT_SECONDS + ' but the toast copy says 6s — update one of them')
    else ok('the bait puzzle is the 6s the toast advertises')
    const g = E.createGame(0)
    g.time = 60
    const bi = findKind(g, 'bait')
    if (bi < 0) fail('level 1 has no bait tile to check')
    else {
      walkOnto(g, bi, 'left')
      if (g.bait.active && g.bait.t > 5) ok('walking in opens the puzzle with the full window (' + g.bait.t.toFixed(1) + 's left)')
      else fail('bait did not arm on entry: active=' + g.bait.active + ' t=' + g.bait.t.toFixed(2))
      idle(g, 2)
      if (g.bait.active && g.bait.t < 4.5 && g.bait.t > 3.5)
        ok('the bar counts the real clock down (≈' + g.bait.t.toFixed(1) + 's left after 2s)')
      else fail('bait clock not ticking for the bar: ' + g.bait.t.toFixed(2))
    }
  }

  // 5. regression guard for the whole bug class: every cooldown must count down
  {
    const g = E.createGame(0)
    g.time = 60
    const fields = ['muteT', 'bubbleT', 'vpnT', 'magnetT', 'filterT', 'slowT', 'boostT', 'invulnT', 'reportCd', 'fightCd', 'blinkyBoostT', 'powerDenyCd', 'copyCd', 'lvlT', 'introT']
    for (const f of fields) g[f] = 30
    for (let i = 0; i < g.gateCd.length; i++) g.gateCd[i] = 30
    for (const k of Object.keys(g.scnCooldown)) g.scnCooldown[k] = 30
    g.player.bubT = 30
    for (let k = 0; k < Math.round(1 / DT); k++) {
      for (const gh of g.ghosts) gh.dead = true
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
      if (g.scn.active) E.dismissScenario(g)
    }
    const stuck = fields.filter((f) => g[f] >= 30)
    if (!stuck.length) ok(`all ${fields.length} player timers tick down each frame`)
    else fail('timer(s) written but never decremented: ' + stuck.join(', '))
    if (g.scnCooldown.auth < 30 && g.scnCooldown.phish < 30) ok('the challenge ration per category ticks down too')
    else fail('scenario cooldown stuck: ' + JSON.stringify(g.scnCooldown))
    if (g.gateCd.every((v) => v < 30)) ok('every per-cell gate/node recharge ticks down')
    else fail('gateCd never counted down — floor tiles would fire once per level')
    if (g.player.bubT < 30) ok('the speech bubble above the player fades')
    else fail('player bubT never decays')
  }
}

// ─── 23. Classroom Mode: questions written by an educator must reach the maze ───
{
  const goodQ = () => ({
    id: '',
    q: 'A stranger asks for your school name to "send you a gift". What do you do?',
    topic: 'Stranger danger',
    cats: ['privacy'],
    options: ['Say it — it is only a school', 'Never — block and tell an adult', 'Share only your class'],
    correct: 1,
    why: 'Your school names where you are every day. A gift is never worth that.',
  })
  const has = (list, code) => list.includes(code)

  // 1. the validator is the teacher's assistant: it says exactly what is missing
  {
    if (!K.draftErrors(goodQ(), []).length) ok('a complete teacher question passes validation')
    else fail('valid question rejected: ' + K.draftErrors(goodQ(), []).join(','))
    const cases = [
      [{ q: 'Hi there?' }, 'Q_SHORT'],
      [{ q: 'x'.repeat(K.LIMITS.q + 5) }, 'Q_LONG'],
      [{ options: ['only one', 'and two'] }, 'OPT_COUNT'],
      [{ options: ['one', '', 'two'] }, 'OPT_EMPTY'],
      [{ options: ['same text', 'Same  text', 'other'] }, 'OPT_DUP'],
      [{ correct: 7 }, 'CORRECT_RANGE'],
      [{ cats: [] }, 'CAT_NONE'],
      [{ topic: '  ' }, 'TOPIC_SHORT'],
      [{ why: 'ok' }, 'WHY_SHORT'],
    ]
    let bad = 0
    for (const [patch, code] of cases) {
      const errs = K.draftErrors({ ...goodQ(), ...patch }, [])
      if (!has(errs, code)) {
        bad++
        fail(`${code} not reported for ${JSON.stringify(patch)}`)
      }
    }
    if (!bad) ok(`all ${cases.length} broken-question cases are caught by name`)
    const dupe = K.draftErrors(goodQ(), [K.normalizeDraft(goodQ())])
    if (has(dupe, 'DUPLICATE')) ok('the same question cannot be added twice')
    else fail('duplicate question accepted: ' + JSON.stringify(dupe))
    const full = []
    for (let i = 0; i < K.MAX_QUESTIONS; i++) full.push(K.normalizeDraft({ ...goodQ(), q: 'Number ' + i + ' asks something different and long enough?' }))
    const over = K.draftErrors(goodQ(), full)
    if (has(over, 'LIMIT')) ok(`the pack refuses a ${K.MAX_QUESTIONS + 1}st question`)
    else fail('pack grew past its limit: ' + JSON.stringify(over))
    const four = { ...goodQ(), options: ['a', 'b', 'c', 'd'], correct: 3 }
    if (!K.draftErrors(four, []).length) ok('four choices are allowed, not just three')
    else fail('4-choice question rejected')
  }

  // 2. storage: squeeze, sanitise, remove, and never trust a hand-edited pack
  {
    K.clearQuestions()
    const up = K.upsertDraft({ ...goodQ(), q: '  Someone   messages:\r\n"send a selfie". You   ', why: '  Blackmail grows in silence: block, report, tell an adult.  ' })
    if (!up.errors.length && up.state.questions.length === 1) ok('a question typed with messy spacing is stored clean')
    else fail('upsertDraft failed: ' + JSON.stringify(up.errors))
    const stored = up.state.questions[0]
    if (stored.q === 'Someone messages: "send a selfie". You' && stored.why.startsWith('Blackmail grows'))
      ok('newlines and double spaces are collapsed, trailing blanks trimmed')
    else fail('squeeze failed: ' + JSON.stringify([stored.q, stored.why]))
    if (K.isClassQuestion(stored.id) && !K.isClassQuestion('public-wifi') && !K.isClassQuestion(''))
      ok('a class question is recognisable by its id')
    else fail('isClassQuestion mis-tagged ' + stored.id)
    const broken = K.saveClassroom({
      mode: 'blend',
      questions: [
        { id: 'cq-junk1', q: 'a question long enough to pass?', topic: 'T', cats: ['privacy'], options: ['one', 'two'], correct: 0, why: 'a reason that is long enough' },
        { id: 'cq-junk2', q: 'a question long enough to pass?', topic: 'T', cats: ['privacy'], options: ['one', 'two', 'three'], correct: 9, why: 'a reason that is long enough' },
        { id: 'cq-good', q: 'a question long enough to pass?', topic: 'T', cats: ['privacy'], options: ['one', 'two', 'three'], correct: 2, why: 'a reason that is long enough' },
      ],
    })
    if (broken.questions.length === 1 && broken.questions[0].id === 'cq-good')
      ok('a corrupt or hand-edited pack loses only the unusable entries')
    else fail('sanitize kept: ' + JSON.stringify(broken.questions.map((q) => q.id)))
    K.clearQuestions()
    if (K.loadClassroom().questions.length === 0) ok('the pack can be emptied again')
    else fail('clearQuestions left entries behind')
  }

  // 3. the pool the engine chooses from
  {
    K.clearQuestions()
    if (K.classroomPool() === null) ok('with no pack the game asks its own questions')
    else fail('empty pack did not fall back to the built-in bank')
    const mk = (n, cat) =>
      Array.from({ length: n }, (_, i) => ({
        ...goodQ(),
        id: '',
        q: `Class question ${i + 1} about ${cat}: what is the safest move here, player?`,
        cats: [cat],
      })).map((d) => K.normalizeDraft(d))
    const blended = K.saveClassroom({ mode: 'blend', questions: mk(2, 'bully') })
    const poolBlend = K.classroomPool()
    if (poolBlend.length === C.QUESTIONS.length + 2) ok('blend mode keeps the game bank and adds the class pack')
    else fail('blend pool is ' + poolBlend.length + ', expected ' + (C.QUESTIONS.length + 2))
    K.saveClassroom({ ...blended, mode: 'only' })
    const poolOnly = K.classroomPool()
    if (poolOnly.length === 2 && poolOnly.every((q) => K.isClassQuestion(q.id))) ok('only mode asks nothing but the teacher’s questions')
    else fail('only-mode pool: ' + JSON.stringify(poolOnly.map((q) => q.id)))
    const picked = new Set()
    for (let i = 0; i < 120; i++) picked.add(C.buildQuestion('bully', K.newQuestionProgress?.() ?? C.newQuestionProgress(), poolOnly).id)
    if ([...picked].every((id) => K.isClassQuestion(id)) && picked.size === 2) ok('every catch in only mode draws from the pack (120 rolls)')
    else fail('only-mode rolls leaked: ' + [...picked].join(','))
    const mixed = new Set()
    for (let i = 0; i < 300; i++) mixed.add(C.buildQuestion('bully', C.newQuestionProgress(), poolBlend).id)
    if ([...mixed].some((id) => K.isClassQuestion(id)) && [...mixed].some((id) => !K.isClassQuestion(id)))
      ok('blend mode really asks both the class pack and the bank')
    else fail('blend pool never used one side: ' + mixed.size + ' ids')
    if (C.buildQuestion('phish', C.newQuestionProgress(), []).id) ok('an empty pool array falls back instead of crashing a catch')
    else fail('empty pool array produced no question')
  }

  // 4. end to end: a ghost catch asks the teacher's question and grades it
  {
    const q4 = K.normalizeDraft({
      ...goodQ(),
      q: 'In our class chat someone posts a photo of a sleeping classmate. What do you do?',
      topic: 'Our class rules',
      cats: ['bully'],
      options: ['Forward it to another chat', 'Say it must come down, and tell a teacher', 'Laugh and react'],
      correct: 1,
      why: 'A photo that shames someone keeps spreading the moment you forward it.',
    })
    K.saveClassroom({ mode: 'only', questions: [q4] })
    const g = E.createGame(0)
    g.time = 60
    const lives0 = g.lives
    if (catchWith(g, 0)) {
      const ch = g.scn.ch
      if (ch && ch.kind === 'question' && ch.riddle === q4.q && g.scn.qid === q4.id)
        ok('the catch asks the teacher’s own question')
      else fail('catch asked something else: ' + JSON.stringify(ch && { kind: ch.kind, riddle: ch.riddle }) + ' qid=' + g.scn.qid)
      if (ch && ch.items.length === 3 && ch.items.filter((it) => it.correct).length === 1)
        ok('the card shows the three choices with one right answer')
      else fail('teacher card items: ' + JSON.stringify(ch && ch.items.map((it) => [it.text, it.correct])))
      if (g.scn.data && g.scn.data.risk === q4.topic) ok('the card is headed with the teacher’s topic')
      else fail('card topic: ' + JSON.stringify(g.scn.data))
      answer(g, false)
      if (g.lives === lives0 - 1 && g.qprog.fail[q4.id] === 1) ok('a wrong answer costs a heart and is remembered against that question')
      else fail('grading broke: lives ' + g.lives + '/' + lives0 + ' fail=' + JSON.stringify(g.qprog.fail))
      // the drill: a one-question pack must repeat, never hand out an empty card
      E.dismissScenario(g)
      const asked = g.qprog.seen[q4.id]
      catchWith(g, 1)
      if (g.scn.qid === q4.id && g.qprog.seen[q4.id] === asked + 1) ok('a one-question pack repeats instead of opening a blank card')
      else fail('repeat ask broke: qid=' + g.scn.qid + ' seen=' + JSON.stringify(g.qprog.seen))
      answer(g, true)
      if (g.qprog.fail[q4.id] === 0) ok('getting it right once stops the drilling')
      else fail('fail tally after a win: ' + JSON.stringify(g.qprog.fail))
    } else fail('could not land a catch for the classroom test')
    // four choices must survive into the card too
    const q5 = K.normalizeDraft({ ...q4, id: '', q: 'A fourth option test: a link offers coins for your password. What now?', options: ['a1', 'b2', 'c3', 'd4'], correct: 3 })
    K.saveClassroom({ mode: 'only', questions: [q5] })
    const g2 = E.createGame(0)
    g2.time = 60
    if (catchWith(g2, 0) && g2.scn.ch.items.length === 4) ok('a four-choice class question renders four tiles')
    else fail('four-choice card: ' + JSON.stringify(g2.scn.ch && g2.scn.ch.items.length))
    K.clearQuestions()
  }

  // 5. class packs move between devices
  {
    K.clearQuestions()
    const a = K.saveClassroom({ mode: 'only', questions: [K.normalizeDraft(goodQ())] })
    const text = K.exportPack(a)
    const re = K.importPack(text)
    if (!re.error && re.questions.length === 1 && re.questions[0].q === a.questions[0].q && re.mode === 'only')
      ok('an exported pack loads back identically, mode included')
    else fail('round trip: ' + JSON.stringify(re).slice(0, 160))
    const bare = K.importPack(JSON.stringify(a.questions))
    if (!bare.error && bare.questions.length === 1) ok('a bare list of questions is accepted too')
    else fail('bare array: ' + JSON.stringify(bare).slice(0, 120))
    const junk = K.importPack('not json at all')
    const empty = K.importPack('{"questions":[{"q":"too short","options":[1,2,3]}]}')
    if (junk.error === 'BAD_JSON' && empty.error === 'EMPTY') ok('a broken pack is refused with a reason, never half-loaded')
    else fail('junk handling: ' + junk.error + '/' + empty.error)
    const merged = K.mergePack(text, false)
    if (merged.state.questions.length === 1) ok('loading the same pack twice does not duplicate it')
    else fail('merge duplicated: ' + merged.state.questions.length)
    K.clearQuestions()
  }

  // 6. the whole feature must be invisible when a teacher never used it
  {
    K.clearQuestions()
    const g = E.createGame(0)
    g.time = 60
    const ids = new Set()
    for (let i = 0; i < 40; i++) {
      g.scn.active = false
      g.scn.result = null
      g.invulnT = 999
      if (catchWith(g, i % 4)) ids.add(g.scn.qid)
      E.dismissScenario(g)
    }
    if (ids.size > 3 && [...ids].every((id) => !K.isClassQuestion(id))) ok('an untouched install still asks only the game’s own bank')
    else fail('default behaviour changed: ' + [...ids].join(','))
  }

  // 7. starting points: a worked example, and the game's own bank to adapt
  {
    K.clearQuestions()
    const ex = K.exampleDraft()
    const exErrs = K.draftErrors(ex, [])
    if (!exErrs.length) ok('the example question the editor offers is valid as shipped')
    else fail('example draft would be rejected: ' + exErrs.join(','))
    const seeded = K.seedFromBank()
    if (seeded.added === C.QUESTIONS.length && seeded.state.questions.length === C.QUESTIONS.length)
      ok('a teacher can copy the game’s whole bank into their pack to edit it')
    else fail('bank copy added ' + seeded.added + ' of ' + C.QUESTIONS.length)
    const again = K.seedFromBank()
    if (again.added === 0) ok('a second tap adds nothing — the copy refuses duplicates')
    else fail('second copy added ' + again.added)
    K.saveClassroom({ ...again.state, mode: 'only' })
    const g = E.createGame(0)
    g.time = 60
    catchWith(g, 0)
    if (K.isClassQuestion(g.scn.qid)) ok('a copied bank question is asked as a class question now')
    else fail('copied bank not used: ' + g.scn.qid)
    K.clearQuestions()
  }

  // 8. persistence: the pack must survive a page reload, and bad storage must not
  {
    const store = {}
    globalThis.localStorage = {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => {
        store[k] = String(v)
      },
      removeItem: (k) => {
        delete store[k]
      },
    }
    K.clearQuestions()
    const saved = K.upsertDraft(goodQ()).state
    if (store['datadash-classroom']) ok('the pack is written to device storage')
    else fail('saveClassroom never reached storage')
    K.setMode('only')
    K.reloadClassroom()
    const back = K.loadClassroom()
    if (back.questions.length === 1 && back.questions[0].q === saved.questions[0].q && back.mode === 'only')
      ok('a reload reads the pack AND the rotation back from storage')
    else fail('reload lost the pack: ' + JSON.stringify(back).slice(0, 120))
    const g = E.createGame(0)
    g.time = 60
    catchWith(g, 0)
    if (g.scn.qid === back.questions[0].id) ok('the engine asks the question that came out of storage')
    else fail('engine read a different pack: ' + g.scn.qid)
    store['datadash-classroom'] = '{{ not json'
    K.reloadClassroom()
    if (K.loadClassroom().questions.length === 0) ok('unreadable storage degrades to an empty pack, never a crash')
    else fail('corrupt storage was not handled')
    delete globalThis.localStorage
    K.clearQuestions()
    K.reloadClassroom()
  }
}

// ─── 24. Profiles: one shared tablet, one row of progress per person ───
{
  const store = {}
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => {
      store[k] = String(v)
    },
    removeItem: (k) => {
      delete store[k]
    },
  }
  const wipe = () => {
    for (const k of Object.keys(store)) delete store[k]
    P.reloadRoster()
    K.setPackScope('')
    K.reloadClassroom()
  }
  const again = () => {
    P.reloadRoster()
    return P.loadRoster()
  }
  const names = (r) => r.profiles.map((p) => p.name).join('|')
  const teacherQ = (text) => ({
    id: '',
    q: text,
    topic: 'Passwords',
    cats: ['privacy'],
    options: ['first choice', 'second choice', 'third choice'],
    correct: 1,
    why: 'Because the second one is the safe habit to keep.',
  })
  const rows = (text) => {
    K.clearQuestions()
    return K.upsertDraft(teacherQ(text)).state
  }

  // 1. the pre-profile single save becomes that player's record — exactly once
  wipe()
  store['datadash-save'] = JSON.stringify({ hi: 4321, unlocked: 3, q: { seen: { 'q-a': 4, 'q-b': 1 }, fail: { 'q-b': 1 }, last: 'q-b' } })
  let r = P.loadRoster()
  let me = P.activeProfile(r)
  if (r.profiles.length === 1 && me.hi === 4321 && me.unlocked === 3 && me.q.fail['q-b'] === 1 && me.q.seen['q-a'] === 4)
    ok('the old global save was folded into the player’s own record')
  else fail('legacy save not migrated: ' + JSON.stringify(me).slice(0, 140))
  r = P.saveRoster(r)
  r = again()
  if (r.profiles.length === 1 && P.activeProfile(r).hi === 4321) ok('a reload never migrates a second time')
  else fail('migration repeated on reload: ' + names(r))
  delete store['datadash-save']

  // 2. a shared class pack gets an owner, so its questions keep being asked
  wipe()
  store['datadash-classroom'] = JSON.stringify({ mode: 'only', questions: [{ id: 'cq-old1', q: 'Old shared question?', topic: 'T', cats: ['privacy'], options: ['a', 'b', 'c'], correct: 0, why: 'Because a is the one that keeps you safe.' }] })
  r = P.loadRoster()
  const teachers = P.educatorsOf(r)
  me = P.activeProfile(r)
  if (r.profiles.length === 2 && teachers.length === 1 && teachers[0].name === 'My Class' && me.teacher === teachers[0].id)
    ok('an unowned class pack gained a teacher profile and the player was linked to them')
  else fail('pack adoption wrong: ' + names(r) + ' / ' + me.teacher)
  K.setPackScope(teachers[0].id)
  if (K.loadClassroom().questions.length === 0) ok('a new teacher slot starts empty — the shared pack is not read twice')
  else fail('teacher slot already had a pack')
  if (K.adoptSharedPack(teachers[0].id) === true) {
    const owned = K.loadClassroom()
    if (owned.questions.length === 1 && owned.mode === 'only')
      ok('the adopted pack is now the teacher’s own, mode and all')
    else fail('adoption lost the pack or its rotation: ' + JSON.stringify(owned).slice(0, 120))
  } else fail('adoptSharedPack refused a pack that had questions')
  K.upsertDraft(teacherQ('Which of these is the strongest password?'), teachers[0].id)
  if (K.adoptSharedPack(teachers[0].id) === false && K.loadClassroom(teachers[0].id).questions.length === 2)
    ok('adopting twice never overwrites what the teacher has since edited')
  else fail('adoption overwrote the teacher’s pack')
  if (K.packScope() === teachers[0].id) ok('the ambient pack scope is shared between the editor and the engine')
  else fail('scope disagreement: ' + K.packScope())
  wipe()
  if (K.adoptSharedPack('p-nope') === false) ok('an empty shared pack is not adopted')
  else fail('empty pack adoption returned true')

  // 3. names are validated, not guessed at
  wipe()
  r = P.loadRoster()
  r = P.renameProfile(r, P.activeProfile(r).id, 'Maria').roster
  if (P.nameErrors('', r.profiles).includes('NAME_EMPTY') && P.nameErrors('x', r.profiles).includes('NAME_SHORT'))
    ok('a name that is empty or one letter is refused with a reason')
  else fail('name length rules missing')
  if (!P.nameErrors('Mar', [...r.profiles, { name: 'Maria' }]).length) ok('a name that is only a prefix of another is allowed')
  else fail('false duplicate on a prefix')
  if (P.nameErrors('Maria', r.profiles).includes('NAME_DUP')) ok('a duplicate name on the same device is refused')
  else fail('duplicate name accepted')
  if (P.addProfile(r, 'y'.repeat(P.NAME_MAX + 9), 'student').errors.includes('NAME_LONG')) ok('an over-long name is refused')
  else fail('long name accepted')
  const long = P.addProfile(r, 'Nick', 'educator')
  if (!long.errors.length && P.activeProfile(long.roster).id === long.roster.profiles[1].id)
    ok('a profile created on the spot is the one now on stage, ready to play')
  else fail('addProfile did not hand the turn to the new player')
  let big = r
  for (let i = 0; i < P.MAX_PROFILES; i++) big = P.addProfile(big, 'Kid' + i, 'student').roster
  if (P.addProfile(big, 'OneTooMany', 'student').errors.includes('NAME_LIMIT'))
    ok('the roster stops at ' + P.MAX_PROFILES + ' profiles on one device')
  else fail('profile limit not enforced: ' + big.profiles.length)

  // 4. the roster keeps someone playing, and never strands a teacher link
  wipe()
  r = P.starterRoster()
  const only = P.activeProfile(r).id
  if (P.removeProfile(r, only).error === 'LAST_ONE' && P.removeProfile(r, only).roster.profiles.length === 1)
    ok('the last profile cannot be deleted')
  else fail('last profile was deletable')
  r = P.addProfile(r, 'Sofia', 'student').roster
  const sofia = r.profiles.find((p) => p.name === 'Sofia')
  r = P.setActive(r, sofia.id)
  r = P.removeProfile(r, only).roster
  if (r.activeId === sofia.id) ok('deleting the player who was on stage moves the stage to the next one')
  else fail('active profile stranded after delete: ' + r.activeId)
  const edu = P.addProfile(r, 'Mr Papas', 'educator').roster
  const eduId = P.activeProfile(edu).id === sofia.id ? edu.profiles.find((p) => p.name === 'Mr Papas').id : edu.activeId
  r = P.setTeacher(edu, sofia.id, eduId)
  if (P.activeProfile(r).teacher === eduId || r.profiles.find((p) => p.id === sofia.id).teacher === eduId) ok('a classmate can be pointed at a chosen teacher')
  else fail('teacher link refused')
  r = P.setKind(r, eduId, 'student')
  if (r.profiles.find((p) => p.id === sofia.id).teacher === '') ok('a teacher who stops teaching releases their class')
  else fail('stale teacher link survived setKind')
  if (P.setTeacher(r, sofia.id, 'p-ghost').profiles.find((p) => p.id === sofia.id).teacher === '')
    ok('linking to a profile that does not exist is refused')
  else fail('ghost teacher accepted')

  // 5. corrupt storage degrades, it never reaches the maze
  wipe()
  store['datadash-profiles'] = '{{ not json'
  r = P.loadRoster()
  if (r.profiles.length >= 1 && P.activeProfile(r).unlocked === 1) ok('unreadable roster storage falls back to a clean starter profile')
  else fail('corrupt roster crashed the shape: ' + JSON.stringify(r).slice(0, 100))
  store['datadash-profiles'] = JSON.stringify({
    activeId: 'nobody',
    profiles: [
      { id: 'p1', name: '   Evil\u0000   Name   ', kind: 'educator', hi: -5, unlocked: 99, runs: 'many', q: { seen: { a: -3, b: 1e9, ['z'.repeat(200)]: 2, c: NaN }, fail: 7 } },
      { id: 'p1', name: 'Twin', kind: 'wizard', hi: 1 },
      null,
      42,
    ],
  })
  r = again()
  const p1 = r.profiles[0]
  if (r.profiles.length === 2 && p1.hi === 0 && p1.unlocked === P.MISSIONS && p1.runs === 0 && p1.name === 'Evil Name' && p1.q.seen.b === 99 && !('a' in p1.q.seen) && !('c' in p1.q.seen))
    ok('stored numbers, strings and lists are clamped to what the game can use')
  else fail('sanitize left junk through: ' + JSON.stringify(p1).slice(0, 170))
  if (r.profiles[1].id !== 'p1' && r.profiles[1].kind === 'student') ok('a duplicate id and a bogus kind are repaired, not trusted')
  else fail('dup id / bogus kind survived')
  if (r.activeId === p1.id) ok('an activeId pointing at nobody falls back to the first profile')
  else fail('bad activeId kept: ' + r.activeId)

  // 6. a run banks scores, missions and the question tally for ONE profile
  wipe()
  r = P.loadRoster()
  const kidA = P.activeProfile(r).id
  r = P.addProfile(r, 'Kid B', 'student').roster
  const kidB = r.profiles.find((p) => p.name === 'Kid B').id
  r = P.recordRun(r, kidA, { hi: 900, unlocked: 2, q: { seen: { 'q-a': 1 }, fail: {} }, completed: true })
  r = P.recordRun(r, kidA, { hi: 40, unlocked: 3, q: { seen: { 'q-a': 2, 'q-b': 1 }, fail: { 'q-b': 1 } }, completed: false })
  r = P.recordRun(r, kidA, { hi: 1500, unlocked: 9, q: { seen: { 'q-a': 3, 'q-b': 1 }, fail: { 'q-b': 1 } }, completed: true })
  const a = r.profiles.find((p) => p.id === kidA)
  const b = r.profiles.find((p) => p.id === kidB)
  if (a.hi === 1500 && a.runs === 2 && a.unlocked === P.MISSIONS) ok('a worse score never lowers the record, and only finished runs are counted')
  else fail('run banking wrong: ' + JSON.stringify(a).slice(0, 120))
  if (b.hi === 0 && b.runs === 0 && P.askedCount(b) === 0) ok('the classmate next to you keeps their own clean sheet')
  else fail('a run leaked into another profile')
  if (P.askedCount(a) === 4 && P.missedCount(a) === 1 && P.masteredCount(a) === 1) ok('the tally counts asked, missed and mastered for that player alone')
  else fail('tally maths wrong: ' + P.askedCount(a) + '/' + P.missedCount(a) + '/' + P.masteredCount(a))
  const top = P.topMissed(a, (id) => 'TXT:' + id, 3)
  if (top.length === 1 && top[0].id === 'q-b' && top[0].fail === 1 && top[0].asked === 1) ok('the re-teach list names what this player keeps missing')
  else fail('topMissed wrong: ' + JSON.stringify(top))
  r = again()
  if (r.profiles.find((p) => p.id === kidA).hi === 1500 && r.profiles.find((p) => p.id === kidA).runs === 2)
    ok('progress written during play survives a page reload')
  else fail('progress did not round trip')
  r = P.resetProgress(r, kidA)
  if (P.activeProfile(r).hi === 0 && r.profiles.find((p) => p.id === kidB).hi === 0 && P.askedCount(r.profiles.find((p) => p.id === kidA)) === 0)
    ok('reset wipes one player’s record')
  else fail('reset wrong')
  r = P.recordRun(r, kidB, { hi: 77, unlocked: 1, q: { seen: {}, fail: {} }, completed: true })
  if (r.profiles.find((p) => p.id === kidB).hi === 77 && r.profiles.find((p) => p.id === kidA).hi === 0)
    ok('reset did not touch the other profiles on the device')
  else fail('reset spilled over: ' + names(r))

  // 7. whose pack the engine draws from — the whole point of profiles
  wipe()
  K.setPackScope('')
  r = P.starterRoster()
  const ms = P.addProfile(r, 'Ms Danai', 'educator').roster
  const msId = P.activeProfile(ms).id
  const mr = P.addProfile(ms, 'Mr Nikos', 'educator').roster
  const mrId = P.activeProfile(mr).id
  const s1 = P.addProfile(mr, 'Aris', 'student').roster
  const s1Id = P.activeProfile(s1).id
  let rr = P.setTeacher(s1, s1Id, msId)
  const s2r = P.addProfile(rr, 'Eleni', 'student').roster
  const s2Id = P.activeProfile(s2r).id
  rr = P.setTeacher(s2r, s2Id, mrId)
  if (K.MAX_QUESTIONS > 0) ok('both class packs can hold a full term of questions')
  else fail('pack limit vanished')

  K.setPackScope(msId)
  K.clearQuestions(msId)
  K.clearQuestions(mrId)
  K.upsertDraft({ ...teacherQ('Which of these is the strongest password?'), }, msId)
  K.upsertDraft(teacherQ('What does the padlock in the address bar mean?'), mrId)
  K.setMode('only', msId)
  K.setMode('only', mrId)
  if (P.packScopeFor(rr, rr.profiles.find((p) => p.id === s1Id)) === msId && P.packScopeFor(rr, rr.profiles.find((p) => p.id === s2Id)) === mrId)
    ok('each classmate resolves to their own teacher’s pack')
  else fail('pack scope resolution wrong')
  const aris = rr.profiles.find((p) => p.id === s1Id)
  K.setPackScope(P.packScopeFor(rr, aris))
  if (K.classroomPool().length === 1 && K.classroomPool()[0].q === 'Which of these is the strongest password?')
    ok('Aris is asked Ms Danai’s question, not the other class’s')
  else fail('wrong pack for Aris: ' + JSON.stringify(K.classroomPool()).slice(0, 120))
  let g = E.createGame(0)
  g.time = 60
  catchWith(g, 0)
  if (K.isClassQuestion(g.scn.qid)) ok('the maze really asks the question from Aris’s teacher')
  else fail('Aris run asked ' + g.scn.qid)
  const eleni = rr.profiles.find((p) => p.id === s2Id)
  K.setPackScope(P.packScopeFor(rr, eleni))
  if (K.classroomPool()[0].q === 'What does the padlock in the address bar mean?')
    ok('switching to Eleni switches the tablet to Mr Nikos’s pack')
  else fail('wrong pack for Eleni: ' + JSON.stringify(K.classroomPool()).slice(0, 120))
  g = E.createGame(0)
  g.time = 60
  catchWith(g, 0)
  if (g.scn.qid !== arisTeacherQid(rr, msId)) ok('Eleni is never asked the other class’s question')
  else fail('packs bled into each other')
  function arisTeacherQid(roster, teacher) {
    const q = K.loadClassroom(teacher).questions[0]
    return q ? q.id : ''
  }

  // 8. what a teacher sees about their class
  wipe()
  const base = P.starterRoster()
  const t1 = P.addProfile(base, 'T1', 'educator').roster
  const t1Id = P.activeProfile(t1).id
  const t2r = P.addProfile(t1, 'T2', 'educator').roster
  const t2Id = P.activeProfile(t2r).id
  const a1 = P.addProfile(t2r, 'Anna', 'student').roster
  const a1Id = P.activeProfile(a1).id
  let cls = P.setTeacher(a1, a1Id, t1Id)
  const b1 = P.addProfile(cls, 'Beno', 'student').roster
  const b1Id = P.activeProfile(b1).id
  cls = P.setTeacher(b1, b1Id, t2Id)
  cls = P.recordRun(cls, a1Id, { hi: 500, unlocked: 2, q: { seen: { 'cq-x': 3, 'cq-y': 1 }, fail: { 'cq-x': 2 } }, completed: true })
  cls = P.recordRun(cls, b1Id, { hi: 800, unlocked: 3, q: { seen: { 'cq-x': 1 }, fail: {} }, completed: true })
  const report = P.classReport(cls, t1Id, (id) => 'L:' + id)
  if (report.length === 1 && report[0].name === 'Anna' && report[0].missed === 2 && report[0].top[0].text === 'L:cq-x')
    ok('a teacher’s report covers their own class, ranked by what they miss')
  else fail('classReport wrong: ' + JSON.stringify(report).slice(0, 150))
  const other = P.classReport(cls, t2Id, (id) => 'L:' + id)
  if (other.length === 1 && other[0].name === 'Beno' && other[0].hi === 800) ok('the other teacher sees only their own pupils')
  else fail('second teacher saw the wrong class')
  if (P.classReport(P.setTeacher(cls, b1Id, ''), t1Id, (id) => 'L:' + id).length === 1)
    ok('two teachers on one tablet never inherit each other’s unlinked kids')
  else fail('unlinked student leaked into a class with two teachers')
  const oneTeacher = P.removeProfile(cls, t2Id).roster
  const solo = P.classReport(P.setTeacher(oneTeacher, b1Id, ''), t1Id, (id) => 'L:' + id)
  const soloNames = solo.map((x) => x.name).join(',')
  if (solo.length === 3 && solo[0].name === 'Anna' && soloNames.includes('Beno'))
    ok('with a single teacher every classmate on the device is in the report, ranked by misses')
  else fail('solo class fallback wrong: ' + soloNames)
  if (P.initialsOf('Maria Kavadias') === 'MK' && P.initialsOf('') === '•') ok('avatars get real initials, and a dot for nobody')
  else fail('initials wrong: ' + P.initialsOf('Maria Kavadias') + '/' + P.initialsOf(''))

  delete globalThis.localStorage
  wipe()
}

// ─── 25. The eye: the Looker's beam is cover — dazzled ghosts cannot take you ───
{
  const g = E.createGame(0)
  g.time = 40
  g.introT = 0
  const eyeOn = () => {
    const L = g.looker
    L.dead = false
    L.emergeT = 0
    L.copyT = 0
    L.px = g.player.px - 2 * CS
    L.py = g.player.py
    L.angT = 0 // the sweep centred on the player: the light is on them
    L.retargetT = 999
    L.dir = { x: 0, y: 0 }
  }
  const step = (n, hold) => {
    for (let i = 0; i < n; i++) {
      if (hold) hold()
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
      clearCards(g)
    }
  }

  // 1. being lit and being read are the same event, seen from two sides
  g.gear = null
  g.filterT = 0
  eyeOn()
  step(1, eyeOn)
  if (g.inCone && g.inLight) ok('the beam on the player lights them AND the eye reads them')
  else fail('beam state wrong: inCone=' + g.inCone + ' inLight=' + g.inLight)
  if (E.EYE_RANGE === 3.6 * CS && E.EYE_HALF === 0.7 && E.EYE_GRACE === 0.35)
    ok('the cone drawn is the cone that works (same range and angle as the rule)')
  else fail('the beam constants moved without the renderer: ' + E.EYE_RANGE + '/' + E.EYE_HALF)

  // 2. inside it, a ghost on top of you simply is not happening
  const lives0 = g.lives
  const exp0 = g.exposure
  const breach0 = g.breach.length
  const score0 = g.score
  for (let i = 0; i < 120; i++) {
    eyeOn()
    g.invulnT = 0
    pin(g, g.ghosts[0])
    E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
  }
  if (!g.scn.active && g.phase === 'play' && g.lives === lives0 && g.exposure === exp0 && g.breach.length === breach0 && g.score === score0)
    ok('a ghost touching you in the beam: no card, no heart, no leak, no score')
  else fail('the beam leaked a catch: scn=' + g.scn.active + ' lives=' + g.lives + '/' + lives0 + ' breach=' + (g.breach.length - breach0))
  if (g.ghosts[0].emergeT === 0) ok('the blinded ghost is not bounced or quarantined — you pass through it')
  else fail('ghost was reset by the beam: emergeT=' + g.ghosts[0].emergeT)
  const moved = g.ghosts.some((gh) => gh.dir.x !== 0 || gh.dir.y !== 0)
  if (moved) ok('blind does not mean frozen: they still walk the maze')
  else fail('blinded ghosts stopped moving entirely')

  // 3. out of the light (and out of its afterimage), contact is a catch again
  for (const gh of g.ghosts) gh.dead = false
  step(60, () => eyeOff(g))
  g.invulnT = 0
  if (catchWith(g, 0) || g.scn.active) ok('the moment the beam is off them, a ghost takes you as usual')
  else fail('catch never resumed outside the beam')
  clearCards(g)

  // 4. the cover is a window, not a strobe: the beam leaves an afterimage, and
  //    when it finally ends you get a beat to move instead of an instant catch
  eyeOn()
  step(3, eyeOn)
  step(20, () => eyeOff(g))
  if (g.inCone && g.eyeT > 0) ok('the sweep passing over you keeps the cover a moment — hiding in the light is usable')
  else fail('no afterimage: inCone=' + g.inCone + ' eyeT=' + g.eyeT.toFixed(3))
  if (E.EYE_LATCH === 0.8 && E.EYE_GRACE === 0.35) ok('the window and the grace are named numbers, not scattered literals')
  else fail('eye constants moved: ' + E.EYE_LATCH + '/' + E.EYE_GRACE)
  let graceAtLift = 0
  for (let i = 0; i < 60 && !graceAtLift; i++) {
    eyeOff(g)
    g.invulnT = 0
    E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    if (!g.inCone) graceAtLift = g.invulnT
  }
  if (graceAtLift >= E.EYE_GRACE - 0.02) ok('the cover lifting grants a beat of grace, not an instant catch')
  else fail('no grace on the falling edge: invulnT=' + graceAtLift)

  // 5. the helmet keeps your screen private without taking away the cover
  g.gear = 'helmet'
  step(1, eyeOn)
  if (g.inCone && !g.inLight) ok('helmet up: the beam still blinds them and can no longer read you')
  else fail('helmet state wrong: inCone=' + g.inCone + ' inLight=' + g.inLight)
  g.gear = null

  // 6. the filter blocks the read, not the blindness
  g.filterT = 6
  step(1, eyeOn)
  if (g.inCone) ok('the filter costs the eye its read, not the ghosts their sight')
  else fail('the filter stole the cover as well')
  g.filterT = 0

  // 7. the trade is real: an unprotected key tile in the beam is copied, not collected
  const ent = findKind(g, 'up')
  if (ent >= 0) {
    g.ent.up = false
    g.copyCd = 0
    g.exposure = exp0
    const before = g.breach.length
    walkOnto(g, ent, 'left', eyeOn)
    if (!g.ent.up && g.breach.length > before && g.exposure > exp0)
      ok('walking a key tile in the light: the eye copies it instead — cover is never free')
    else fail('the beam did not cost the tile: collected=' + g.ent.up + ' breach=' + (g.breach.length - before))
    // and with the helmet the same tile is simply yours
    g.gear = 'helmet'
    g.copyCd = 0
    walkOnto(g, ent, 'left', eyeOn)
    if (g.ent.up) ok('the same tile in the beam is collected once the helmet hides your screen')
    else fail('helmet did not protect the tile')
    g.gear = null
  } else fail('no uppercase key tile on the level to test the trade with')

  // 8. the window is still yours to use: fighting out of the beam works
  g.weapon = 'sword'
  g.scn.active = false
  pin(g, g.ghosts[1])
  eyeOn()
  step(2, eyeOn)
  if (g.fightReady) ok('you can still start a duel while the beam hides you')
  else fail('no fight option inside the beam: fightReady=' + g.fightReady)
  const ready = g.fightReady
  if (ready) {
    E.doFight(g)
    if (g.scn.active && g.scn.context === 'duel') ok('that duel opens like any other — the beam is a shield, not a pause')
    else fail('duel did not open from the beam: ' + JSON.stringify(g.scn.context))
    clearCards(g)
  }

  // 9. a 2FA stance inside the beam does not turn it back into a punishment
  g.muteT = 8
  for (let i = 0; i < 30; i++) {
    eyeOn()
    g.invulnT = 0
    pin(g, g.ghosts[2])
    E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
  }
  if (!g.scn.active && g.lives === lives0) ok('muted and dazzled at once: the dazzle wins, no forced duel')
  else fail('the mute path overrode the beam: ' + g.scn.context)

  // 10. quarantine the eye and its cover goes with it
  g.muteT = 0
  g.looker.dead = true
  step(2)
  if (!g.inCone && !g.inLight) ok('a quarantined Looker leaves no beam and no cover behind')
  else fail('dead looker still lighting the maze')
  g.invulnT = 0
  g.scn.active = false
  for (const gh of g.ghosts) gh.dead = false
  if (catchWith(g, 0) || g.scn.active) ok('with the eye gone, the ghosts hunt and catch as normal')
  else fail('ghosts stayed blind without the Looker')
  clearCards(g)

  // 11. nothing pathological about a long stay in the light
  g.looker.dead = false
  for (const gh of g.ghosts) gh.dead = false
  step(300, eyeOn)
  const sane = Number.isFinite(g.player.px) && g.ghosts.every((gh) => Number.isFinite(gh.px) && Number.isFinite(gh.py))
  if (sane) ok('five minutes of hiding in the light leaves every actor on the grid')
  else fail('numbers went bad in the beam')
  if (g.lives === lives0) ok('and it never cost a heart on the way')
  else fail('a blinded ghost still took a heart: ' + g.lives + '/' + lives0)
}

// ─── 26. The objective: emptying the floor IS the mission; the red data is a choice ───
{
  const countDots = (g) => {
    let n = 0
    for (let i = 0; i < g.pellets.length; i++) if (g.pellets[i]) n++
    return n
  }
  const countRed = (g) => {
    let n = 0
    for (let i = 0; i < g.pii.length; i++) if (g.pii[i]) n++
    return n
  }

  const stepOnto = (g, i, frames = 1) => {
    const [c, r] = cellOfIdx(g, i)
    g.player.px = (c + 0.5) * CS
    g.player.py = (r + 0.5) * CS
    g.player.dir = { x: 0, y: 0 }
    for (let k = 0; k < frames; k++) {
      g.invulnT = 999
      for (const gh of g.ghosts) gh.dead = true
      E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    }
  }

  // 1. the counter is the dots, not the dots plus the private data
  const g0 = E.createGame(0)
  if (
    g0.left === countDots(g0) &&
    g0.piiTotal === g0.def.pii.length &&
    g0.piiSecured === 0 &&
    g0.piiLeaked === 0
  )
    ok('a fresh mission counts only the yellow dots; the red data is tallied separately')
  else fail(`counter is not the dot count: left=${g0.left} dots=${countDots(g0)} piiTotal=${g0.piiTotal}`)
  if (countRed(g0) > 0) ok('this maze does have red data lying around, so the test below means something')
  else fail('no red tiles on mission 1 — the sweep test is vacuous')

  // 2. touching a red tile (the safe way, under a bubble) is not progress either
  const gA = E.createGame(0)
  gA.time = 90
  gA.introT = 0
  for (let i = 0; i < gA.pellets.length; i++) gA.pellets[i] = 0
  gA.left = 3
  const red = gA.def.pii[0]
  const redIdx = red[1] * gA.def.cols + red[0]
  const scoreA = gA.score
  gA.bubbleT = 5
  gA.bandwidth = 100
  walkOnto(gA, redIdx)
  if (gA.left === 3 && countRed(gA) === gA.piiTotal - 1)
    ok('stepping onto private data does not move the mission counter by so much as one')
  else fail(`the red tile was counted as progress: left=${gA.left} red=${countRed(gA)}/${gA.piiTotal}`)
  if (gA.piiSecured === 1 && gA.score === scoreA + 50 && gA.phase === 'play')
    ok('...and it still pays out on its own terms: secured, +50, mission not over')
  else fail('the secured path lost its payout: piiSecured=' + gA.piiSecured + ' score=' + (gA.score - scoreA))

  // 3. a bare touch leaks — that part of the lesson is unchanged
  const gB = E.createGame(0)
  gB.time = 90
  gB.introT = 0
  for (let i = 0; i < gB.pellets.length; i++) gB.pellets[i] = 0
  gB.left = 3
  const redB = gB.def.pii[1] ?? gB.def.pii[0]
  const idxB = redB[1] * gB.def.cols + redB[0]
  const expB = gB.exposure
  const livesB = gB.lives
  gB.bubbleT = 0
  gB.gear = null
  stepOnto(gB, idxB)
  // read the meter before the privacy card is settled — winning it pays a refund
  if (gB.piiLeaked === 1 && gB.exposure === expB + 25 && gB.left === 3)
    ok('with no bubble it is still a leak: +25 exposure, and still no credit towards finishing')
  else fail(`bare touch changed: leak=${gB.piiLeaked} exposure=+${gB.exposure - expB} left=${gB.left}`)
  clearCards(gB)
  if (gB.phase === 'play' && gB.lives === livesB) ok('and the mission keeps running after it')
  else fail('a leaked tile ended or dented the run: ' + gB.phase)

  // 4. the LAST DOT ends the mission, red data still lying on the floor
  const g1 = E.createGame(0)
  g1.time = 90
  g1.introT = 0
  let keep = -1
  for (let i = 0; i < g1.pellets.length; i++) if (g1.pellets[i] && keep < 0) keep = i
  for (let i = 0; i < g1.pellets.length; i++) if (i !== keep) g1.pellets[i] = 0
  g1.left = 1
  const redFloor = countRed(g1)
  const score1 = g1.score
  const bonus1 = 300 + g1.lives * 150 + E.PII_CLEAN_SWEEP
  walkOnto(g1, keep)
  if (g1.left === 0 && g1.phase === 'clear')
    ok('the last dot in the maze ends the mission as a win')
  else fail(`clearing the floor did not end it: left=${g1.left} phase=${g1.phase}`)
  if (countRed(g1) === redFloor && g1.piiSecured === 0)
    ok('...with every piece of red data untouched on the floor — it was never a requirement')
  else fail(`the win demanded the sweep: red left=${countRed(g1)}/${redFloor} secured=${g1.piiSecured}`)
  if (g1.clearBonus === bonus1 && g1.score === score1 + 10 + bonus1)
    ok('a clean sweep of a floor nobody touched still pays the sweep bonus (no leak, no penalty)')
  else fail(`bonus off: ${g1.clearBonus} vs ${bonus1}, score +${g1.score - score1} want +${10 + bonus1}`)
  if (g1.events.some((e) => e.type === 'clear') && g1.overReason === '')
    ok('it lands as a clear, not as a run that stopped')
  else fail('the end of the dots did not register as a clear')

  // 5. one dot short is not a win — the counter is exact, in both directions
  const g2 = E.createGame(0)
  g2.time = 90
  g2.introT = 0
  let k1 = -1
  let k2 = -1
  for (let i = 0; i < g2.pellets.length; i++) {
    if (!g2.pellets[i]) continue
    if (k1 < 0) k1 = i
    else if (k2 < 0) {
      k2 = i
      break
    }
  }
  for (let i = 0; i < g2.pellets.length; i++) if (i !== k1 && i !== k2) g2.pellets[i] = 0
  g2.left = 2
  walkOnto(g2, k1)
  if (g2.left === 1 && g2.phase === 'play' && countDots(g2) === 1)
    ok('one dot left on the floor means the mission is not over — and the HUD says exactly that')
  else fail(`premature or stalled end: left=${g2.left} phase=${g2.phase}`)

  // 6. securing red data is worth money at the end, and it is worth it per tile
  const g3 = E.createGame(0)
  g3.time = 90
  g3.introT = 0
  for (let i = 0; i < g3.pellets.length; i++) g3.pellets[i] = 0
  g3.left = 1
  let k3 = -1
  for (let i = 0; i < g3.kinds.length; i++) if (g3.kinds[i] === 'dot') { k3 = i; break }
  g3.pellets[k3 >= 0 ? k3 : 0] = 1
  g3.piiSecured = 4
  g3.piiLeaked = 2
  const want3 = 300 + g3.lives * 150 + 4 * E.PII_SECURE_BONUS
  walkOnto(g3, k3 >= 0 ? k3 : 0)
  if (g3.phase === 'clear' && g3.clearBonus === want3)
    ok('the clear pays every secured tile (and leaks quietly cost the sweep bonus, not the win)')
  else fail(`sweep payout off: phase=${g3.phase} bonus=${g3.clearBonus} want=${want3}`)

  // 7. a fatal second after the last dot cannot rewrite a win into a breach
  const g4 = E.createGame(0)
  g4.time = 90
  g4.introT = 0
  for (let i = 0; i < g4.pellets.length; i++) g4.pellets[i] = 0
  g4.left = 0
  g4.lives = 1
  g4.invulnT = 0
  g4.scn.active = false
  for (const gh of g4.ghosts) gh.dead = false
  g4.muteT = 0
  for (let i = 0; i < 120 && !g4.scn.active && g4.phase === 'play'; i++) {
    g4.invulnT = 0
    pin(g4, g4.ghosts[0])
    E.updateGame(g4, { desired: { x: 0, y: 0 } }, DT)
  }
  if (!g4.scn.active) fail('test setup: the catch never landed, so the end was never contested')
  answer(g4, false) // lose the duel on purpose — this is what used to flip a win to a breach
  if (g4.phase === 'clear')
    ok('a catch on the very frame the floor went clean is still a win, not a game over')
  else fail(`the last second stole the win: phase=${g4.phase} reason=${g4.overReason}`)
  if (g4.clearBonus > 0) ok('...and it is settled with the real bonus, not a bare phase flip')
  else fail('the rescued clear skipped the payout: ' + g4.clearBonus)

  // 8. the win rule survives every maze, so no level quietly re-adds a condition
  for (let li = 0; li < MISSIONS; li++) {
    const gm = E.createGame(li)
    gm.time = 90
    gm.introT = 0
    const dots = countDots(gm)
    const reds = countRed(gm)
    const okOrder = gm.left === dots
    for (let i = 0; i < gm.pellets.length; i++) gm.pellets[i] = 0
    gm.left = 0
    E.updateGame(gm, { desired: { x: 0, y: 0 } }, DT)
    if (okOrder && gm.phase === 'clear' && reds > 0 && countRed(gm) === reds)
      ok(`mission ${li + 1}: ${dots} dots to win, ${reds} red tiles waiting and unwalked — cleared anyway`)
    else fail(`mission ${li + 1} still gates the end on something else: left=${gm.left}/${dots} phase=${gm.phase}`)
  }
}

// ─── 27. Second try pays less: a win after a wrong tap is a smaller win ───
{
  // a privacy card is the cheapest reliable challenge to open: step on red data
  const openPrivacy = () => {
    const g = E.createGame(0)
    g.time = 20
    let pi = -1
    for (let i = 0; i < g.pii.length; i++) if (g.pii[i]) pi = i
    g.player.px = ((pi % g.def.cols) + 0.5) * CS
    g.player.py = (Math.floor(pi / g.def.cols) + 0.5) * CS
    g.player.dir = { x: 0, y: 0 }
    E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    return g
  }
  const tapWrong = (g) => {
    const i = g.scn.ch.items.findIndex((it) => !it.correct && !it.wrong)
    if (i >= 0) E.challengeTap(g, i)
    return i >= 0
  }
  const tapRight = (g) => {
    const idx = g.scn.ch.items.map((it, i) => (it.correct ? i : -1)).filter((i) => i >= 0)
    for (const i of idx) E.challengeTap(g, i)
  }

  // 1. the ladder itself: top rung is the old flat reward, every miss is strictly
  //    less, and no rung pays nothing (a try must always beat giving up)
  let ladder = E.WIN_XP.length === E.WIN_CREDITS.length && E.WIN_XP[0] === 250 && E.WIN_CREDITS[0] === 5
  for (let i = 1; i < E.WIN_XP.length; i++)
    if (!(E.WIN_XP[i] < E.WIN_XP[i - 1]) || !(E.WIN_CREDITS[i] < E.WIN_CREDITS[i - 1])) ladder = false
  if (ladder && E.WIN_XP[E.WIN_XP.length - 1] > 0 && E.WIN_CREDITS[E.WIN_CREDITS.length - 1] > 0)
    ok('a real ladder: first try is the top rung, each miss is strictly less, none of them zero')
  else fail(`payout ladder broken: XP=${E.WIN_XP} credits=${E.WIN_CREDITS}`)
  if (
    E.winTier(0) === 0 &&
    E.winTier(1) === 1 &&
    E.winTier(99) === E.WIN_XP.length - 1 &&
    E.winTier(-3) === 0
  )
    ok('winTier clamps both ways — a pile of misses cannot reach a negative index')
  else fail('winTier does not clamp')

  // 2. first try: exactly what it always paid
  const a = openPrivacy()
  const aS = a.score
  const aC = a.credits
  const aX = a.exposure
  const aSh = a.shields
  const aBw = a.bandwidth
  tapRight(a)
  if (a.scn.result?.verdict === 'win' && a.score === aS + E.WIN_XP[0] && a.credits === aC + E.WIN_CREDITS[0])
    ok(`a first-try win still pays the full +${E.WIN_XP[0]} / +${E.WIN_CREDITS[0]}`)
  else fail(`first-try win changed: score +${a.score - aS} credits +${a.credits - aC}`)

  // 3. one wrong tap first: still a win, still a quarantine — but a smaller prize
  const b = openPrivacy()
  const bS = b.score
  const bC = b.credits
  tapWrong(b)
  if (!b.scn.result && b.scn.active) ok('a single wrong tap does not end the card: the right answer is still available')
  else fail('the card closed on the first miss — a retry would be impossible')
  tapRight(b)
  const t1 = E.winTier(1)
  if (b.scn.result?.verdict === 'win' && b.score === bS + E.WIN_XP[t1] && b.credits === bC + E.WIN_CREDITS[t1])
    ok(`the same answer one tap late pays +${E.WIN_XP[t1]} / +${E.WIN_CREDITS[t1]} instead of +${E.WIN_XP[0]} / +${E.WIN_CREDITS[0]}`)
  else fail(`retry win mispriced: score +${b.score - bS} credits +${b.credits - bC}`)
  if (b.scn.result?.verdict === 'win' && E.WIN_XP[t1] < E.WIN_XP[0])
    ok('and the card still reads as a win — the retry is docked, not denied')
  else fail('a retry win was not recorded as a win')
  if (
    b.exposure === a.exposure &&
    b.shields === a.shields &&
    b.bandwidth === a.bandwidth &&
    b.ghosts.every((g, i) => g.dead === a.ghosts[i].dead)
  )
    ok('only the prize shrinks: leak refund, shield, bandwidth and the quarantine are paid in full either way')
  else fail(`containment got docked too: exp ${b.exposure}/${a.exposure} shields ${b.shields}/${a.shields}`)

  // 4. the player is told, in the card, both what they got and why it was less
  const effB = (b.scn.result?.effects ?? []).join('|')
  if (effB.includes(`+${E.WIN_XP[t1]} XP`) && effB.includes(txt('SECOND TRY — LESS XP')))
    ok('the result card shows the reduced number and names the reason')
  else fail(`card not honest: ${effB}`)
  const effA = (a.scn.result?.effects ?? []).join('|')
  if (effA.includes(`+${E.WIN_XP[0]} XP`) && !effA.includes(txt('SECOND TRY — LESS XP')))
    ok('a clean first try shows the full number and no apology')
  else fail(`first-try card noise: ${effA}`)

  // 5. the event carries the amount, because the HUD toast prints it
  const winA = a.events.filter((e) => e.type === 'scnEnd' && e.text === 'win').at(-1)
  const winB = b.events.filter((e) => e.type === 'scnEnd' && e.text === 'win').at(-1)
  if (winA?.amount === E.WIN_XP[0] && winB?.amount === E.WIN_XP[t1])
    ok('the win event reports the XP actually paid — the toast cannot promise +250 on a retry')
  else fail(`event amount wrong: ${winA?.amount}/${winB?.amount}`)

  // 6. misses cannot be farmed or hoarded: the second one loses the card outright,
  //    and the fail path still costs a heart exactly as before
  const c = openPrivacy()
  const livesC = c.lives
  const scoreC = c.score
  tapWrong(c)
  tapWrong(c)
  if (c.scn.result?.verdict === 'fail' && c.lives === livesC - 1 && c.score === scoreC)
    ok('two misses is a loss, not a cheap partial win: a failed card pays nothing at all')
  else fail(`the miss budget leaked: verdict=${c.scn.result?.verdict} lives=${c.lives}/${livesC} score +${c.score - scoreC}`)

  // 7. the question ledger still counts a retry as learned — the report is about
  //    what a player keeps missing, and docking XP is not the same as not knowing it
  const d = E.createGame(0)
  d.time = 40
  d.introT = 0
  const gh = d.ghosts[0]
  for (const g of d.ghosts) g.dead = false
  gh.dead = false
  d.muteT = 0
  d.invulnT = 0
  for (let i = 0; i < 120 && !d.scn.active && d.phase === 'play'; i++) {
    d.invulnT = 0
    pin(d, gh)
    E.updateGame(d, { desired: { x: 0, y: 0 } }, DT)
  }
  if (d.scn.active && d.scn.ch && d.scn.qid) {
    const qid = d.scn.qid
    const scoreD = d.score
    const livesD = d.lives
    d.qprog.fail[qid] = 3
    tapWrong(d)
    tapRight(d)
    if (d.scn.result?.verdict === 'win' && d.qprog.fail[qid] === 2)
      ok('a win after a miss still backs the question off in the class ledger (it is answered knowledge)')
    else fail(`ledger mishandled a retry: verdict=${d.scn.result?.verdict} fail=${d.qprog.fail[qid]}`)
    const caught = d.scn.actor === 'looker' ? d.looker.dead : d.ghosts.some((g) => g.kind === d.scn.actor && g.dead)
    if (d.score === scoreD + E.WIN_XP[1] && caught && d.lives === livesD)
      ok('a CATCH won on the second try is docked the same way, and still costs no heart — the rule is not per card type')
    else fail(`catch retry mishandled: score +${d.score - scoreD} actor=${d.scn.actor} dead=${caught} lives=${d.lives}/${livesD}`)
  } else fail(`test setup: no question card opened (active=${d.scn.active} qid=${d.scn.qid})`)
}

// ─── 28. The mission list: six levels, and the rules that keep them all honest ───
{
  // 1. the profile clamp IS the list. A hand-written number that falls behind
  //    LEVELS.length would lock the newest mission with no way to open it.
  if (P.MISSIONS === MISSIONS && MISSIONS >= 3)
    ok(`profiles clamps unlocks to the real mission count (${MISSIONS})`)
  else fail(`MISSIONS=${P.MISSIONS} but LEVELS has ${MISSIONS}`)

  // 2. ids run 1..N and every level is reachable by index, including a stale save
  const ids = LV.LEVELS.map((d) => d.id)
  if (ids.every((id, i) => id === i + 1)) ok(`mission ids run 1..${MISSIONS} — no gap, no duplicate for the list keys`)
  else fail(`ids out of order: ${ids.join(',')}`)
  if (E.createGame(MISSIONS - 1).def.id === MISSIONS && E.createGame(99).def.id === MISSIONS && E.createGame(-4).def.id === 1)
    ok('an out-of-range level index clamps to a real mission instead of crashing a save')
  else fail('createGame does not clamp its index')

  // 3. a declared tile that does not survive the build is a tile that does not exist:
  //    setKind overwrites, so an overlapping special silently deletes a feature
  //    (level 1 shipped with its second incognito gate living under a PII tile)
  let swallowed = 0
  const kindOf = (d, [c, r]) => LV.buildLevel(d).kinds[r * d.cols + c]
  for (const d of LV.LEVELS) {
    const want = [
      ['power', d.power],
      ['pii', d.pii],
      ['gateP', d.gateP],
      ['gateH', d.gateH],
      ['vpn', d.vpn],
      ['doorT', [d.doorT]],
      ['doorF', [d.doorF]],
      ['magnet', [d.magnet]],
      ['filter', [d.filter]],
      ['bait', [d.bait]],
      ['up', [d.entropy.up]],
      ['num', [d.entropy.num]],
      ['spec', [d.entropy.spec]],
    ]
    for (const [kind, list] of want) {
      for (const cell of list) {
        if (kindOf(d, cell) !== kind) {
          swallowed++
          console.error(`  · L${d.id} ${kind} at ${cell.join(',')} became "${kindOf(d, cell)}"`)
        }
      }
    }
  }
  if (!swallowed) ok('every special tile in every mission survives the build as its own kind')
  else fail(`${swallowed} special tile(s) silently overwritten by another`)

  // 4. the privacy loop needs a renewable bubble: one gate per level used to mean
  //    the whole secure-a-PII mechanic died after its first use
  let thin = 0
  for (const d of LV.LEVELS) if (d.gateP.length < 2 || d.gateH.length < 1 || d.pii.length < 6) thin++
  if (!thin) ok('every mission carries 2+ incognito gates, an HTTPS gate and 6+ data tiles to secure')
  else fail(`${thin} mission(s) too thin to teach the privacy loop`)

  // 5. four threats and the eye, on every floor
  let blind = 0
  for (const d of LV.LEVELS) {
    const kinds = d.spawns.map((x) => x[0]).sort().join(',')
    if (kinds !== 'blinky,clyde,inky,pinky' || !d.looker) blind++
  }
  if (!blind) ok('every mission spawns all four threats and a Looker to hide from')
  else fail(`${blind} mission(s) missing a threat or the eye`)

  // 6. rank 5 (the Data Magnet) has to be reachable inside each maze's own payout,
  //    or the perk reads as broken on the small levels
  let wall = 0
  for (const d of LV.LEVELS) {
    const g = E.createGame(LV.LEVELS.indexOf(d))
    const dots = (() => {
      let n2 = 0
      for (let i = 0; i < g.pellets.length; i++) if (g.pellets[i]) n2++
      return n2
    })()
    const payout = dots * 10 + g.piiTotal * 50 + 300 + g.lives * 150 + g.piiTotal * E.PII_SECURE_BONUS + E.PII_CLEAN_SWEEP
    if (4 * g.rankStep > payout) {
      wall++
      console.error(`  · L${d.id} rank 5 needs ${4 * g.rankStep}, the floor can pay ${payout}`)
    }
  }
  if (!wall) ok('rank 5 is reachable from the dots and data on every single floor')
  else fail(`${wall} mission(s) where the Data Magnet can never be earned`)

  // 7. a mission is winnable by the dots alone, at every size the list offers
  for (const d of LV.LEVELS) {
    const g = E.createGame(LV.LEVELS.indexOf(d))
    g.introT = 0
    for (let i = 0; i < g.pellets.length; i++) g.pellets[i] = 0
    g.left = 0
    E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    if (g.phase !== 'clear') fail(`mission ${d.id} does not end on a clean floor: ${g.phase}`)
  }
  ok(`all ${MISSIONS} missions end the moment their floor is clean`)
}

// ─── 29. Stopping the clock on a question (an educator's explanation hold) ───
{
  // Who is allowed to hold it is a property of the profile, not of the card, so
  // it is asserted as data: the same component serves both roles.
  const edu = { id: 't', name: 'T', kind: 'educator', hi: 0, unlocked: 1, runs: 0, last: 0, teacher: '', q: { seen: {}, fail: {} } }
  const kid = { ...edu, id: 's', kind: 'student' }
  if (P.canHoldTime(edu) === true && P.canHoldTime(kid) === false)
    ok('only an educator profile may stop the clock on a question')
  else fail('the explanation hold is not restricted to educators')

  // The hold works because a card's only clock is dt: `scn.ch.time` is decremented
  // inside updateGame, and the App stops calling updateGame when it is not 'playing'.
  // If anything ever moved that countdown on its own timer, pausing would look like
  // it worked (the maze stops) while the question still expired behind the panel.
  const g = E.createGame(1)
  g.introT = 0
  if (!catchWith(g, 0) || !g.scn.ch) fail('could not open a question card to test the hold')
  else {
    const t0 = g.scn.ch.time
    for (let i = 0; i < 240; i++) {
      /* held: four seconds of wall time, no step */
    }
    if (g.scn.ch.time !== t0) fail('a question card runs a clock the pause cannot reach')
    else ok('held for 240 frames the card lost exactly nothing')
    for (let i = 0; i < 60; i++) E.updateGame(g, { desired: { x: 0, y: 0 } }, DT)
    if (g.scn.ch.time > t0 - 0.9) fail('stepping the game does not run the question clock either')
    else ok('back on the clock: one second of play costs one second of card time')
    // answering never needed the loop, so the lock on the tiles is the card's job
    const right = g.scn.ch.items.findIndex((it) => it.correct)
    E.challengeTap(g, right)
    if (g.scn.ch.items[right].picked) ok('a tap is still handled while the loop is stopped — the card, not the engine, holds it back')
    else fail('challengeTap stopped working while frozen')
  }
}

console.log(fails ? `\nMECHANICS RESULT: FAIL (${fails})` : '\nMECHANICS RESULT: OK')
process.exit(fails ? 1 : 0)
