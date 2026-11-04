// ─────────────────────────────────────────────────────────────────────────────
// CLASSROOM MODE — a teacher writes their own awareness questions, and the game
// asks THOSE when a threat catches a player.
//
// One module owns the whole feature so the editor UI, the engine and a shared
// class-pack file can never disagree about what a question is:
//   • draftErrors() / normalizeDraft() decide what counts as a usable question
//   • loadClassroom() / saveClassroom() own storage (localStorage in the browser,
//     a process-local copy in headless runs and tests — nothing here touches DOM)
//   • classroomPool() is what the engine calls when it has to pick a question
//   • exportPack() / importPack() move a pack between devices as JSON
//
// No player-facing copy lives in this file: validators return CODES and the UI
// translates them, so `node scripts/i18n.mjs` stays the single source of strings.
// ─────────────────────────────────────────────────────────────────────────────
import type { ScnQuestion } from './challenges'
import { QUESTIONS } from './challenges'
import type { ScnCat } from './scenarios'

/** every id this module mints starts with this, so the game can tell a class
 *  question from a built-in one (and say so on the answer card) */
export const CID_PREFIX = 'cq-'
export const isClassQuestion = (id: string | null | undefined): boolean => !!id && id.startsWith(CID_PREFIX)

export type ClassMode = 'blend' | 'only'

export interface CustomQuestion {
  id: string
  q: string
  topic: string
  cats: ScnCat[]
  options: string[]
  correct: number
  why: string
}

export interface Classroom {
  mode: ClassMode
  questions: CustomQuestion[]
}

/** what the editor holds while a question is being written or repaired */
export interface Draft {
  id: string
  q: string
  topic: string
  cats: ScnCat[]
  options: string[]
  correct: number
  why: string
}

export type DraftError =
  | 'Q_SHORT'
  | 'Q_LONG'
  | 'OPT_COUNT'
  | 'OPT_EMPTY'
  | 'OPT_DUP'
  | 'CORRECT_RANGE'
  | 'CAT_NONE'
  | 'TOPIC_SHORT'
  | 'WHY_SHORT'
  | 'DUPLICATE'
  | 'LIMIT'

export const ALL_CATS: ScnCat[] = ['phish', 'privacy', 'bully', 'biometric', 'network', 'auth']
export const MIN_OPTIONS = 3
export const MAX_OPTIONS = 4
export const MAX_QUESTIONS = 60
export const LIMITS = { q: 260, topic: 48, why: 260, option: 90 }

export const emptyClassroom = (): Classroom => ({ mode: 'blend', questions: [] })

/** collapse whitespace, drop control characters, cap the length — a pack typed
 *  on a school keyboard must never smuggle a newline or a 4 kB blob into the HUD */
const squeeze = (v: unknown, max: number): string =>
  String(typeof v === 'string' ? v : '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)

const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export const emptyDraft = (): Draft => ({
  id: '',
  q: '',
  topic: '',
  cats: ['privacy'],
  options: ['', '', ''],
  correct: 0,
  why: '',
})

export const draftOf = (q: CustomQuestion): Draft => ({
  id: q.id,
  q: q.q,
  topic: q.topic,
  cats: [...q.cats],
  options: [...q.options],
  correct: q.correct,
  why: q.why,
})

/**
 * Everything that makes a question *usable in a maze*: it has to be readable in
 * the half-second a scared kid has while a ghost looms, it needs one unambiguous
 * right answer, an explanation worth reading afterwards, and at least one threat
 * that should ask it. Errors are codes, in the order a teacher can fix them.
 */
export function draftErrors(d: Draft, all: CustomQuestion[]): DraftError[] {
  const out: DraftError[] = []
  const q = squeeze(d.q, LIMITS.q + 10)
  const isNew = !d.id || !all.some((x) => x.id === d.id)
  if (q.length < 12) out.push('Q_SHORT')
  if (q.length > LIMITS.q) out.push('Q_LONG')
  const opts = d.options.slice(0, MAX_OPTIONS).map((o) => squeeze(o, LIMITS.option))
  const filled = opts.filter((o) => o.length > 0)
  if (filled.length < MIN_OPTIONS) out.push('OPT_COUNT')
  if (opts.some((o, i) => !o && i < MIN_OPTIONS)) out.push('OPT_EMPTY')
  for (let i = 0; i < filled.length; i++)
    for (let j = i + 1; j < filled.length; j++) if (sameText(filled[i], filled[j])) out.push('OPT_DUP')
  if (!Number.isInteger(d.correct) || d.correct < 0 || d.correct >= filled.length) out.push('CORRECT_RANGE')
  if (!d.cats.length || !d.cats.every((c) => ALL_CATS.includes(c))) out.push('CAT_NONE')
  if (squeeze(d.topic, LIMITS.topic).length < 2) out.push('TOPIC_SHORT')
  if (squeeze(d.why, LIMITS.why).length < 8) out.push('WHY_SHORT')
  if (isNew && q.length >= 12 && all.some((x) => sameText(x.q, q))) out.push('DUPLICATE')
  if (isNew && all.length >= MAX_QUESTIONS) out.push('LIMIT')
  return [...new Set(out)]
}

const newId = () => {
  const h = holder()
  return `${CID_PREFIX}${Date.now().toString(36)}${(h.seq++).toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`
}

/** trusted shape → stored shape */
export function normalizeDraft(d: Draft): CustomQuestion {
  const options = d.options.slice(0, MAX_OPTIONS).map((o) => squeeze(o, LIMITS.option))
  while (options.length < MIN_OPTIONS) options.push('')
  const cats = ALL_CATS.filter((c) => d.cats.includes(c))
  return {
    id: d.id || newId(),
    q: squeeze(d.q, LIMITS.q),
    topic: squeeze(d.topic, LIMITS.topic) || 'Class',
    cats: cats.length ? cats : ['privacy'],
    options: options.filter((o) => o.length > 0),
    correct: Math.max(0, Math.min(options.length - 1, d.correct | 0)),
    why: squeeze(d.why, LIMITS.why),
  }
}

/** anything loaded from storage or a pack file goes through here, so a
 *  hand-edited localStorage value can never crash a running game */
function sanitizeQuestion(v: unknown): CustomQuestion | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const options = Array.isArray(o.options) ? (o.options as unknown[]).map((s) => squeeze(s, LIMITS.option)) : []
  const q = squeeze(o.q, LIMITS.q)
  const correct = typeof o.correct === 'number' ? Math.trunc(o.correct) : -1
  const cats = (Array.isArray(o.cats) ? (o.cats as unknown[]) : []).filter((c): c is ScnCat =>
    typeof c === 'string' && (ALL_CATS as string[]).includes(c)
  )
  if (q.length < 12) return null
  if (options.length < MIN_OPTIONS || options.some((s) => !s)) return null
  if (correct < 0 || correct >= options.length) return null
  const why = squeeze(o.why, LIMITS.why)
  if (why.length < 8) return null
  const id = typeof o.id === 'string' && o.id.startsWith(CID_PREFIX) && o.id.length <= 40 ? o.id : newId()
  return {
    id,
    q,
    topic: squeeze(o.topic, LIMITS.topic) || 'Class',
    cats: cats.length ? [...new Set(cats)] : ['privacy'],
    options: options.slice(0, MAX_OPTIONS),
    correct,
    why,
  }
}

// ---- storage ---------------------------------------------------------------

/**
 * Packs are stored per owner: `datadash-classroom:<profileId>`. The bare
 * `datadash-classroom` key is kept as the *shared* slot, which is what a device
 * without profiles (and the pre-profile build) uses, so no pack is ever lost by
 * this change. `setPackScope()` says whose pack this session plays with, and the
 * engine reads exactly that — a class is asked its own teacher's questions.
 */
const BASE_KEY = 'datadash-classroom'
/** the ambient scope lives on the holder, so a second copy of this module in a
 *  different bundle can never disagree about whose pack is being played */
const scopeOf = (): string => holder().scope || ''
export const packKey = (which: string = scopeOf()): string => (which ? `${BASE_KEY}:${which}` : BASE_KEY)
export const packScope = (): string => scopeOf()

const hasStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null
  } catch {
    return false
  }
}
/**
 * The packs live on `globalThis`, not in module scope. Two copies of this module
 * can exist in one runtime (a bundler inlining it twice, a dev HMR reload, the
 * esbuild harness that builds engine/classroom/challenges as separate bundles)
 * and a teacher's screen writing to one while the engine reads the other would
 * mean their questions silently never get asked. One shared slot makes that
 * impossible — and it doubles as the headless fallback when localStorage is
 * missing (scripts, tests, private-mode browsers).
 */
interface Holder {
  slots: Record<string, Classroom>
  cache: Record<string, Classroom>
  seq: number
  /** whose pack this session plays with — shared for the same reason as the packs */
  scope: string
}
const SLOT = '__datadashClassroom__'
const holder = (): Holder => {
  const g = globalThis as unknown as Record<string, Holder | undefined>
  if (!g[SLOT]) g[SLOT] = { slots: {}, cache: {}, seq: 0, scope: '' }
  return g[SLOT]
}

const readRaw = (which: string): string | null => {
  if (!hasStorage()) return null
  try {
    return localStorage.getItem(packKey(which))
  } catch {
    return null
  }
}
const writeRaw = (which: string, v: string): boolean => {
  if (!hasStorage()) return false
  try {
    localStorage.setItem(packKey(which), v)
    return true
  } catch {
    /* full or blocked storage: the in-memory pack still works this session */
    return false
  }
}

function parsePack(raw: string): Classroom {
  try {
    const p = JSON.parse(raw) as { mode?: unknown; questions?: unknown }
    const list = Array.isArray(p.questions) ? p.questions : []
    const questions: CustomQuestion[] = []
    const seenIds = new Set<string>()
    for (const v of list) {
      const q = sanitizeQuestion(v)
      if (!q) continue
      if (seenIds.has(q.id)) q.id = newId()
      seenIds.add(q.id)
      questions.push(q)
      if (questions.length >= MAX_QUESTIONS) break
    }
    return { mode: p.mode === 'only' ? 'only' : 'blend', questions }
  } catch {
    return emptyClassroom()
  }
}

export function loadClassroom(which: string = scopeOf()): Classroom {
  const h = holder()
  const cached = h.cache[which]
  if (cached) return cached
  const raw = readRaw(which)
  const state = raw ? parsePack(raw) : h.slots[which] ?? emptyClassroom()
  h.slots[which] = state
  h.cache[which] = state
  return state
}

/** the cache exists so the engine's hot path never touches storage; dropping it
 *  is exactly what a page reload does — tests use it to prove the round trip */
export function reloadClassroom(): void {
  holder().cache = {}
}

/** switch the session to another owner's pack (called when the profile changes) */
export function setPackScope(next: string): Classroom {
  const h = holder()
  h.scope = String(next || '')
  delete h.cache[h.scope]
  return loadClassroom()
}

export function saveClassroom(next: Classroom, which: string = scopeOf()): Classroom {
  const questions = next.questions
    .map(sanitizeQuestion)
    .filter((q): q is CustomQuestion => q !== null)
    .slice(0, MAX_QUESTIONS)
  const state: Classroom = { mode: next.mode === 'only' ? 'only' : 'blend', questions }
  const h = holder()
  h.slots[which] = state
  h.cache[which] = state
  writeRaw(which, JSON.stringify(state))
  return state
}

/**
 * One-time upgrade for a device that had a shared pack before profiles existed:
 * hand it to its first educator so the class keeps being asked the questions it
 * was already being asked. Never overwrites a pack that already has its own.
 */
export function adoptSharedPack(into: string): boolean {
  if (!into || readRaw(into)) return false
  const shared = readRaw('')
  if (!shared) return false
  const state = parsePack(shared)
  if (!state.questions.length) return false
  const h = holder()
  h.slots[into] = state
  h.cache[into] = state
  return writeRaw(into, JSON.stringify(state))
}

export const setMode = (mode: ClassMode, which: string = scopeOf()): Classroom => saveClassroom({ ...loadClassroom(which), mode }, which)

/** add or repair-by-text; returns the new state plus the errors that stopped it */
export function upsertDraft(draft: Draft, which: string = scopeOf()): { state: Classroom; errors: DraftError[] } {
  const cur = loadClassroom(which)
  const errors = draftErrors(draft, cur.questions)
  if (errors.length) return { state: cur, errors }
  const q = normalizeDraft(draft)
  const rest = cur.questions.filter((x) => x.id !== q.id)
  return { state: saveClassroom({ ...cur, questions: [...rest, q] }, which), errors: [] }
}

export function removeQuestion(id: string, which: string = scopeOf()): Classroom {
  const cur = loadClassroom(which)
  return saveClassroom({ ...cur, questions: cur.questions.filter((q) => q.id !== id) }, which)
}

export function clearQuestions(which: string = scopeOf()): Classroom {
  return saveClassroom({ ...loadClassroom(which), questions: [] }, which)
}

/** drop a teacher's tally when they delete a question? No — the engine keeps its
 *  own memory keyed by id; this only tells the UI how many are still referenced */
export const orphanCount = (asked: Record<string, number>): number => {
  const live = new Set(loadClassroom().questions.map((q) => q.id))
  return Object.keys(asked || {}).filter((id) => id.startsWith(CID_PREFIX) && !live.has(id)).length
}

// ---- what the engine asks for ---------------------------------------------

/**
 * The pool a catch should choose from: the class pack alone in `only` mode, the
 * built-in bank plus the pack in `blend` mode, or `null` to mean "use the
 * game's own questions" (no pack yet — never an empty pool, or a catch would
 * open a card with no question on it).
 */
export function classroomPool(): ScnQuestion[] | null {
  const { mode, questions } = loadClassroom()
  if (!questions.length) return null
  if (mode === 'only') return [...questions]
  return [...QUESTIONS, ...questions]
}

/**
 * Starting points for a teacher: one worked example to edit, and a copy of the
 * game's own bank so a question can be *adapted* instead of retyped. Built-in
 * texts are already in the active language, and class content is never
 * re-translated, so what a teacher sees is what their class gets asked.
 */
export const exampleDraft = (): Draft => ({
  id: '',
  q: 'In our class chat someone posts a photo of a sleeping classmate. What do you do?',
  topic: 'Our class rules',
  cats: ['bully', 'privacy'],
  options: ['Forward it to another chat', 'Say it must come down, and tell a teacher', 'Laugh and react'],
  correct: 1,
  why: 'A photo that shames someone keeps spreading the moment you forward it.',
})

export const bankDrafts = (): Draft[] =>
  QUESTIONS.map((q) => ({
    id: '',
    q: q.q,
    topic: q.topic,
    cats: [...q.cats],
    options: [...q.options],
    correct: q.correct,
    why: q.why,
  }))

export function seedFromBank(which: string = scopeOf()): { state: Classroom; added: number } {
  const cur = loadClassroom(which)
  const questions = [...cur.questions]
  let added = 0
  for (const d of bankDrafts()) {
    if (questions.length >= MAX_QUESTIONS) break
    if (draftErrors(d, questions).length) continue
    questions.push(normalizeDraft(d))
    added++
  }
  return { state: saveClassroom({ ...cur, questions }, which), added }
}

// ---- class packs (share / back up / print) ---------------------------------

export const PACK_APP = 'data-dash-classpack'

export function exportPack(cls: Classroom = loadClassroom()): string {
  return JSON.stringify({ app: PACK_APP, version: 1, mode: cls.mode, questions: cls.questions }, null, 2)
}

export interface PackResult {
  questions: CustomQuestion[]
  mode: ClassMode
  skipped: number
  error: '' | 'BAD_JSON' | 'NOT_A_PACK' | 'EMPTY'
}

/** a bare array is accepted too, so a teacher can paste a list from a doc */
export function importPack(text: string): PackResult {
  const none: PackResult = { questions: [], mode: 'blend', skipped: 0, error: '' }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ...none, error: 'BAD_JSON' }
  }
  const root = parsed as { app?: unknown; questions?: unknown }
  const list = Array.isArray(parsed) ? parsed : Array.isArray(root?.questions) ? root.questions : null
  if (!list) return { ...none, error: 'NOT_A_PACK' }
  const questions: CustomQuestion[] = []
  let skipped = 0
  for (const v of list) {
    const q = sanitizeQuestion(v)
    if (!q) {
      skipped++
      continue
    }
    if (questions.some((x) => sameText(x.q, q.q))) {
      skipped++
      continue
    }
    questions.push(q)
    if (questions.length >= MAX_QUESTIONS) break
  }
  if (!questions.length) return { ...none, skipped, error: skipped ? 'EMPTY' : 'NOT_A_PACK' }
  const mode = root && root.app === PACK_APP && (root as { mode?: unknown }).mode === 'only' ? 'only' : 'blend'
  return { questions, mode, skipped, error: '' }
}

/** append a pack to what the device already has, keeping ids unique */
export function mergePack(text: string, replace = false, which: string = scopeOf()): PackResult & { state: Classroom } {
  const res = importPack(text)
  const cur = loadClassroom(which)
  if (res.error) return { ...res, state: cur }
  const taken = new Set(replace ? [] : cur.questions.map((q) => q.q))
  const fresh = res.questions.filter((q) => (taken.has(q.q) ? false : (taken.add(q.q), true)))
  const questions = replace ? fresh : [...cur.questions, ...fresh].slice(0, MAX_QUESTIONS)
  return {
    ...res,
    questions,
    skipped: res.skipped + (res.questions.length - fresh.length),
    state: saveClassroom({ mode: replace ? res.mode : cur.mode, questions }, which),
  }
}
