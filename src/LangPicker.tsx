// Language switcher: EN / ΕΛ. Kept in its own file because it is used from the
// title screen, the HUD, the pause overlay and the profile screen.
//
// Switching reloads the page on purpose: game content lives in module-level
// data (maze PII labels, ghost taunts, challenge + scenario banks), so a reload
// is what guarantees that *everything* — including canvas speech bubbles —
// comes up in the chosen language instead of a half-swapped mix.
import { getLang, setLang, otherLang, switchLang, txt, type Lang } from './game/i18n'
import { sfx, ensureAudio } from './game/audio'
import { cn } from './utils/cn'

const Globe = ({ size = 15 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9S14.6 18.4 12 21c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z" />
  </svg>
)

const OPTS: { id: Lang; short: string; full: string }[] = [
  { id: 'en', short: 'EN', full: 'English' },
  { id: 'el', short: 'ΕΛ', full: 'Ελληνικά' },
]

function choose(next: Lang) {
  ensureAudio()
  sfx.click()
  setLang(next)
}

/** Segmented control used on the menu screens. */
export function LangSeg({ className }: { className?: string }) {
  const cur = getLang()
  return (
    <div
      className={cn('flex items-center gap-1 rounded-xl bg-[#0d1440]/90 p-1', className)}
      style={{ border: '1.5px solid rgba(38,229,255,0.35)' }}
      role="group"
      aria-label={txt('Language')}
    >
      <span className="pl-1.5 pr-0.5 text-[#26e5ff]">
        <Globe />
      </span>
      {OPTS.map((o) => (
        <button
          key={o.id}
          onClick={() => o.id !== cur && choose(o.id)}
          aria-pressed={o.id === cur}
          className={cn(
            'btn-game rounded-lg px-3 py-1 text-[11px] leading-none',
            o.id === cur ? 'bg-[#ffd23f] text-[#3d2a00]' : 'text-white/60 hover:text-white'
          )}
        >
          {o.full}
        </button>
      ))}
    </div>
  )
}

/** Compact HUD button: shows the language you would switch TO. */
export function LangHudBtn() {
  const other = otherLang()
  const label = OPTS.find((o) => o.id === other)?.short ?? 'EN'
  return (
    <button
      onClick={() => choose(other)}
      className="btn-game hidden items-center gap-1 rounded-lg border border-white/15 bg-[#0d1440] px-1.5 py-1 text-[10px] font-extrabold text-white/70 hover:text-white sm:flex"
      aria-label={txt('Switch language')}
      title={txt('Switch language (L)')}
    >
      <Globe size={13} />
      <span className="font-display leading-none">{label}</span>
    </button>
  )
}

/** One-line hint under the main menu. */
export function LangHint() {
  return (
    <button
      onClick={() => switchLang()}
      className="text-[10px] font-extrabold tracking-wide text-white/45 underline decoration-dotted underline-offset-2 hover:text-[#26e5ff]"
    >
      {getLang() === 'en'
        ? txt('Also in Greek: press L or tap here')
        : txt('Also in English: press L or tap here')}
    </button>
  )
}
