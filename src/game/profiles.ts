// ─────────────────────────────────────────────────────────────────────────────
// PROFILES — one shared device, many players.
//
// A classroom tablet is passed around, so progress cannot live in one global
// slot. Every classmate and every educator gets a profile holding their own
// high score, unlocked missions, run count and — the part that matters for
// teaching — their own awareness-question tally (what the game asked *them* and
// what they got wrong).
//
//   • one storage key (`datadash-profiles`) holds the whole roster; nothing is
//     sent anywhere, and every stored value is re-sanitised on load, so a
//     hand-edited entry cannot crash a running game
//   • the pre-profile single save (`datadash-save`) and the shared class pack
//     (`datadash-classroom`) are folded in on first load, so a class that was
//     already playing picks up exactly where it stopped
//   • `packScopeFor()` is the only link between a student and a teacher: it says
//     whose class pack the engine should draw questions from for this run
//
// No player-facing copy and no DOM live here: validators return CODES and the
// UI translates them, so `node scripts/i18n.mjs` stays the single source of
// strings, and this module stays testable headlessly.
// ─────────────────────────────────────────────────────────────────────────────

import { LEVELS } from './levels'

export type ProfileKind = 'student' | 'educator'

/** what the game remembers per question id: asked, missed, and the last one */
export interface QMem {
  seen: Record<string, number>
  fail: Record<string, number>
  last?: string
}

export interface Profile {
  id: string
  /** '' means "not named yet" — the UI shows a fallback label */
  name: string
  kind: ProfileKind
  hi: number
  /** 1..3 missions opened */
  unlocked: number
  runs: number
  last: number
  /** which educator's class pack asks this student ('' = resolve automatically) */
  teacher: string
  q: QMem
}

export interface Roster {
  v: 1
  activeId: string
  profiles: Profile[]
}

export type ProfileError = 'NAME_EMPTY' | 'NAME_SHORT' | 'NAME_LONG' | 'NAME_DUP' | 'NAME_LIMIT'

export const MAX_PROFILES = 12
export const NAME_MIN = 2
export const NAME_MAX = 18
/**
 * How many missions there are to clear. Derived from the level list, never typed
 * in: the profile store clamps `unlocked` to this, so a hand-written number that
 * falls behind LEVELS.length would lock the newest mission forever with no way to
 * open it (and no test that could see it happen).
 */
export const MISSIONS = LEVELS.length

/**
 * Who may stop the clock on a question card and keep the question on the screen to
 * explain it. Only an educator: for a classmate the countdown is the part of the
 * exercise that forces a decision, so a freeze button in their hands is an exit
 * from the lesson. Tested as data rather than as markup, because the card is the
 * same component for both roles — the difference is exactly this predicate.
 */
export const canHoldTime = (p: Profile): boolean => p.kind === 'educator'

const KEY = 'datadash-profiles'
const LEGACY_SAVE = 'datadash-save'
const LEGACY_PACK = 'datadash-classroom'

const hasStorage = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null
  } catch {
    return false
  }
}
const readKey = (k: string): string | null => {
  if (!hasStorage()) return null
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const writeKey = (k: string, v: string) => {
  if (!hasStorage()) return
  try {
    localStorage.setItem(k, v)
  } catch {
    /* full or blocked storage: this session still works from memory */
  }
}

const cleanName = (v: unknown): string =>
  String(typeof v === 'string' ? v : '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)

const cleanCount = (v: unknown, max = 999): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0

const cleanQMem = (v: unknown): QMem => {
  const tally = (x: unknown): Record<string, number> => {
    const out: Record<string, number> = {}
    if (x && typeof x === 'object') {
      for (const [k, n] of Object.entries(x as Record<string, unknown>)) {
        if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) continue
        const key = String(k).slice(0, 60)
        if (!key) continue
        out[key] = Math.min(99, Math.floor(n))
      }
    }
    return out
  }
  const o = (v || {}) as { seen?: unknown; fail?: unknown; last?: unknown }
  return {
    seen: tally(o.seen),
    fail: tally(o.fail),
    last: typeof o.last === 'string' && o.last ? o.last.slice(0, 60) : undefined,
  }
}

let seq = 0
const newId = () => `p-${Date.now().toString(36)}${(seq++).toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`

export const newProfile = (name: string, kind: ProfileKind): Profile => ({
  id: newId(),
  name: cleanName(name),
  kind,
  hi: 0,
  unlocked: 1,
  runs: 0,
  last: Date.now(),
  teacher: '',
  q: { seen: {}, fail: {} },
})

/** a first run gets one unnamed classmate, so a kid can play without a form */
export const starterRoster = (): Roster => {
  const p = newProfile('', 'student')
  return { v: 1, activeId: p.id, profiles: [p] }
}

/**
 * A stored entry becomes a profile or nothing: wrong types, a NaN score, an
 * unlocked value of 99 or a hand-typed `q` object all get clamped instead of
 * reaching the game.
 */
function sanitizeProfile(v: unknown): Profile | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const kind: ProfileKind = o.kind === 'educator' ? 'educator' : 'student'
  const unlocked = Math.min(MISSIONS, Math.max(1, typeof o.unlocked === 'number' && Number.isFinite(o.unlocked) ? Math.floor(o.unlocked) : 1))
  const id = typeof o.id === 'string' && o.id ? o.id.slice(0, 40) : newId()
  return {
    id,
    name: cleanName(o.name),
    kind,
    hi: cleanCount(o.hi, 9_999_999),
    unlocked,
    runs: cleanCount(o.runs, 9_999),
    last: cleanCount(o.last, Number.MAX_SAFE_INTEGER),
    teacher: typeof o.teacher === 'string' ? o.teacher.slice(0, 40) : '',
    q: cleanQMem(o.q),
  }
}

// ---- migration --------------------------------------------------------------

/** the pre-profile build kept one global save; fold it into a named profile */
function legacySave(): { hi: number; unlocked: number; q: QMem } | null {
  const raw = readKey(LEGACY_SAVE)
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as Record<string, unknown>
    return {
      hi: cleanCount(p.hi, 9_999_999),
      unlocked: Math.min(MISSIONS, Math.max(1, typeof p.unlocked === 'number' && Number.isFinite(p.unlocked) ? Math.floor(p.unlocked) : 1)),
      q: cleanQMem(p.q),
    }
  } catch {
    return null
  }
}

/**
 * A shared class pack that predates per-teacher packs needs an owner, or its
 * questions would stop being asked. The migration gives it a "My Class"
 * educator and points the migrated player at them.
 */
function legacyPackHasQuestions(): boolean {
  const raw = readKey(LEGACY_PACK)
  if (!raw) return false
  try {
    const p = JSON.parse(raw) as { questions?: unknown }
    return Array.isArray(p.questions) && p.questions.length > 0
  } catch {
    return false
  }
}

function migrate(): Roster {
  const save = legacySave()
  const student = newProfile('', 'student')
  if (save) {
    student.hi = save.hi
    student.unlocked = save.unlocked
    student.q = save.q
  }
  const profiles = [student]
  if (legacyPackHasQuestions()) {
    const teacher = newProfile('My Class', 'educator')
    profiles.push(teacher)
    student.teacher = teacher.id
  }
  return { v: 1, activeId: student.id, profiles }
}

// ---- roster store -----------------------------------------------------------

let memory: Roster | null = null

/** read the roster, migrating the old single save once if there is nothing yet */
export function loadRoster(): Roster {
  const raw = readKey(KEY)
  if (!raw) {
    // nothing stored yet: the migrated legacy save (or a starter profile) is
    // held in memory until the first real write
    if (!memory) memory = migrate()
    return memory
  }
  try {
    const p = JSON.parse(raw) as { activeId?: unknown; profiles?: unknown }
    const list = Array.isArray(p.profiles) ? p.profiles : []
    const profiles: Profile[] = []
    for (const v of list) {
      const prof = sanitizeProfile(v)
      if (!prof) continue
      if (profiles.some((x) => x.id === prof.id)) prof.id = newId()
      profiles.push(prof)
      if (profiles.length >= MAX_PROFILES) break
    }
    if (!profiles.length) throw new Error('empty roster')
    // a teacher link that points at nothing must not strand a student on a
    // pack they never had
    for (const prof of profiles) {
      const t = prof.teacher && profiles.find((x) => x.id === prof.teacher && x.kind === 'educator')
      if (!t) prof.teacher = ''
    }
    const activeId = typeof p.activeId === 'string' && profiles.some((x) => x.id === p.activeId) ? p.activeId : profiles[0].id
    memory = { v: 1, activeId, profiles }
  } catch {
    memory = migrate()
  }
  return memory
}

export function saveRoster(r: Roster): Roster {
  const profiles = r.profiles.map(sanitizeProfile).filter((p): p is Profile => p !== null)
  const roster: Roster = {
    v: 1,
    activeId: profiles.some((p) => p.id === r.activeId) ? r.activeId : profiles[0]?.id ?? '',
    profiles,
  }
  memory = roster
  writeKey(KEY, JSON.stringify(roster))
  return roster
}

/** drop the in-process copy so a test can prove the storage round trip */
export function reloadRoster(): void {
  memory = null
}

export const activeProfile = (r: Roster): Profile => r.profiles.find((p) => p.id === r.activeId) ?? r.profiles[0]
export const profileById = (r: Roster, id: string): Profile | null => r.profiles.find((p) => p.id === id) ?? null
export const educatorsOf = (r: Roster): Profile[] => r.profiles.filter((p) => p.kind === 'educator')
export const studentsOf = (r: Roster): Profile[] => r.profiles.filter((p) => p.kind === 'student')

/** initials for the avatar chip — never empty, never longer than two letters */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '•'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function nameErrors(name: string, all: Profile[], ignoreId = ''): ProfileError[] {
  // length is judged on what was typed, before the field clamps it: a name that
  // is too long is a message, never a silent truncation
  const clean = cleanName(name)
  const typed = String(typeof name === 'string' ? name : '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const out: ProfileError[] = []
  if (!clean) out.push('NAME_EMPTY')
  else if (clean.length < NAME_MIN) out.push('NAME_SHORT')
  else if (typed.length > NAME_MAX) out.push('NAME_LONG')
  if (all.some((p) => p.id !== ignoreId && p.name && p.name.toLowerCase() === clean.toLowerCase())) out.push('NAME_DUP')
  if (all.length >= MAX_PROFILES && !ignoreId) out.push('NAME_LIMIT')
  return [...new Set(out)]
}

export function addProfile(r: Roster, name: string, kind: ProfileKind): { roster: Roster; errors: ProfileError[] } {
  const errors = nameErrors(name, r.profiles)
  if (errors.length) return { roster: r, errors }
  const p = newProfile(name, kind)
  return { roster: saveRoster({ ...r, activeId: p.id, profiles: [...r.profiles, p] }), errors: [] }
}

export function renameProfile(r: Roster, id: string, name: string): { roster: Roster; errors: ProfileError[] } {
  const errors = nameErrors(name, r.profiles, id)
  if (errors.length) return { roster: r, errors }
  return {
    roster: saveRoster({ ...r, profiles: r.profiles.map((p) => (p.id === id ? { ...p, name: cleanName(name) } : p)) }),
    errors: [],
  }
}

export function setKind(r: Roster, id: string, kind: ProfileKind): Roster {
  const profiles = r.profiles.map((p) => (p.id === id ? { ...p, kind } : p))
  // a student cannot be pointed at a profile that stopped being a teacher
  for (const p of profiles) {
    const t = p.teacher && profiles.find((x) => x.id === p.teacher)
    if (p.teacher && (!t || t.kind !== 'educator')) p.teacher = ''
  }
  return saveRoster({ ...r, profiles })
}

/** the last profile cannot be deleted — a device always has someone playing */
export function removeProfile(r: Roster, id: string): { roster: Roster; error: '' | 'LAST_ONE' } {
  if (r.profiles.length <= 1) return { roster: r, error: 'LAST_ONE' }
  const profiles = r.profiles.filter((p) => p.id !== id)
  for (const p of profiles) if (p.teacher === id) p.teacher = ''
  const activeId = r.activeId === id ? profiles[0].id : r.activeId
  return { roster: saveRoster({ ...r, activeId, profiles }), error: '' }
}

export const setActive = (r: Roster, id: string): Roster =>
  r.profiles.some((p) => p.id === id) ? saveRoster({ ...r, activeId: id }) : r

/** a student may only be linked to a real educator ('' clears it back to auto) */
export function setTeacher(r: Roster, studentId: string, teacherId: string): Roster {
  if (teacherId) {
    const t = r.profiles.find((p) => p.id === teacherId && p.kind === 'educator')
    if (!t) return r
  }
  return saveRoster({ ...r, profiles: r.profiles.map((p) => (p.id === studentId ? { ...p, teacher: teacherId } : p)) })
}

/**
 * Which class pack a run should draw from: the student's own teacher, else the
 * most recently used educator on the device, else '' for the shared pack that
 * predates profiles. Educators always edit and play their own pack.
 */
export function packScopeFor(r: Roster, p: Profile): string {
  if (p.kind === 'educator') return p.id
  const named = p.teacher && r.profiles.find((x) => x.id === p.teacher && x.kind === 'educator')
  if (named) return named.id
  const any = educatorsOf(r).sort((a, b) => b.last - a.last)[0]
  return any ? any.id : ''
}

// ---- progress ---------------------------------------------------------------

export interface RunResult {
  hi: number
  unlocked: number
  q: QMem
  /** count a finished run (a clear or a game over), not a mid-run quit */
  completed?: boolean
}

/** fold one run's outcome into the profile: scores only ever go up */
export function recordRun(r: Roster, id: string, res: RunResult): Roster {
  const profiles = r.profiles.map((p) =>
    p.id === id
      ? {
          ...p,
          hi: Math.max(p.hi, Math.max(0, Math.floor(res.hi) || 0)),
          unlocked: Math.min(MISSIONS, Math.max(p.unlocked, res.unlocked)),
          runs: p.runs + (res.completed ? 1 : 0),
          last: Date.now(),
          q: { seen: { ...res.q.seen }, fail: { ...res.q.fail }, last: res.q.last },
        }
      : p
  )
  return saveRoster({ ...r, profiles })
}

export function resetProgress(r: Roster, id: string): Roster {
  return saveRoster({
    ...r,
    profiles: r.profiles.map((p) => (p.id === id ? { ...p, hi: 0, unlocked: 1, runs: 0, q: { seen: {}, fail: {} } } : p)),
  })
}

export const askedCount = (p: Profile): number => Object.values(p.q.seen).reduce((a, b) => a + b, 0)
export const missedCount = (p: Profile): number => Object.values(p.q.fail).reduce((a, b) => a + b, 0)
/** questions answered right at least once more often than they were missed */
export function masteredCount(p: Profile): number {
  const ids = new Set([...Object.keys(p.q.seen), ...Object.keys(p.q.fail)])
  let n = 0
  for (const id of ids) if ((p.q.seen[id] ?? 0) > (p.q.fail[id] ?? 0)) n++
  return n
}

export interface TopMissed {
  id: string
  text: string
  fail: number
  asked: number
}

/** what this player keeps getting wrong — the teacher's "re-teach this" list */
export function topMissed(p: Profile, labelOf: (id: string) => string, limit = 3): TopMissed[] {
  return Object.entries(p.q.fail)
    .filter(([, n]) => n > 0)
    .map(([id, fail]) => ({ id, text: labelOf(id), fail, asked: p.q.seen[id] ?? 0 }))
    .sort((a, b) => b.fail - a.fail || b.asked - a.asked || a.text.localeCompare(b.text))
    .slice(0, limit)
}

export interface StudentReport {
  id: string
  name: string
  hi: number
  unlocked: number
  runs: number
  asked: number
  missed: number
  last: number
  top: TopMissed[]
}

/**
 * One educator's class, ranked by who needs the most help. Students with no
 * teacher assigned are included only when the device has a single educator, so
 * two teachers on one tablet never see each other's classes.
 */
export function classReport(
  r: Roster,
  teacherId: string,
  labelOf: (id: string) => string,
  opts: { solo?: boolean } = {}
): StudentReport[] {
  const solo = opts.solo ?? educatorsOf(r).length <= 1
  const rows = studentsOf(r).filter((p) => (p.teacher ? p.teacher === teacherId : solo))
  return rows
    .map((p) => ({
      id: p.id,
      name: p.name,
      hi: p.hi,
      unlocked: p.unlocked,
      runs: p.runs,
      asked: askedCount(p),
      missed: missedCount(p),
      last: p.last,
      top: topMissed(p, labelOf, 3),
    }))
    .sort((a, b) => b.missed - a.missed || b.asked - a.asked || a.name.localeCompare(b.name))
}
