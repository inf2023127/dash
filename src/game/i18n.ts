// ─────────────────────────────────────────────────────────────────────────────
// Data-Dash i18n — English + Greek (EN / ΕΛ).
//
// Design: every user-facing string in the codebase is written as
//   txt('English source text')
// and `txt` looks the string up in the Greek catalog (i18n-greek.ts) when the
// active language is Greek. This keeps the English source *in place* (readable,
// greppable, degrades gracefully if a translation is missing) instead of
// scattering parallel dictionaries through the data files.
//
// The language is read ONCE at module init (before any data module evaluates)
// and is therefore constant for the lifetime of the page. Switching language
// persists the choice and reloads the app, so module-level content (maze PII
// labels, ghost taunts, challenge banks, scenarios) is rebuilt in the new
// language too — no half-translated frames, ever.
// ─────────────────────────────────────────────────────────────────────────────
import { EL, EN } from './i18n-greek'

export type Lang = 'en' | 'el'

const LANG_KEY = 'datadash-lang'

function stored(): Lang | null {
  try {
    const v = localStorage.getItem(LANG_KEY)
    if (v === 'en' || v === 'el') return v
  } catch {
    /* private mode / file:// restrictions — fall through */
  }
  return null
}

/** First run follows the browser language; after that the player's choice wins. */
function detect(): Lang {
  const s = stored()
  if (s) return s
  // Headless runs (scripts/*.mjs) pick the language with DASH_LANG=el.
  const env = (globalThis as { process?: { env?: Record<string, string> } }).process?.env
  if (env?.DASH_LANG === 'el' || env?.DASH_LANG === 'en') return env.DASH_LANG
  if (typeof navigator !== 'undefined') {
    const nav = [...(navigator.languages || []), navigator.language || ''].join(',').toLowerCase()
    if (nav.includes('el')) return 'el'
  }
  return 'en'
}

let lang: Lang = detect()

export const getLang = (): Lang => lang

/** Write the choice and reload so every module re-evaluates in the new language. */
export function setLang(next: Lang) {
  try {
    localStorage.setItem(LANG_KEY, next)
  } catch {
    /* ignore */
  }
  lang = next
  applyDoc(next)
  location.reload()
}

export const otherLang = (): Lang => (lang === 'en' ? 'el' : 'en')
export const switchLang = () => setLang(otherLang())

/** Reflect the language on <html> so CSS (fonts), the tab title and a11y follow. */
export function applyDoc(l: Lang = lang) {
  if (typeof document === 'undefined') return
  const el = document.documentElement
  el.lang = l
  el.dataset.lang = l
  document.title = l === 'el' ? 'Data-Dash — Παιχνίδι Κυβερνοασφάλειας' : 'Data-Dash — Cyber Safety Arcade'
}

/**
 * Translate a source string (English *or* Greek — the 3 Greek-authored
 * scenarios are keyed by their Greek source) into the active language.
 * A missing entry costs the original string, never a crash or a blank label.
 */
export function txt(src: string): string {
  const out = lang === 'el' ? EL[src] : EN[src]
  return out === undefined || out === '' ? src : out
}

/** Canvas font stack — Nunito has no Greek glyphs, Open Sans does. */
export const FONT_UI = lang === 'el' ? '"Open Sans", Nunito, sans-serif' : 'Nunito, "Open Sans", sans-serif'
