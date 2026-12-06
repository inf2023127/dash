// Data-Dash game engine: pure state + update, no DOM.
// Active grid size (single active game at a time; set by createGame).
let GW = 19
let GH = 15

import { txt } from './i18n'
import {
  CS,
  LEVELS,
  GHOST_INFO,
  TAUNTS,
  BLINKY_LURES,
  PINKY_SPY,
  buildLevel,
  type LevelDef,
  type GhostKind,
  type CellKind,
  type BuiltLevel,
} from './levels'
import { pickScenario, type ScnCat } from './scenarios'
import {
  buildChallenge,
  buildQuestion,
  markQuestionAsked,
  markQuestionResult,
  newQuestionProgress,
  type Challenge,
  type QuestionProgress,
} from './challenges'
import { ITEMS, itemById, WEAPON_RANGE } from './items'
import { classroomPool } from './classroom'

const CAT_KEYS: ScnCat[] = ['phish', 'privacy', 'biometric', 'network', 'bully', 'auth']
const CAT_BY_KIND: Record<GhostKind, ScnCat> = {
  blinky: 'phish',
  pinky: 'privacy',
  inky: 'bully',
  clyde: 'biometric',
}

/** how far the Looker's beam reaches and how wide it opens — the renderer draws
 *  exactly this cone, so what a player sees is what protects (and costs) them. */
export const EYE_RANGE = 3.6 * CS
export const EYE_HALF = 0.7
/** what a fully swept red maze is worth on top of the base clear bonus: each
 *  secured tile pays a little, and a run that leaked nothing pays a little more.
 *  Both are rewards, never requirements — the dots alone end the mission. */
export const PII_SECURE_BONUS = 60
export const PII_CLEAN_SWEEP = 120
/** a beat to get clear when the beam lifts, so a ghost waiting in the light
 *  cannot take the moment the cover ends as a free catch */
export const EYE_GRACE = 0.35
/** the sweep crosses you in under a second, which would strobe the cover on and
 *  off; the light leaves this much afterimage so hiding in it is a real window */
export const EYE_LATCH = 0.8

export type ActorRef = 'blinky' | 'pinky' | 'inky' | 'clyde' | 'looker'

const ACTOR_NAME: Record<ActorRef, string> = {
  blinky: txt('BLINKY THE PHISH BOT'),
  pinky: txt('PINKY THE SNOOPER'),
  inky: txt('INKY THE TOXIC TROLL'),
  clyde: txt('CLYDE THE AD-TRACKER'),
  looker: txt('THE LOOKER'),
}
const SHOUTS: Record<ActorRef, string[]> = {
  blinky: [
    txt('TOLD YOU — MY LINK WAS THE REAL ONE!'),
    txt('PASSWORDS TASTE BETTER WHEN THEY ARE SHARED!'),
    txt('TOO SLOW! THE PHISH IS ALREADY IN!'),
    txt('CLICKY CLICKY — WHOOPS, YOU BITED!'),
  ],
  pinky: [
    txt('I KNEW WHERE YOU WOULD RUN!'),
    txt('SNOOPING IS MY DAY JOB!'),
    txt('YOUR FOOTPRINT? DELICIOUS!'),
    txt('I READ THAT FROM YOUR TAG, BY THE WAY!'),
  ],
  inky: [
    txt('THE CHAT REMEMBERS EVERYTHING!'),
    txt('YOU WILL NEVER WIN AGAIN!'),
    txt('BLOCK ME? TRY IT!'),
    txt('EVERYONE IN THE LOBBY SAWS THAT!'),
  ],
  clyde: [
    txt('MY COOKIES NEVER LIE!'),
    txt('THAT GIFT HAD A LITTLE EXTRA INSIDE!'),
    txt('YOU ARE FULLY MAPPED. LOLL!'),
    txt('CRUMB BY CRUMB, YOU ARE MINE!'),
  ],
  looker: [
    txt('I CAN READ YOUR SCREEN FROM HERE!'),
    txt('NO PRIVACY FILTER? NO PROBLEM!'),
    txt('YOUR LOCATION IS PINNED, BY THE WAY!'),
    txt('KEEP TYPING — I AM WATCHING!'),
  ],
}
const CAT_ACTOR: Record<ScnCat, ActorRef> = {
  phish: 'blinky',
  privacy: 'pinky',
  bully: 'inky',
  biometric: 'clyde',
  network: 'looker',
  auth: 'blinky',
}

export interface Vec {
  x: number
  y: number
}
export interface InputState {
  desired: Vec
}

export interface Actor {
  px: number
  py: number
  dir: Vec
  face: Vec
  desired: Vec
}

export interface Ghost extends Actor {
  kind: GhostKind
  home: { c: number; r: number }
  emergeT: number
  stunT: number
  blockedT: number
  cookieT: number
  tauntT: number
  bubT: number
  bubText: string
  bubTip: string
  sayT: number
  ti: number
  dead: boolean
}

export interface Looker extends Actor {
  emergeT: number
  ang: number
  angT: number
  retargetT: number
  targetC: number
  targetR: number
  copyT: number
  bubT: number
  bubText: string
  dead: boolean
}

export interface Merchant extends Actor {
  sayT: number
  bubT: number
  bubText: string
}

export interface Gift {
  x: number
  y: number
  attached: boolean
  source: GhostKind
}
export interface Cookie {
  x: number
  y: number
  t: number
}
export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  t: number
  max: number
  color: string
  size: number
}
export interface FloatText {
  x: number
  y: number
  text: string
  color: string
  t: number
}
export interface GameEvent {
  type: string
  text?: string
  /** the XP actually paid on a challenge win, so the toast never promises a
   *  flat +250 for an answer that landed on the second try */
  amount?: number
}

export interface GameState {
  lvlIdx: number
  def: LevelDef
  walls: Uint8Array
  gwalls: Uint8Array
  ghostBlock: Uint8Array
  baitBlock: Uint8Array
  kinds: CellKind[]
  pellets: Uint8Array
  wifi: Uint8Array
  report: Uint8Array
  pii: Uint8Array
  piiLabels: string[]
  gateCd: Float32Array
  /** cell the player stood on last frame, so step-on tiles fire on arrival only */
  nodeCell: number
  doorsUsed: { T: boolean; F: boolean }
  scn: {
    active: boolean
    cat: ScnCat
    context: 'icon' | 'catch' | 'duel'
    actor: ActorRef
    actorName: string
    shout: string
    ch: Challenge | null
    data: { risk: string; goal: string } | null
    result: { verdict: 'win' | 'fail'; effects: string[] } | null
    /** which awareness question this catch asked, so we can score it */
    qid: string | null
  }
  scnCooldown: Record<ScnCat, number>
  scnCount: number
  /** teaching memory: asked/failed counts per question, seeded from the save */
  qprog: QuestionProgress
  credits: number
  weapon: string | null
  gear: string | null
  merchant: Merchant
  shopOpen: boolean
  shopStock: string[]
  merchantNear: boolean
  /** a duel can be started this frame (weapon/gear in hand + threat in reach) */
  fightReady: boolean
  fightCd: number
  wifiWarned: boolean
  powerWarned: boolean
  left: number
  /** score needed per rank in this level (derived from the maze's payout) */
  rankStep: number
  score: number
  lives: number
  level: number
  shieldCharge: boolean
  lvlT: number
  exposure: number
  critical: boolean
  bandwidth: number
  shields: number
  ent: { up: boolean; num: boolean; spec: boolean }
  muteT: number
  bubbleT: number
  vpnT: number
  magnetT: number
  filterT: number
  slowT: number
  boostT: number
  invulnT: number
  reportCd: number
  blinkyBoostT: number
  powerDenyCd: number
  /** throttles the 'still recharging' nag on gates */
  gateDenyCd: number
  copyCd: number
  onCookie: boolean
  exposed: boolean
  inLight: boolean
  /** the eye's beam is on the cell — what it lights, it reads. `inLight` is the
   *  leak (a helmet hides your screen); this is the cover the beam gives, and the
   *  ghosts are blind inside it either way. */
  inCone: boolean
  /** the beam's afterimage: how long the cover holds after the light passes */
  eyeT: number
  introT: number
  time: number
  player: Actor & { chompT: number; bubT: number; bubText: string }
  ghosts: Ghost[]
  looker: Looker
  gift: Gift | null
  giftT: number
  giftT2: number
  bait: { active: boolean; t: number; used: boolean }
  inkyPatrolI: number
  inkyPatrolT: number
  cookies: Cookie[]
  parts: Particle[]
  texts: FloatText[]
  breach: string[]
  phase: 'play' | 'clear' | 'over'
  clearT: number
  overT: number
  overReason: 'lives' | 'critical' | ''
  clearBonus: number
  /** the red data sweep: how much of it the player secured, how much they leaked.
   *  Neither gates the mission end — dots do — but both are paid out at the end. */
  piiSecured: number
  piiLeaked: number
  piiTotal: number
  shake: number
  flash: number
  flashColor: 'red' | 'blue' | 'white'
  wakaFlip: boolean
  events: GameEvent[]
  mazeCanvas?: HTMLCanvasElement | null
}

const cellC = (px: number) => Math.floor(px / CS)
const cellR = (py: number) => Math.floor(py / CS)

function isOpen(block: Uint8Array, c: number, r: number) {
  return c >= 0 && c < GW && r >= 0 && r < GH && block[r * GW + c] === 0
}

const DIRS: Vec[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
]

// Classic tile-based mover: decisions happen exactly at cell centers.
// stopHere  -> the target is the CURRENT cell's center: the cell ahead (c+dx)
//              is the decision cell; if blocked we stop at this center.
// !stopHere -> we already passed the current center heading to the next one;
//              that cell was verified open when we passed, so we just travel
//              there (dynamic closure is a rare edge: we stop in place).
function stepActor(a: Actor, dist: number, block: Uint8Array, onCenter?: (c: number, r: number) => void) {
  let rem = dist
  let guard = 0
  while (rem > 1e-4 && guard++ < 14) {
    const dx = a.dir.x
    const dy = a.dir.y
    if (dx === 0 && dy === 0) {
      if (
        (a.desired.x !== 0 || a.desired.y !== 0) &&
        isOpen(block, cellC(a.px) + a.desired.x, cellR(a.py) + a.desired.y)
      ) {
        a.dir = { x: a.desired.x, y: a.desired.y }
        a.face = { x: a.desired.x, y: a.desired.y }
      } else {
        if (a.desired.x !== 0 || a.desired.y !== 0) a.face = { ...a.desired }
        return
      }
      continue
    }
    if (a.desired.x !== 0 || a.desired.y !== 0) a.face = { ...a.desired }
    const c = cellC(a.px)
    const r = cellR(a.py)
    const cx = (c + 0.5) * CS
    const cy = (r + 0.5) * CS
    let tx = cx
    let ty = cy
    let stopHere = false
    if (dx === 1) {
      if (a.px < cx - 1e-4) {
        stopHere = true
      } else {
        tx = cx + CS
      }
    } else if (dx === -1) {
      if (a.px > cx + 1e-4) {
        stopHere = true
      } else {
        tx = cx - CS
      }
    } else if (dy === 1) {
      if (a.py < cy - 1e-4) {
        stopHere = true
      } else {
        ty = cy + CS
      }
    } else {
      if (a.py > cy + 1e-4) {
        stopHere = true
      } else {
        ty = cy - CS
      }
    }
    const d = dx !== 0 ? Math.abs(tx - a.px) : Math.abs(ty - a.py)
    const tc = cellC(tx)
    const tr = cellR(ty)
    const des = a.desired
    const canTurn =
      (des.x !== 0 || des.y !== 0) &&
      (des.x !== dx || des.y !== dy) &&
      isOpen(block, tc + des.x, tr + des.y)
    const stopBlocked = stopHere ? !isOpen(block, c + dx, r + dy) : !isOpen(block, tc, tr)
    if (!canTurn && stopBlocked) {
      const m = stopHere ? Math.min(rem, d) : 0
      a.px += dx * m
      a.py += dy * m
      if (m >= d - 1e-4) {
        a.px = tx
        a.py = ty
        a.dir = { x: 0, y: 0 }
        if (onCenter) onCenter(tc, tr)
      }
      a.face = { x: dx, y: dy }
      return
    }
    const m = Math.min(rem, d)
    a.px += dx * m
    a.py += dy * m
    rem -= m
    if (m >= d - 1e-4) {
      a.px = tx
      a.py = ty
      if (canTurn) {
        a.dir = { x: des.x, y: des.y }
        a.face = { x: des.x, y: des.y }
      }
      if (onCenter) onCenter(tc, tr)
      if (d < 0.01) break
    }
  }
}

function ev(s: GameState, type: string, text?: string, amount?: number) {
  s.events.push({ type, text, amount })
}

function burst(s: GameState, x: number, y: number, color: string, n: number, speed = 120) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2
    const v = speed * (0.35 + Math.random() * 0.85)
    s.parts.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      t: 0.5 + Math.random() * 0.35,
      max: 0.85,
      color,
      size: 2 + Math.random() * 3,
    })
  }
  if (s.parts.length > 340) s.parts.splice(0, s.parts.length - 340)
}

function float(s: GameState, x: number, y: number, text: string, color: string) {
  s.texts.push({ x, y, text, color, t: 2.4 })
}

function say(target: { bubT: number; bubText: string }, text: string, t: number) {
  target.bubText = text
  target.bubT = t
}

export function createGame(lvlIdx: number): GameState {
  const def = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, lvlIdx))]
  GW = def.cols
  GH = def.rows
  const b: BuiltLevel = buildLevel(def)
  const n = GW * GH
  const pii = new Uint8Array(n)
  def.pii.forEach(([c, r]) => (pii[r * GW + c] = 1))
  // the mission ends when the FLOOR is clean: the dots. Red personal-data tiles
  // used to count towards it too, which meant you could only finish a level by
  // walking over every piece of private data in the maze — exactly what the
  // level's own instruction ("never run over the red private data") forbids, and
  // a leak was the price of touching one without a bubble. They are optional
  // cleanup now: secure them for score, credits and the clear bonus.
  let left = 0
  let piiTotal = 0
  for (let i = 0; i < n; i++) if (b.pellets[i]) left++
  for (let i = 0; i < n; i++) if (pii[i]) piiTotal++
  const payout = left + piiTotal
  // Ranks are paced off the score this maze can physically pay out, so rank 5 —
  // the permanent Data Magnet perk — is a reward for clearing a level well and
  // not a wall no level can reach (it used to be a flat 6000, i.e. unreachable
  // in the small mazes, which made the magnet look like a broken feature).
  const rankStep = Math.max(450, Math.round((payout * 10 + 1400) / 6 / 50) * 50)

  const s: GameState = {
    lvlIdx,
    def,
    walls: b.walls,
    gwalls: b.gwalls,
    ghostBlock: b.gwalls,
    baitBlock: new Uint8Array(n),
    kinds: b.kinds,
    pellets: b.pellets,
    wifi: b.wifi,
    report: b.report,
    pii,
    piiLabels: b.piiLabels,
    gateCd: new Float32Array(n),
    nodeCell: -1,
    doorsUsed: { T: false, F: false },
    scn: {
      active: false,
      cat: 'phish',
      context: 'icon',
      actor: 'blinky',
      actorName: '',
      shout: '',
      ch: null,
      data: null,
      result: null,
      qid: null,
    },
    qprog: newQuestionProgress(),
    scnCooldown: { phish: 0, privacy: 0, biometric: 0, network: 0, bully: 0, auth: 0 },
    scnCount: 0,
    credits: 10,
    weapon: null,
    gear: null,
    merchant: {
      px: (def.merchant[0] + 0.5) * CS,
      py: (def.merchant[1] + 0.5) * CS,
      dir: { x: 0, y: 0 },
      face: { x: 0, y: 0 },
      desired: { x: 1, y: 0 },
      sayT: 4,
      bubT: 0,
      bubText: '',
    },
    shopOpen: false,
    shopStock: [],
    merchantNear: false,
    fightReady: false,
    fightCd: 0,
    wifiWarned: false,
    powerWarned: false,
    left,
    rankStep,
    score: 0,
    lives: 3,
    level: 1,
    shieldCharge: false,
    lvlT: 0,
    exposure: 0,
    critical: false,
    bandwidth: 40,
    shields: 1,
    ent: { up: false, num: false, spec: false },
    muteT: 0,
    bubbleT: 0,
    vpnT: 0,
    magnetT: 0,
    filterT: 0,
    slowT: 0,
    boostT: 0,
    invulnT: 0,
    reportCd: 0,
    blinkyBoostT: 0,
    powerDenyCd: 0,
    gateDenyCd: 0,
    copyCd: 0,
    onCookie: false,
    exposed: false,
    inLight: false,
    inCone: false,
    eyeT: 0,
    introT: 5,
    time: 0,
    player: {
      px: (def.player[0] + 0.5) * CS,
      py: (def.player[1] + 0.5) * CS,
      dir: { x: 0, y: 0 },
      face: { x: 0, y: -1 },
      desired: { x: 0, y: 0 },
      chompT: 0,
      bubT: 6,
      bubText: txt('PROTECT THE RED DATA!'),
    },
    ghosts: def.spawns.map(([kind, c, r]) => ({
      kind,
      px: (c + 0.5) * CS,
      py: (r + 0.5) * CS,
      dir: { x: 0, y: 0 },
      face: { x: 0, y: 0 },
      desired: { x: 0, y: 0 },
      home: { c, r },
      emergeT: 3.2,
      stunT: 0,
      blockedT: 0,
      cookieT: 3,
      tauntT: 0,
      bubT: 0,
      bubText: '',
      bubTip: '',
      sayT: 2 + Math.random() * 3,
      ti: 0,
      dead: false,
    })),
    looker: {
      px: (def.looker[0] + 0.5) * CS,
      py: (def.looker[1] + 0.5) * CS,
      dir: { x: 0, y: 0 },
      face: { x: 0, y: 0 },
      desired: { x: 0, y: 0 },
      emergeT: 1.2,
      ang: Math.random() * Math.PI * 2,
      angT: Math.random() * 10,
      retargetT: 0,
      targetC: def.player[0],
      targetR: def.player[1],
      copyT: 0,
      bubT: 0,
      bubText: '',
      dead: false,
    },
    gift: null,
    giftT: 30,
    giftT2: 55,
    bait: { active: false, t: 0, used: false },
    inkyPatrolI: 0,
    inkyPatrolT: 0,
    cookies: [],
    parts: [],
    texts: [],
    breach: [],
    phase: 'play',
    clearT: 0,
    overT: 0,
    overReason: '',
    clearBonus: 0,
    piiSecured: 0,
    piiLeaked: 0,
    piiTotal,
    shake: 0,
    flash: 0,
    flashColor: 'white',
    wakaFlip: false,
    events: [],
    mazeCanvas: null,
  }
  return s
}

function ghostTarget(s: GameState, g: Ghost): { c: number; r: number } {
  const pc = cellC(s.player.px)
  const pr = cellR(s.player.py)
  if (g.kind === 'blinky') return { c: pc, r: pr }
  if (g.kind === 'pinky') {
    return { c: pc + s.player.face.x * 3, r: pr + s.player.face.y * 3 }
  }
  if (g.kind === 'inky') {
    const d = Math.hypot(g.px - s.player.px, g.py - s.player.py) / CS
    if (d <= 4) return { c: pc, r: pr }
    const p = s.def.patrol[s.inkyPatrolI % s.def.patrol.length]
    return { c: p[0], r: p[1] }
  }
  const d = Math.hypot(g.px - s.player.px, g.py - s.player.py) / CS
  return d > 6 ? { c: pc, r: pr } : { c: g.home.c, r: g.home.r }
}

function ghostDecide(s: GameState, g: Ghost) {
  const block = s.bait.active ? s.baitBlock : s.ghostBlock
  const c = cellC(g.px)
  const r = cellR(g.py)
  const opts: Vec[] = []
  for (const d of DIRS) {
    if (d.x === -g.dir.x && d.y === -g.dir.y && (g.dir.x !== 0 || g.dir.y !== 0)) continue
    if (isOpen(block, c + d.x, r + d.y)) opts.push(d)
  }
  if (opts.length === 0) {
    const back = { x: -g.dir.x, y: -g.dir.y }
    g.dir = back
    g.desired = { ...back }
    return
  }
  if (s.inCone) {
    // flooded by the beam: the trail is gone, so they drift with whatever they
    // were already doing instead of hunting — a window to move, not a pause
    const pick = opts[Math.floor(Math.random() * opts.length)]
    g.dir = pick
    g.desired = { ...pick }
    return
  }
  if (s.muteT > 0) {
    const pc = cellC(s.player.px)
    const pr = cellR(s.player.py)
    const d2 = (a: Vec) => {
      const dx = c + a.x - pc
      const dy = r + a.y - pr
      return dx * dx + dy * dy
    }
    opts.sort((a, b) => d2(b) - d2(a))
    g.dir = Math.random() < 0.3 ? opts[Math.floor(Math.random() * opts.length)] : opts[0]
  } else {
    const t = ghostTarget(s, g)
    const d2 = (a: Vec) => {
      const dx = c + a.x - t.c
      const dy = r + a.y - t.r
      return dx * dx + dy * dy
    }
    opts.sort((a, b) => d2(a) - d2(b))
    g.dir = opts[0]
  }
  g.desired = { ...g.dir }
  g.face = { ...g.dir }
}

function resetGhost(_s: GameState, g: Ghost, emerge: number) {
  g.px = (g.home.c + 0.5) * CS
  g.py = (g.home.r + 0.5) * CS
  g.dir = { x: 0, y: 0 }
  g.desired = { x: 0, y: 0 }
  g.emergeT = emerge
  g.stunT = 0
  g.blockedT = 0
}

function distCells(ax: number, ay: number, bx: number, by: number) {
  return Math.hypot(ax - bx, ay - by) / CS
}

function trySpawnGift(s: GameState, source: GhostKind): boolean {
  const vc = s.def.vault
  for (let tries = 0; tries < 60; tries++) {
    const c = 1 + Math.floor(Math.random() * (GW - 2))
    const r = 1 + Math.floor(Math.random() * (GH - 2))
    const i = r * GW + c
    if (s.walls[i] || s.kinds[i] || s.report[i]) continue
    if (c === vc[0] && r === vc[1]) continue
    if (c === cellC(s.player.px) && r === cellR(s.player.py)) continue
    const d = distCells((c + 0.5) * CS, (r + 0.5) * CS, s.player.px, s.player.py)
    if (d < 3 || d > 8) continue
    s.gift = { x: (c + 0.5) * CS, y: (r + 0.5) * CS, attached: false, source }
    return true
  }
  return false
}

/** how long the player gets to spot the tracker in the bait & switch puzzle.
 * The HUD toast quotes this number, so keep the copy in App.tsx in step. */
export const BAIT_SECONDS = 6

function triggerBait(s: GameState) {
  s.bait.active = true
  s.bait.t = BAIT_SECONDS
  s.player.dir = { x: 0, y: 0 }
  s.baitBlock.set(s.exposed && s.vpnT <= 0 ? s.walls : s.gwalls)
  const pc = cellC(s.player.px)
  const pr = cellR(s.player.py)
  for (const d of DIRS) s.baitBlock[(pr + d.y) * GW + (pc + d.x)] = 1
  say(s.player, txt('WHOOPS — DOOR SHUT!'), 4)
  ev(s, 'bait')
  s.shake = 6
  s.flash = 0.5
  s.flashColor = 'red'
}

/**
 * Open a challenge. Returns true only if one actually opened — callers whose
 * trigger MUST be answered (a ghost catch) use that to apply a fallback, so a
 * skipped challenge can never leave the player standing inside a ghost.
 *
 * A catch is the core teaching moment and a duel is something the player chose
 * (and paid a weapon for), so both ignore the per-category cooldown and the
 * per-level puzzle budget — those only ration the *optional* puzzles that idle
 * tiles hand out. Rationing duels made bought weapons look broken: the button
 * was alive but every fight silently refused. The world clock is frozen while a
 * challenge is open, so a late-level trigger cannot eat the remaining time.
 */
function triggerChallenge(s: GameState, cat: ScnCat, context: 'icon' | 'catch' | 'duel', actorOverride?: ActorRef): boolean {
  if (s.scn.active || s.phase !== 'play') return false
  if (context === 'icon' && (s.scnCount >= 4 || s.time < 12)) return false
  if (context === 'icon' && s.scnCooldown[cat] > 0) return false
  const actor = actorOverride ?? CAT_ACTOR[cat]
  const shouts = SHOUTS[actor]
  // CATCHES get an awareness QUESTION about THAT threat; other triggers get hands-on puzzles
  let ch: Challenge
  let data: { risk: string; goal: string }
  let qid: string | null = null
  if (context === 'catch') {
    // Classroom Mode: a teacher's pack replaces or joins the bank
    const q = buildQuestion(cat, s.qprog, classroomPool())
    ch = q.ch
    data = { risk: q.topic, goal: q.why }
    qid = q.id
    markQuestionAsked(s.qprog, q.id)
  } else {
    ch = buildChallenge(cat)
    const sc = pickScenario(cat)
    data = { risk: sc.risk, goal: sc.goal }
  }
  if (s.weapon === 'laser' || s.gear === 'helmet') {
    ch.time += 5
    ch.timeMax += 5
  }
  s.scn = {
    active: true,
    cat,
    context,
    actor,
    actorName: ACTOR_NAME[actor],
    shout: shouts[Math.floor(Math.random() * shouts.length)],
    ch,
    data,
    result: null,
    qid,
  }
  s.scnCooldown[cat] = 30
  // the budget only caps the *free* tile puzzles — a duel the player paid a
  // weapon for, or a lesson a catch demanded, must never consume the ration
  if (context === 'icon') s.scnCount++
  ev(s, 'scnStart', s.scn.data ? s.scn.data.risk : '')
  return true
}

/**
 * Landing a challenge answer always quarantines the threat, always refunds 10
 * exposure and always banks a shield — the safe action is paid for whoever does
 * it. What the lesson actually measures is whether the player KNEW it, so XP and
 * credits are paid off a tier: how many wrong taps they took on the way to the
 * right answer. A win after a miss can never look like a first-try win — but it
 * still pays something, because giving up is what we are trying to make less
 * tempting than trying again.
 */
export const WIN_XP = [250, 150, 60]
export const WIN_CREDITS = [5, 3, 1]
/** which tier a win lands in; clamped, so a pile of misses never goes negative */
export const winTier = (wrongCount: number) =>
  Math.max(0, Math.min(WIN_XP.length - 1, Math.floor(wrongCount) || 0))

function endChallenge(s: GameState, success: boolean) {
  const scn = s.scn
  const effects: string[] = []
  let winXp = 0
  // remember it: a miss brings this question back sooner, a hit backs it off
  if (scn.qid) markQuestionResult(s.qprog, scn.qid, success)
  if (success) {
    // correct answer: the malicious actor dies
    let killed = false
    if (scn.actor === 'looker') {
      if (!s.looker.dead) {
        s.looker.dead = true
        burst(s, s.looker.px, s.looker.py, '#5a6bd8', 26, 160)
        float(s, s.looker.px, s.looker.py - 14, txt('QUARANTINED!'), '#3dff8a')
        killed = true
      }
    } else {
      const g = s.ghosts.find((x) => x.kind === scn.actor)
      if (g && !g.dead) {
        g.dead = true
        burst(s, g.px, g.py, GHOST_INFO[scn.actor as GhostKind].color, 30, 180)
        burst(s, g.px, g.py, '#ffffff', 12, 120)
        float(s, g.px, g.py - 14, txt('QUARANTINED!'), '#3dff8a')
        killed = true
      }
    }
    // the tier is read at the moment of the win: misses after the last correct
    // tap cannot happen (the card closes), and every miss before it is counted
    const tier = winTier(scn.ch ? scn.ch.wrongCount : 0)
    const coin = WIN_CREDITS[tier]
    winXp = WIN_XP[tier]
    s.score += winXp
    s.credits += coin
    s.exposure = Math.max(0, s.exposure - 10)
    s.bandwidth = Math.min(100, s.bandwidth + 20)
    s.shields = Math.min(4, s.shields + 1)
    s.invulnT = Math.max(s.invulnT, 1.5)
    // labels are literal txt() calls, one per tier, so the i18n guard sees them
    effects.push(
      tier === 0 ? txt('+250 XP') : tier === 1 ? txt('+150 XP') : txt('+60 XP'),
      tier === 0 ? txt('+5 credits') : tier === 1 ? txt('+3 credits') : txt('+1 credit'),
      txt('Exposure -10'),
      txt('+1 shield stored')
    )
    if (tier > 0) effects.push(txt('SECOND TRY — LESS XP'))
    if (killed) effects.push(`${scn.actorName} quarantined!`)
  } else {
    // THE RULE OF THE RUN: three hearts, and every wrong answer takes one. No
    // purchase, shield or rank perk may veto that — what you own only decides
    // whether the DATA LEAK is contained on top of losing the heart.
    const leak = scn.context === 'duel' ? 10 : 20
    s.lives--
    effects.push(txt('Heart lost'))
    if (s.lives === 1) ev(s, 'lastHeart')
    const who = s.ghosts.find((x) => x.kind === scn.actor)
    if (s.gear === 'armor') {
      s.gear = null
      ev(s, 'armorBreak')
      effects.push(txt('Armor shattered — the leak was contained'))
    } else if (s.shields > 0) {
      s.shields--
      burst(s, s.player.px, s.player.py, '#35e0ff', 16, 130)
      ev(s, 'shieldBreak', scn.actorName)
      effects.push(txt('A stored shield contained the leak'))
    } else if (s.level >= 2 && s.shieldCharge) {
      s.shieldCharge = false
      burst(s, s.player.px, s.player.py, '#35e0ff', 22, 150)
      ev(s, 'dsShield', scn.actorName)
      effects.push(txt('DATA SHIELD contained the leak'))
    } else {
      s.exposure = Math.min(100, s.exposure + leak)
      effects.push(leak === 10 ? txt('Exposure +10') : txt('Exposure +20'))
    }
    if (s.lives <= 0 || s.exposure >= 100) {
      if (s.exposure >= 100) s.breach.push(txt('Critical breach: 100% exposure'))
      s.breach.push(`Challenge failed: ${scn.data ? scn.data.risk : ''}`)
      scn.result = { verdict: 'fail', effects }
      ev(s, 'scnEnd', 'fail')
      gameOver(s, s.exposure >= 100 ? 'critical' : 'lives')
      return
    }
    if (scn.context === 'catch') {
      // back to the safe cell for a breath, and the threats lose your trail
      const pl = s.player
      pl.px = (s.def.player[0] + 0.5) * CS
      pl.py = (s.def.player[1] + 0.5) * CS
      pl.dir = { x: 0, y: 0 }
      pl.face = { x: 0, y: -1 }
      s.invulnT = 2.5
      for (const g2 of s.ghosts) if (!g2.dead) resetGhost(s, g2, 1.6)
    } else if (scn.context === 'duel') {
      if (s.weapon !== 'spell') s.muteT = 0
      if (who && !who.dead) resetGhost(s, who, 2.5)
      effects.push(txt('Threat retreated'))
      if (s.weapon !== 'spell') effects.push(txt('2FA stance broken'))
    } else {
      s.slowT = 2.5
      effects.push(txt('Slowed down by the leak'))
    }
    s.flash = 0.8
    s.flashColor = 'red'
    s.shake = 6
    if (scn.context !== 'catch') s.breach.push(`Challenge failed: ${scn.data ? scn.data.risk : ''}`)
  }
  scn.result = { verdict: success ? 'win' : 'fail', effects }
  ev(s, 'scnEnd', success ? 'win' : 'fail', success ? winXp : undefined)
}

/**
 * The vacuum field: armed for 12s by the Sandbox Magnet tile, or permanent from
 * rank 5. Both must do the same two jobs — eat the dots around you and pull in a
 * suspicious gift box so you never have to touch it.
 */
export const magnetOn = (s: GameState): boolean => s.magnetT > 0 || s.level >= 5

/** reach of the equipped weapon in px, or 0 when the player cannot duel at all */
export const fightReach = (s: GameState): number =>
  s.weapon && WEAPON_RANGE[s.weapon] ? WEAPON_RANGE[s.weapon] : s.muteT > 0 ? 34 : 0

/** the nearest threat the player could actually start a duel with right now */
export function fightTarget(s: GameState): Ghost | null {
  const range = fightReach(s)
  if (!range) return null
  let best: Ghost | null = null
  let bd = range
  for (const g of s.ghosts) {
    if (g.dead || g.emergeT > 0 || g.stunT > 0 || g.blockedT > 0) continue
    const d = Math.hypot(g.px - s.player.px, g.py - s.player.py)
    if (d < bd) {
      bd = d
      best = g
    }
  }
  return best
}

/** can a swing land this instant? drives the FIGHT prompt in the HUD */
export const fightReady = (s: GameState): boolean =>
  s.phase === 'play' && !s.scn.active && !s.shopOpen && s.fightCd <= 0 && fightTarget(s) !== null

export function doFight(s: GameState) {
  if (s.phase !== 'play' || s.scn.active || s.shopOpen) return
  if (s.fightCd > 0) return
  if (!fightReach(s)) {
    ev(s, 'deny', txt('No weapon! Buy gear from the Merchant (B) or arm a 2FA checkpoint'))
    s.fightCd = 0.8
    return
  }
  const best = fightTarget(s)
  if (!best) {
    ev(s, 'deny', txt('No threat in range!'))
    s.fightCd = 0.8
    return
  }
  s.fightCd = 1
  const name = GHOST_INFO[best.kind].name
  if (!triggerChallenge(s, CAT_BY_KIND[best.kind], 'duel', best.kind)) {
    // the swing genuinely cannot land right now — say so instead of playing the
    // challenge sting for a duel that never opened
    s.fightCd = 0.5
    ev(s, 'deny', txt('No opening for a duel right now — strike again in a moment!'))
    return
  }
  ev(s, 'fight', name)
}

export function openShop(s: GameState) {
  if (s.phase !== 'play' || s.scn.active) return
  if (s.shopOpen) {
    s.shopOpen = false
    return
  }
  if (Math.hypot(s.merchant.px - s.player.px, s.merchant.py - s.player.py) > 72) {
    ev(s, 'deny', txt('Too far from the Merchant!'))
    return
  }
  s.shopOpen = true
  const ids = ITEMS.map((i) => i.id)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  s.shopStock = ids.slice(0, 3)
  ev(s, 'shopOpen')
}

export function closeShop(s: GameState) {
  s.shopOpen = false
}

export function buyItem(s: GameState, idx: number) {
  if (!s.shopOpen) return
  const id = s.shopStock[idx]
  const it = itemById(id)
  if (!it) return
  if (s.credits < it.price) {
    ev(s, 'deny', txt('Not enough credits! Earn them securing data and winning challenges'))
    return
  }
  if (s.weapon === it.id || s.gear === it.id) {
    // never eat credits for something already armed
    ev(s, 'deny', `${it.name} ${txt('is already equipped')}`)
    return
  }
  s.credits -= it.price
  if (it.slot === 'weapon') s.weapon = it.id
  else s.gear = it.id
  s.shopStock.splice(idx, 1)
  ev(s, 'buy', it.id)
}

export function challengeTap(s: GameState, idx: number) {
  const scn = s.scn
  if (!scn.active || !scn.ch || scn.result) return
  const it = scn.ch.items[idx]
  if (!it || it.picked || it.wrong) return
  if (it.correct) {
    it.picked = true
    scn.ch.pickedCount++
    ev(s, 'scnPick', 'good')
    if (scn.ch.pickedCount >= scn.ch.need) endChallenge(s, true)
  } else {
    it.wrong = true
    scn.ch.wrongCount++
    ev(s, 'scnPick', 'bad')
    if (scn.ch.wrongCount > scn.ch.maxWrong) endChallenge(s, false)
  }
}

export function dismissScenario(s: GameState) {
  if (!s.scn.active || !s.scn.result) return
  s.scn.active = false
  s.scn.ch = null
  s.scn.data = null
  s.scn.result = null
  s.scn.shout = ''
  s.scn.qid = null
}

export function resolveBait(s: GameState, success: boolean) {
  if (s.phase !== 'play' || !s.bait.active) return
  s.bait.active = false
  if (success) {
    s.score += 500
    s.credits += 5
    ev(s, 'baitWin')
    float(s, s.player.px, s.player.py - 14, txt('+500 TRACKER SPOTTED!'), '#3dff8a')
    burst(s, s.player.px, s.player.py, '#3dff8a', 22, 160)
    say(s.player, txt('SECURED! +500'), 4)
  } else {
    s.exposure = Math.min(100, s.exposure + 10)
    s.blinkyBoostT = 2.5
    s.breach.push(txt('Bait shortcut: hidden tracker slipped in (3s check failed)'))
    ev(s, 'baitFail')
    s.flash = 0.8
    s.flashColor = 'red'
    s.shake = 7
  }
}

function playerOnCenter(s: GameState, c: number, r: number) {
  const i = r * GW + c
  const k = s.kinds[i]
  const x = (c + 0.5) * CS
  const y = (r + 0.5) * CS
  if (k === 'gateP') {
    if (s.gateCd[i] <= 0) {
      s.gateCd[i] = 8
      s.bubbleT = 5
      ev(s, 'gate')
      burst(s, x, y, '#35e0ff', 14, 90)
    } else if (s.gateDenyCd <= 0) {
      // crossing a gate that is still refilling must say so, not look broken
      s.gateDenyCd = 1.8
      float(s, x, y - 10, `${txt('GATE RECHARGING')} ${Math.ceil(s.gateCd[i])}s`, '#8a93a6')
    }
  } else if (k === 'doorT') {
    if (!s.doorsUsed.T) {
      s.doorsUsed.T = true
      s.boostT = 3
      s.score += 100
      ev(s, 'doorT')
      float(s, x, y - 10, txt('+100 VERIFIED'), '#3dff8a')
    }
  } else if (k === 'doorF') {
    if (!s.doorsUsed.F) {
      s.doorsUsed.F = true
      s.slowT = 4
      s.blinkyBoostT = 2.5
      s.exposure = Math.min(100, s.exposure + 10)
      s.breach.push(`Clicked a fake link: ${s.def.fakeUrl}`)
      ev(s, 'doorF')
      s.flash = 0.7
      s.flashColor = 'red'
      s.shake = 6
      triggerChallenge(s, 'phish', 'icon')
    }
  } else if (k === 'up' || k === 'num' || k === 'spec') {
    if (s.inLight && s.filterT <= 0) {
      // shoulder-surfing: the Looker reads the credential
      if (s.copyCd <= 0) {
        s.copyCd = 2.5
        s.exposure = Math.min(100, s.exposure + 8)
        s.looker.copyT = 1.6
        say(s.looker, txt('SCREEN COPY!'), 4)
        s.breach.push(txt('Shoulder-surfed: a looker copied your key tile'))
        ev(s, 'copied')
        s.flash = 0.7
        s.flashColor = 'red'
        s.shake = 5
        say(s.player, txt('OUTSIDE THE LIGHT, PLEASE!'), 4.5)
      }
      return // tile is NOT collected
    }
    s.kinds[i] = ''
    const part = k
    s.ent[part] = true
    s.score += 100
    ev(s, 'ent', part)
    float(s, x, y - 10, part === 'up' ? txt('A +100') : part === 'num' ? '7 +100' : '# +100', '#ffd23f')
    const full = s.ent.up && s.ent.num && s.ent.spec
    if (full) {
      ev(s, 'keyFull')
      say(s.player, txt('MASTER KEY BUILT!'), 5)
      burst(s, x, y, '#3dff8a', 20, 140)
    }
  } else if (k === 'magnet') {
    s.kinds[i] = ''
    s.magnetT = 12
    s.score += 50
    // Gifts only dropped on a 30s+ timer, so most magnet pickups found an empty
    // board and did nothing visible. Arm a target on the spot when there is none.
    if (!s.gift) {
      if (trySpawnGift(s, 'clyde')) {
        s.giftT = 45
        ev(s, 'gift')
      } else s.giftT = Math.min(s.giftT, 4)
    }
    ev(s, 'magnet')
    float(s, x, y - 10, txt('MAGNET 12s'), '#ff8a3d')
    say(s.player, txt('DRAG THE GIFT TO THE VAULT!'), 4.5)
  } else if (k === 'filter') {
    s.kinds[i] = ''
    s.filterT = 10
    s.score += 50
    ev(s, 'filter')
    float(s, x, y - 10, txt('FILTER 10s'), '#35e0ff')
  } else if (k === 'vpn') {
    s.kinds[i] = ''
    s.vpnT = 10
    s.score += 50
    ev(s, 'vpn')
    float(s, x, y - 10, txt('VPN 10s'), '#3dff8a')
  } else if (k === 'bait') {
    if (!s.bait.used) {
      s.bait.used = true
      triggerBait(s)
    }
  }
}

/**
 * Emptying the floor IS the win, so it is settled in one place: whoever notices
 * first — the frame the last dot went, or a fatal lesson a second later while the
 * card is still up — lands the same clear, with the same payout.
 */
function clearLevel(s: GameState) {
  if (s.phase !== 'play') return
  s.phase = 'clear'
  s.clearT = 0
  // red data left on the floor is data someone else can read: securing it pays,
  // and so does finishing the sweep at all — but none of it is required to end
  s.clearBonus = 300 + s.lives * 150 + s.piiSecured * PII_SECURE_BONUS + (s.piiLeaked === 0 ? PII_CLEAN_SWEEP : 0)
  s.score += s.clearBonus
  ev(s, 'clear')
  for (let k = 0; k < 5; k++) {
    burst(
      s,
      40 + Math.random() * (GW * CS - 80),
      40 + Math.random() * (GH * CS - 80),
      ['#ffd23f', '#3dff8a', '#35e0ff', '#ff3fa4'][k % 4],
      14,
      160
    )
  }
}

function gameOver(s: GameState, reason: 'lives' | 'critical') {
  // the dots are gone, so the mission is over in the player's favour already: a
  // lesson lost a second later (the card is still on screen while the clear
  // animation waits) must not rewrite a finished mission into a breach
  if (s.left <= 0 || s.phase === 'clear') {
    clearLevel(s)
    return
  }
  s.phase = 'over'
  s.overT = 0
  s.overReason = reason
  ev(s, 'over')
}

function updateParts(s: GameState, dt: number) {
  for (let i = s.parts.length - 1; i >= 0; i--) {
    const p = s.parts[i]
    p.t -= dt
    if (p.t <= 0) {
      s.parts.splice(i, 1)
      continue
    }
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.vx *= 1 - 2.4 * dt
    p.vy *= 1 - 2.4 * dt
  }
  for (let i = s.texts.length - 1; i >= 0; i--) {
    const t = s.texts[i]
    t.t -= dt
    t.y -= 13 * dt
    if (t.t <= 0) s.texts.splice(i, 1)
  }
}

export function updateGame(s: GameState, input: InputState, dt: number) {
  if (s.scn.active) {
    // world frozen while the challenge runs; the clock still ticks down
    if (!s.scn.result && s.scn.ch) {
      s.scn.ch.time -= dt
      if (s.scn.ch.time <= 0) endChallenge(s, false)
    }
    return
  }
  if (s.shopOpen) return

  s.time += dt
  s.shake = Math.max(0, s.shake - dt * 26)
  s.flash = Math.max(0, s.flash - dt * 2.4)
  updateParts(s, dt)

  if (s.phase !== 'play') {
    if (s.phase === 'clear') s.clearT += dt
    else s.overT += dt
    return
  }

  s.introT = Math.max(0, s.introT - dt)
  s.muteT = Math.max(0, s.muteT - dt)
  s.bubbleT = Math.max(0, s.bubbleT - dt)
  s.vpnT = Math.max(0, s.vpnT - dt)
  s.magnetT = Math.max(0, s.magnetT - dt)
  s.filterT = Math.max(0, s.filterT - dt)
  s.slowT = Math.max(0, s.slowT - dt)
  s.boostT = Math.max(0, s.boostT - dt)
  s.invulnT = Math.max(0, s.invulnT - dt)
  s.reportCd = Math.max(0, s.reportCd - dt)
  s.fightCd = Math.max(0, s.fightCd - dt)
  s.blinkyBoostT = Math.max(0, s.blinkyBoostT - dt)
  s.powerDenyCd = Math.max(0, s.powerDenyCd - dt)
  s.gateDenyCd = Math.max(0, s.gateDenyCd - dt)
  // the ration on OPTIONAL tile-triggered puzzles expires per threat category (it
  // used to be set to 30 and never counted down, which silently killed later
  // challenges); ghost catches ignore it entirely
  for (const k of CAT_KEYS) s.scnCooldown[k] = Math.max(0, s.scnCooldown[k] - dt)
  // per-cell recharge timers for the incognito gates and the 2FA power nodes.
  // They used to be written (8s / 3s) and never counted down, so EVERY gate and
  // power node fired exactly once per level and then stayed dimmed forever —
  // which also made the red PII tiles un-secureable, since securing one needs a
  // privacy bubble and the gates were the only renewable source of those.
  for (let gi = 0; gi < s.gateCd.length; gi++) if (s.gateCd[gi] > 0) s.gateCd[gi] = Math.max(0, s.gateCd[gi] - dt)
  s.copyCd = Math.max(0, s.copyCd - dt)
  s.lvlT = Math.max(0, s.lvlT - dt)
  s.player.bubT = Math.max(0, s.player.bubT - dt)
  s.looker.bubT = Math.max(0, s.looker.bubT - dt)

  // bait puzzle countdown (player frozen)
  if (s.bait.active) {
    s.bait.t -= dt
    if (s.bait.t <= 0) resolveBait(s, false)
  }

  const pc0 = cellC(s.player.px)
  const pr0 = cellR(s.player.py)
  s.exposed = s.wifi[pr0 * GW + pc0] === 1
  if (s.exposed && s.vpnT <= 0 && !s.wifiWarned) {
    s.wifiWarned = true
    triggerChallenge(s, 'network', 'icon')
  }
  if (s.exposed && s.vpnT <= 0) s.exposure = Math.min(100, s.exposure + 2.2 * dt)
  s.exposure = Math.max(0, s.exposure - 1.1 * dt)
  s.ghostBlock = s.exposed && s.vpnT <= 0 ? s.walls : s.gwalls

  if (s.exposure >= 100 && !s.critical) {
    s.critical = true
    ev(s, 'critical')
    s.shake = 7
    s.flash = 0.8
    s.flashColor = 'red'
  } else if (s.exposure < 92 && s.critical) {
    s.critical = false
  }

  // ---- looker (shoulder-surfing cone) ----
  const L = s.looker
  if (!L.dead) {
    L.emergeT = Math.max(0, L.emergeT - dt)
    L.copyT = Math.max(0, L.copyT - dt)
  const p0 = s.player
  const dxL = p0.px - L.px
  const dyL = p0.py - L.py
  const dL = Math.hypot(dxL, dyL)
  L.angT += dt
  const baseAng = Math.atan2(dyL, dxL)
  L.ang = baseAng + Math.sin(L.angT * 0.85) * 1.7
  L.retargetT -= dt
  if (L.retargetT <= 0) {
    L.retargetT = 2.5
    L.targetC = Math.max(1, Math.min(GW - 2, cellC(p0.px) + Math.round((Math.random() - 0.5) * 4)))
    L.targetR = Math.max(1, Math.min(GH - 2, cellR(p0.py) + Math.round((Math.random() - 0.5) * 4)))
  }
  if (L.emergeT <= 0) {
    const lc = cellC(L.px)
    const lr = cellR(L.py)
    if (L.dir.x === 0 && L.dir.y === 0) {
      const opts = DIRS.filter((d) => isOpen(s.walls, lc + d.x, lr + d.y))
      if (opts.length) {
        opts.sort(
          (a, b) =>
            (lc + a.x - L.targetC) ** 2 + (lr + a.y - L.targetR) ** 2 -
            ((lc + b.x - L.targetC) ** 2 + (lr + b.y - L.targetR) ** 2)
        )
        L.dir = opts[0]
        L.desired = { ...opts[0] }
      }
    } else {
      L.desired = { ...L.dir }
    }
    stepActor(L, 48 * dt, s.walls, (c, r) => {
      if (c !== cellC(L.px) || r !== cellR(L.py)) return
      const lc2 = c
      const lr2 = r
      const opts = DIRS.filter((d) => isOpen(s.walls, lc2 + d.x, lr2 + d.y))
      if (opts.length) {
        opts.sort(
          (a, b) =>
            (lc2 + a.x - L.targetC) ** 2 + (lr2 + a.y - L.targetR) ** 2 -
            ((lc2 + b.x - L.targetC) ** 2 + (lr2 + b.y - L.targetR) ** 2)
        )
        L.desired = opts[0]
      }
    })
  }
    const angTo = Math.atan2(dyL, dxL)
    let diff = L.ang - angTo
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    const lit = L.emergeT <= 0 && dL < EYE_RANGE && Math.abs(diff) < EYE_HALF
    const was = s.inCone
    s.eyeT = lit ? EYE_LATCH : Math.max(0, s.eyeT - dt)
    s.inCone = lit || s.eyeT > 0
    if (s.inCone && !was) float(s, p0.px, p0.py - 14, txt('THE EYE IS ON YOU'), '#9bc6ff')
    if (!s.inCone && was) s.invulnT = Math.max(s.invulnT, EYE_GRACE)
    // reading the screen is only while the light is actually on you — the
    // afterimage hides you from the ghosts, it does not keep copying your key
    s.inLight = lit && s.gear !== 'helmet'
  } else {
    s.inLight = false
    s.inCone = false
    s.eyeT = 0
  }

  // ---- merchant (wandering vendor ghost) ----
  const M = s.merchant
  M.bubT = Math.max(0, M.bubT - dt)
  s.merchantNear = Math.hypot(M.px - s.player.px, M.py - s.player.py) < 56
  s.fightReady = fightReady(s)
  M.sayT -= dt
  if (M.sayT <= 0) {
    M.sayT = 9
    if (distCells(M.px, M.py, s.player.px, s.player.py) <= 6) {
      M.bubText = txt('NEED GEAR? PRESS B!')
      M.bubT = 5
    }
  }
  if (M.dir.x === 0 && M.dir.y === 0) {
    const mc = cellC(M.px)
    const mr = cellR(M.py)
    const opts = DIRS.filter((d) => isOpen(s.walls, mc + d.x, mr + d.y))
    if (opts.length) {
      M.dir = opts[Math.floor(Math.random() * opts.length)]
      M.desired = { ...M.dir }
    }
  } else {
    M.desired = { ...M.dir }
  }
  stepActor(M, 48 * dt, s.walls, (c, r) => {
    if (c !== cellC(M.px) || r !== cellR(M.py)) return
    const mc = c
    const mr = r
    if (Math.random() < 0.4) {
      const opts = DIRS.filter((d) => isOpen(s.walls, mc + d.x, mr + d.y))
      if (opts.length) M.desired = opts[Math.floor(Math.random() * opts.length)]
    }
  })

  // ---- player ----
  const p = s.player
  p.desired = s.bait.active ? { x: 0, y: 0 } : { ...input.desired }
  if (!s.bait.active) {
    let pv = 150
    if (s.slowT > 0) pv *= 0.55
    if (s.onCookie) pv *= 0.7
    if (s.boostT > 0) pv *= 1.3
    if (s.level >= 4) pv *= 1.12 // Speed Router
    stepActor(p, pv * dt, s.walls, (c, r) => playerOnCenter(s, c, r))
    p.chompT += dt * ((p.dir.x !== 0 || p.dir.y !== 0) ? 1 : 0.2)
  }

  // pickups at player cell (skipped while the bait door is shut)
  if (!s.bait.active) {
    const pc = cellC(p.px)
    const pr = cellR(p.py)
    const i = pr * GW + pc
    // arrival, not occupancy: a tile you park on must not keep paying out
    const arrived = s.nodeCell !== i
    s.nodeCell = i
    const px = (pc + 0.5) * CS
    const py = (pr + 0.5) * CS
    if (s.pellets[i]) {
      s.pellets[i] = 0
      s.left--
      s.score += 10
      s.bandwidth = Math.min(100, s.bandwidth + 4)
      s.wakaFlip = !s.wakaFlip
      ev(s, 'pellet')
      burst(s, px, py, '#ffd23f', 3, 60)
    }
    // Data Magnet: vacuum up pellets in the surrounding cells
    if (magnetOn(s)) {
      for (const [dxx, dyy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const vc = pc + dxx
        const vr = pr + dyy
        if (vc < 0 || vr < 0 || vc >= GW || vr >= GH) continue
        const vi = vr * GW + vc
        if (s.pellets[vi]) {
          s.pellets[vi] = 0
          s.left--
          s.score += 10
          s.bandwidth = Math.min(100, s.bandwidth + 4)
          s.wakaFlip = !s.wakaFlip
          ev(s, 'pellet')
          burst(s, (vc + 0.5) * CS, (vr + 0.5) * CS, '#ffd23f', 3, 60)
        }
      }
    }
    if (s.pii[i]) {
      s.pii[i] = 0
      const label = s.piiLabels[i]
      // no s.left-- here: stepping on private data is never progress towards
      // finishing the mission, whatever the tile pays or costs
      if (s.bubbleT > 0) {
        s.piiSecured++
        s.score += 50
        s.credits += 2
        ev(s, 'piiSecure', label)
        float(s, px, py - 10, txt('SECURED +50'), '#3dff8a')
        burst(s, px, py, '#3dff8a', 12, 100)
      } else {
        s.piiLeaked++
        s.exposure = Math.min(100, s.exposure + 25)
        s.breach.push(`Leaked personal data: ${label}`)
        ev(s, 'piiLeak', label)
        s.flash = 1
        s.flashColor = 'red'
        s.shake = 7
        burst(s, px, py, '#ff4d5e', 16, 140)
        triggerChallenge(s, 'privacy', 'icon')
      }
    }
    if (s.kinds[i] === 'power') {
      // a step-on tile, not a pedestal: it grants when you ARRIVE, and then needs
      // 3s to refill — so camping it can neither farm points nor pin the stance open
      const parts = (s.ent.up ? 1 : 0) + (s.ent.num ? 1 : 0) + (s.ent.spec ? 1 : 0)
      if (arrived) {
        if (s.gateCd[i] > 0) {
          if (s.powerDenyCd <= 0) {
            s.powerDenyCd = 2
            float(s, px, py - 10, `${txt('NODE RECHARGING')} ${Math.ceil(s.gateCd[i])}s`, '#8a93a6')
          }
        } else if (parts === 0) {
          if (s.powerDenyCd <= 0) {
            s.powerDenyCd = 2.4
            ev(s, 'deny', txt('Assemble the key: A + 7 + # tiles!'))
            say(s.player, txt('FIND THE 2FA KEY TILES!'), 4.5)
            burst(s, px, py, '#8a93a6', 6, 60)
          }
        } else {
          // the award is for raising a stance you did not already have
          const wasArmed = s.muteT > 0
          s.muteT = parts === 3 ? 14 : 7
          s.gateCd[i] = 3
          if (!wasArmed) s.score += 25
          ev(s, 'power', parts === 3 ? 'full' : 'weak')
          burst(s, px, py, parts === 3 ? '#3dff8a' : '#ffd23f', 18, 120)
          if (!s.powerWarned) {
            s.powerWarned = true
            triggerChallenge(s, 'auth', 'icon')
          }
        }
      }
    }
  }

  // inky proximity (toxic troll) — drain + rotating scripted taunts
  const inky = s.ghosts.find((g) => g.kind === 'inky' && !g.dead)
  if (inky && inky.blockedT <= 0 && inky.emergeT <= 0) {
    const dIn = distCells(inky.px, inky.py, p.px, p.py)
    if (dIn <= 3.5) {
      s.bandwidth = Math.max(0, s.bandwidth - 3 * dt)
      inky.tauntT = Math.max(inky.tauntT, dt + 0.4)
      inky.sayT -= dt
      if (inky.sayT <= 0) {
        inky.sayT = 6
        const ph = TAUNTS[inky.ti++ % TAUNTS.length]
        inky.bubText = ph.say
        inky.bubTip = ph.tip
        inky.bubT = 6.5
      }
    } else {
      inky.tauntT = Math.max(0, inky.tauntT - dt)
      inky.sayT = Math.max(inky.sayT, 0.5)
    }
  }

  // ghost chatter (intent telegraphing) — only shouted when VERY close to you
  for (const g of s.ghosts) {
    if (g.dead) continue
    g.bubT = Math.max(0, g.bubT - dt)
    if (g.emergeT > 0 || g.stunT > 0 || g.blockedT > 0) continue
    g.sayT -= dt
    if (g.sayT <= 0) {
      const close = distCells(g.px, g.py, p.px, p.py) <= 4.5
      if (g.kind === 'blinky') {
        g.sayT = 14
        if (close) {
          const ph = BLINKY_LURES[g.ti++ % BLINKY_LURES.length]
          g.bubText = ph.say
          g.bubTip = ph.tip
          g.bubT = 6
        }
      } else if (g.kind === 'pinky') {
        g.sayT = 20
        if (close) {
          const ph = PINKY_SPY[g.ti++ % PINKY_SPY.length]
          g.bubText = ph.say
          g.bubTip = ph.tip
          g.bubT = 6
        }
      } else if (g.kind === 'clyde') {
        g.sayT = 16
      }
    }
  }

  // cookies
  s.onCookie = false
  for (let i2 = s.cookies.length - 1; i2 >= 0; i2--) {
    const ck = s.cookies[i2]
    ck.t -= dt
    if (ck.t <= 0) {
      s.cookies.splice(i2, 1)
      continue
    }
    if (Math.hypot(ck.x - p.px, ck.y - p.py) < 15) {
      s.onCookie = true
      s.exposure = Math.min(100, s.exposure + 1.3 * dt)
      if (Math.random() < dt * 6) burst(s, ck.x, ck.y, '#c98f4e', 1, 40)
    }
  }

  // ---- gift box (quarantine vault mechanic) ----
  if (s.gift) {
    const g = s.gift
    if (g.attached) {
      const fx = p.face.x !== 0 || p.face.y !== 0 ? p.face.x : 0
      const fy = p.face.x !== 0 || p.face.y !== 0 ? p.face.y : 0
      const tx = p.px - fx * 22
      const ty = p.py - fy * 22
      const k = Math.min(1, 12 * dt)
      g.x += (tx - g.x) * k
      g.y += (ty - g.y) * k
      const vc = s.def.vault
      if (cellC(p.px) === vc[0] && cellR(p.py) === vc[1]) {
        s.score += 150
        s.exposure = Math.max(0, s.exposure - 5)
        s.gift = null
        s.giftT = 25
        ev(s, 'quarantine')
        say(s.player, txt('QUARANTINED! +150'), 4)
        burst(s, (vc[0] + 0.5) * CS, (vc[1] + 0.5) * CS, '#35e0ff', 24, 150)
        s.shake = 4
      }
    } else {
      let d = Math.hypot(g.x - p.px, g.y - p.py)
      if (magnetOn(s) && d < 2.6 * CS) {
        // visible vacuum: the box slides into the field rather than teleporting
        const k = Math.min(1, 6.5 * dt)
        g.x += (p.px - g.x) * k
        g.y += (p.py - g.y) * k
        d = Math.hypot(g.x - p.px, g.y - p.py)
      }
      if (magnetOn(s) && d < 22) {
        g.attached = true
        ev(s, 'magnetGrab')
        say(s.player, txt('DRAG IT TO THE VAULT!'), 4.5)
        burst(s, g.x, g.y, '#ff8a3d', 12, 100)
      } else if (d < 15 && !s.bait.active) {
        s.gift = null
        s.giftT = 30
        s.exposure = Math.min(100, s.exposure + 15)
        s.slowT = 2
        s.blinkyBoostT = 2
        s.breach.push(txt('Opened an unverified gift ("free skin") — malware ran'))
        ev(s, 'malware')
        s.flash = 1
        s.flashColor = 'red'
        s.shake = 8
        burst(s, g.x, g.y, '#b06bff', 20, 150)
        triggerChallenge(s, 'phish', 'icon')
      }
    }
  } else if (s.time > 8) {
    const clydeAlive = !s.ghosts.find((g2) => g2.kind === 'clyde')?.dead
    const pinkyAlive = !s.ghosts.find((g2) => g2.kind === 'pinky')?.dead
    if (clydeAlive) {
      s.giftT -= dt
      if (s.giftT <= 0) {
        if (trySpawnGift(s, 'clyde')) {
          s.giftT = 45
          const clyde = s.ghosts.find((g2) => g2.kind === 'clyde')
          if (clyde && distCells(clyde.px, clyde.py, s.player.px, s.player.py) <= 4.5) {
            clyde.bubText = txt('FREE SKIN!')
            clyde.bubTip = txt('Unverified downloads hide malware — grab the Sandbox Magnet')
            clyde.bubT = 6
          }
          ev(s, 'gift')
        }
      }
    }
    if (pinkyAlive) {
      s.giftT2 -= dt
      if (s.giftT2 <= 0) {
        if (trySpawnGift(s, 'pinky')) s.giftT2 = 65
        s.giftT2 = Math.max(s.giftT2, 65)
      }
    }
  }

  // ---- ghosts ----
  s.inkyPatrolT += dt
  if (s.inkyPatrolT > 2.6) {
    s.inkyPatrolT = 0
    s.inkyPatrolI = (s.inkyPatrolI + 1) % s.def.patrol.length
  }

  const gblock = s.bait.active ? s.baitBlock : s.ghostBlock
  for (const g of s.ghosts) {
    if (g.dead) continue
    const wasBlocked = g.blockedT > 0
    g.emergeT = Math.max(0, g.emergeT - dt)
    g.stunT = Math.max(0, g.stunT - dt)
    g.blockedT = Math.max(0, g.blockedT - dt)
    if (g.kind === 'clyde') g.cookieT -= dt

    if (g.emergeT <= 0.0001 && g.emergeT + dt > 0.0001 && g.dir.x === 0 && g.dir.y === 0) {
      ghostDecide(s, g)
    }
    if (wasBlocked && g.blockedT <= 0 && g.dir.x === 0 && g.dir.y === 0) {
      ghostDecide(s, g)
    }
    if (g.emergeT > 0 || g.stunT > 0 || g.blockedT > 0) continue

    let v = s.def.ghostSpeed
    v *= 1 + (s.exposure / 100) * 0.4
    if (s.level >= 3) v *= 0.88 // Focus Mode: they cannot hear you
    if (s.exposed && s.vpnT <= 0) v *= 1.25
    if (s.muteT > 0) v *= 0.5
    if (g.kind === 'blinky' && s.blinkyBoostT > 0) v *= 1.3
    if (g.kind === 'inky' && distCells(g.px, g.py, p.px, p.py) <= 4) v *= 1.1

    stepActor(g, v * dt, gblock, (c, r) => {
      if (c === cellC(g.px) && r === cellR(g.py)) ghostDecide(s, g)
    })

    if (g.kind === 'clyde' && g.cookieT <= 0) {
      g.cookieT = 3.6
      if (s.cookies.length < 14) s.cookies.push({ x: g.px, y: g.py, t: 9 })
    }
  }

  // ---- collisions: EVERY touch is a challenge, never an instant outcome ----
  for (const g of s.ghosts) {
    if (g.dead) continue
    if (g.emergeT > 0 || g.stunT > 0 || g.blockedT > 0) continue
    // in the eye's light you are not worth catching: no duel, no question, no heart
    if (s.inCone) continue
    if (Math.hypot(g.px - p.px, g.py - p.py) < 15) {
      const name = GHOST_INFO[g.kind].name
      if (s.invulnT > 0) continue
      // A 2FA stance turns the hit into a duel; otherwise the ghost demands a
      // question. Owning armour, stored shields or the rank-2 data shield never
      // skips the lesson — those decide the PRICE of losing it (see endChallenge),
      // which is what made bought gear look dead: the win reward of +1 shield used
      // to swallow every catch before the challenge (and the armour) was reached.
      if (s.muteT > 0) {
        ev(s, 'fight', name)
        if (!triggerChallenge(s, CAT_BY_KIND[g.kind], 'duel', g.kind)) s.invulnT = Math.max(s.invulnT, 1.2)
        return
      }
      {
        // plain catch: one fair shot at a question — never a silent no-op
        s.breach.push(`Caught by ${name}`)
        ev(s, 'caught', name)
        s.flash = 0.9
        s.flashColor = 'red'
        s.shake = 8
        if (!triggerChallenge(s, CAT_BY_KIND[g.kind], 'catch', g.kind)) {
          // no question could open (e.g. another one is already up): pay for the
          // slip and back off, otherwise this collision re-fires every frame
          s.exposure = Math.min(100, s.exposure + 10)
          s.invulnT = 2.5
          resetGhost(s, g, 2)
          if (s.exposure >= 100) gameOver(s, 'critical')
        }
        return
      }
    }
  }

  // ---- rank up ----
  // a single frame can earn more than one rank (the level-clear bonus lands at
  // once), so climb as far as the score entitles the player instead of one step
  while (s.level < 5 && s.score >= s.rankStep * s.level) {
    s.level++
    if (s.level === 2) s.shieldCharge = true
    s.lvlT = 3.2
    ev(s, 'levelup', String(s.level))
    s.shake = 5
    burst(s, p.px, p.py, '#ffd23f', 26, 170)
    burst(s, p.px, p.py, '#35e0ff', 14, 130)
  }

  // ---- level clear ----
  if (s.left <= 0) clearLevel(s)
}

export function doPrivacyShield(s: GameState) {
  if (s.phase !== 'play') return
  if (s.bait.active) {
    ev(s, 'deny', txt('The door is shut — finish the check first!'))
    return
  }
  if (s.bubbleT > 0) {
    ev(s, 'deny', txt('Privacy shield already active'))
    return
  }
  if (s.bandwidth < 15) {
    ev(s, 'deny', txt('Not enough bandwidth! Eat safe dots'))
    return
  }
  s.bandwidth -= 15
  s.bubbleT = 5
  ev(s, 'shieldOn')
  burst(s, s.player.px, s.player.py, '#35e0ff', 14, 100)
}

export function doReportBlock(s: GameState) {
  if (s.phase !== 'play') return
  if (s.bait.active) {
    ev(s, 'deny', txt('The door is shut — finish the check first!'))
    return
  }
  if (s.reportCd > 0) {
    ev(s, 'deny', txt('Report & Block is on cooldown'))
    return
  }
  const inky = s.ghosts.find((g) => g.kind === 'inky')
  if (!inky || inky.dead) {
    ev(s, 'deny', txt('The troll is already quarantined'))
    return
  }
  if (inky.emergeT > 0 || inky.blockedT > 0) {
    ev(s, 'deny', txt('The troll is out of reach'))
    return
  }
  if (distCells(inky.px, inky.py, s.player.px, s.player.py) > 6.5) {
    ev(s, 'deny', txt('Troll too far — get closer first'))
    return
  }
  const [zx1, zy1] = s.def.reportZone
  inky.px = (zx1 + 0.8) * CS
  inky.py = (zy1 + 0.8) * CS
  inky.dir = { x: 0, y: 0 }
  inky.blockedT = 8
  s.reportCd = 12
  s.exposure = Math.max(0, s.exposure - 10)
  s.score += 75
  ev(s, 'report')
  s.shake = 5
  burst(s, inky.px, inky.py, '#35e0ff', 20, 130)
  float(s, inky.px, inky.py - 16, txt('BLOCKED!'), '#ff4d5e')
  say(inky, txt('BANNED?!'), 5)
}
