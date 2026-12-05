# Data-Dash — Cyber Safety Arcade

**Data-Dash** is a Pac-Man–style arcade game that teaches kids cybersecurity and privacy awareness *by playing*. Instead of pellets and power-ups, the maze is full of personal data, phishing links, trackers, and four "ghosts" that each embody a real online threat — and the only way to win is to make safe digital choices.

> *Data is the new cookie crumb. Don't let the ghosts eat it.*

---

## The Problem

Cyber-safety education for children has a delivery gap:

- **Lectures don't stick.** Traditional awareness material (slides, pamphlets, "don't click suspicious links") is passive, forgettable, and rarely reaches kids where they actually spend time — games.
- **Threats are abstract.** Concepts like phishing, homoglyph URLs, EXIF geotagging, data brokers, and shoulder-surfing are hard to grasp without experiencing the consequence, even once, in a safe context.
- **Kids learn by doing.** A child who has *been* lured by a fake "FREE ROBUX — CLICK!" bubble and lost a life remembers the lesson far better than one who read a bullet point about urgency tactics.
- **Existing "edutainment" is either too dry or not really a game.** Quizzes test recall; Data-Dash tests judgement under pressure — in real time, with real stakes inside the game loop.

**Data-Dash closes that gap** by encoding an entire digital-safety curriculum into the mechanics of a familiar, immediately playable arcade game. Every tile, ghost, door, and mini-challenge is a teachable moment with a concrete in-game consequence.

---

## The Concept

Take Pac-Man. Replace the world with a network:

| Arcade element | Data-Dash meaning |
|---|---|
| Pellets | Safe data / safe browsing — **empty the floor of them and the mission is won** |
| Red PII nodes | **Personal data** you can secure (address, phone, password, school, birthday…) — rewarded, never required to finish |
| Power pellet | Temporary power-up to turn the tables on threats |
| Ghosts | Four archetypal online threats (see below) |
| Two exit doors | A **real URL vs. a homoglyph phishing URL** — pick right or pay |
| Maze tiles | Privacy filters, VPN tokens, incognito gates, HTTPS gates, bait tiles, a quarantine vault, a merchant, a report zone |
| Hearts | **Three hearts** — every wrong answer in any challenge costs exactly one, and losing the last one ends the run. An **Exposure** meter rises alongside it as the data-leak score |

### The four ghosts

| Ghost | Threat it embodies |
|---|---|
| **BLINKY** | Phishing & urgency lures — *"FREE ROBUX — CLICK!"*, *"ACCOUNT LOCKED! URGENT!"* |
| **PINKY** | Stranger danger — ambushes with unverified links, spyware "gifts", *"What's your real name?"* |
| **INKY** | The troll — spams the chat with scripts. Your counter: **Report & Block** |
| **CLYDE** | Trackers & dark patterns — drops cookies and fake *"free skin"* gift boxes |

Each ghost has taunt bubbles *paired with an educational tip*, so the lesson arrives at the exact moment of the threat.

### Six missions (levels)

Progressively larger mazes, progressively faster ghosts, one online habit per floor:

1. **GAMING LOBBY** (21×17) — *Fake links, stranger gifts, public Wi-Fi — and a merchant with gear.* Doors: `dlsc0rd-security.ru` vs `discord.com/verify`.
2. **SOCIAL STREAM** (25×21) — *A wider feed: geotags, screen-peekers and risky shares.* Doors: `insta-gr0ut.com/free` vs `instagram.com`.
3. **GROUP CHAT** (29×25) — *The full arena: trolls, spam chains and one brave upstander.* Doors: `free-robu4.win` vs `roblox.com/dev`.
4. **WI-FI PLAZA** (29×25) — *The mall: open Wi-Fi under the food court, a loyalty card that wants your birthday.* Doors: `megamart-free.net` vs `megamart.com`.
5. **THE PASSWORD VAULT** (31×25) — *Rings of vault doors, one key tile per ring, and a core you have to commit to.* Doors: `vaultp4ss-app.win` vs `vaultpass.app`.
6. **DATA BROKER TOWER** (33×25) — *The top floor: every habit you traded away is filed, matched and sold.* Doors: `brokercheck.com.report` vs `brokercheck.com`.

Missions 4-6 reuse the mechanic each one teaches: the plaza is Rule 5 (public Wi-Fi), the vault is Rule 3 (passwords) with its `doorT`/`doorF` pair guarding the core, and the tower is the `scenarios.ts` loyalty-card footprint, where the fake URL is a *real* domain used as a prefix — the lesson being that a well-known name in a link proves nothing. Ghost speed climbs `104 → 114 → 126 → 132 → 138 → 144` against the player's 150 px/s, so a chased player can always outrun the tail of the pack; the last three floors are ~10% longer than GROUP CHAT in open cells (520/553/558 vs 490) rather than 3× its maze size, because a floor that only looks bigger teaches nothing new.

Every level-clear screen delivers a concrete safety tip (spot the typo'd domain, use a privacy filter, screenshot–block–report bullying).

### Deeper teaching layers

Beyond the maze, Data-Dash layers in richer judgement checks:

- **URL challenges** — 6 sets of real vs. homoglyph phishing domains (`rob1ox-rewards.win`, `gmaill-secure.win`, `n3tflix.com`…).
- **Password sets** — pick the strong password (`Troll$42`) over the weak (`blue123`, `sunshine`).
- **PII sets** — know what's *private* (home address, phone) vs. *fine to share* (high score, favourite song).
- **Riddles & awareness bank** — 6 riddles (phishing masks, EXIF location, data brokers, fake HTTPS badges) plus a 12-question bank covering blackmail traps, app permissions, 2FA fatigue, cyberbullying upstanding, and more — each with a *"why"* explanation, a topic tag and one or more threat categories.
- **Every catch asks a question** — getting touched by a non-power ghost always opens an awareness question, unless the Looker's beam is on you or its afterimage still covers you (see the eye bullet below) (it is never rationed away by the budget or cooldown that the optional tile puzzles use), and the question is chosen for *that* ghost: Inky the blackmailer asks about bullying and sextortion, Blinky about phishing, Pinky about personal data, Clyde about biometrics and app permissions. The picker scores the whole bank by topic match, how often the player has seen it, how often they failed it, and never repeats the previous question back-to-back. Seen/failed tallies live in that player's own profile (`datadash-profiles`), so the game keeps drilling the calls *that* player gets wrong across runs, and a classmate on the same tablet is drilled on their own misses. Answer cards read themselves out and hand control back on a short countdown (tap CONTINUE to skip it), and the option tiles show their 1–3 keys.
- **An educator can stop the clock on a question** — the card is where the lesson actually is, so `STOP TIME` (P / Esc also reach it while a card owns the screen, even though the maze normally owns those keys) freezes the countdown *without* covering the card: the prompt, the riddle and every option tile stay on screen while the class is talked through them, and RESUME puts the *remaining* seconds back on the bar. While held, the tiles are inert — taps and the 1–9 keys — so nobody answers off a stopped clock, and the auto-dismiss that normally takes the card away is a React timer rather than the engine's, so it holds mid-lesson instead of stealing the explanation. The centred PAUSE panel deliberately does not mount while a card is open: it is `z-40`, the card is `z-50`, so it would bury the very question the freeze was asked for (and hide its own buttons underneath). A classmate's card carries no such control — the countdown is the part of the exercise that forces a decision — and `canHoldTime(profile)` in `profiles.ts` is the one predicate that decides who gets it, asserted as data in `scripts/sim2.mjs`. `scripts/app-render.mjs` renders `ChallengeOverlay` in both states and requires a frozen card to still show the prompt and all four options, to drop the countdown bar, to have every tile `disabled`, and to offer RESUME where STOP TIME was.
- **11 branching scenarios** — multi-stage choice situations graded `safe / cautious / fail`, from the "free" AI face-filter app harvesting biometrics to the "accidentally" shared live location to the borrowed password. Three were originally written in Greek; all 11 now play in **both** languages.
- **The Five Digital Rules** — shown on the profile screen: never share PII · check for trick typos · unique password + 2FA per account · screenshot-block-report · public Wi-Fi only with a VPN.

### Arcade systems that keep it a *game*

- **Credits & shop** — buy weapons/gear (Neon Sword, Data Bow, Firewall Laser, Shield Spell, Firewall Armor, Privacy Helmet), each with a gameplay perk that also reinforces a security idea (the Privacy Helmet literally stops the Looker from reading you). Buying equips instantly, the HUD chip and the FIGHT button light up the moment a threat is inside that weapon's reach, and duels are never rationed — the per-level budget only caps the *optional* tile puzzles, so a paid weapon always works when you swing it (a swing that cannot land says so instead of playing the fight sting for nothing).
- **Hearts are the rule, gear is the cushion** — a ghost touch always demands an answer, and a wrong one always costs a heart: no purchase can veto that. What you own decides whether the *leak* is contained on top of it, in a fixed order (`FIREWALL ARMOR` shatters first, then a stored 2FA shield, then the rank-2 data shield). One heart left pulses the HUD and warns you. Buying the same item twice is refused rather than silently charged, and the shelf shows `IN USE`.
- **The eye is cover you pay for** — THE LOOKER sweeps a beam over the maze, and standing inside it does two things at once. The four ghosts lose your trail: they stop hunting, a touch opens no card and costs no heart, and no duel is forced on you — they keep walking, they are just blind. And the eye reads your screen: a key tile stepped on inside the light is *copied* instead of collected (`SCREEN COPY!`, +8 exposure). So the safe window is a trade, not a free shield. `PRIVACY HELMET` is what breaks the tie — with it the beam still blinds the ghosts and can no longer read you, which is exactly the perk the shop promises. While it holds they are *not visible in any useful sense*: `drawGhost` takes them to cold blue at `GHOST_BLIND_ALPHA` (0.12), kills the glow, shuts their eyes and — because a ghost whose body hides but whose fishing rod, binoculars or magnifying glass stays fully opaque is not hiding anything — fades the costume layer with the body. The `GHOSTS BLIND` chip lights up in the HUD, and because the sweep crosses you in well under a second the beam leaves an `EYE_LATCH` (0.8s) afterimage so the cover reads as a window rather than a strobe (measured over 90s of scripted play, that is the ghosts going faint for ~23% of a run on the first two missions); when that finally ends, `EYE_GRACE` (0.35s) stops a ghost parked in the light from taking the exact moment cover ends as a free catch. `scripts/render-test.mjs` spies on `globalAlpha` and fails if the blinded frame does not paint at least 8 faint layers (4 ghosts × body + costume) that the un-covered frame does not. `EYE_RANGE` and `EYE_HALF` are exported from the engine and the renderer draws those, so the cone you can see is the cone that works — no hidden extra reach, no shorter promise.
- **The dots are the mission** — `s.left` counts yellow dots and nothing else, and `s.left <= 0` is the only way a level ends well: `clearLevel(s)` (in `updateGame`, and again from `gameOver`) flips the phase, pays the bonus, throws the confetti. Red personal-data tiles used to be part of that counter, which made the level unwinnable unless you walked over every piece of private data in the maze — the exact thing the mission text forbids — and paid you a leak for obeying it. They are a scored sweep now: `+50` / `+2` credits per tile under a privacy bubble, `+25` exposure per bare touch, and `s.piiSecured × PII_SECURE_BONUS` plus `PII_CLEAN_SWEEP` for a run that leaked nothing folded into `clearBonus`. Because both the clear and the death check run in the same frame, settlement lives in one idempotent function and `gameOver` hands over instead of overwriting: lose a duel a second after the last dot and the mission is still a clear, with its bonus, not a breach. `piiSecured/piiTotal` is shown on the clear card, and the remaining dot count is a HUD chip, so the objective is legible without reading the manual.
- **First try is the prize** — landing a challenge always quarantines the threat, refunds 10 exposure, banks a shield and opens a 1.5s breath; that part is paid to whoever does it, because the safe action is what the game is for. What a fumble costs is the *reward*: `endChallenge` reads how many wrong taps it took to get to the right answer and pays off a ladder — `WIN_XP = [250, 150, 60]` / `WIN_CREDITS = [5, 3, 1]`, indexed by `winTier(wrongCount)` — so an answer given on the second try can never look like one given on the first, while still paying something (trying again has to beat giving up, which pays nothing and costs a heart). Every card runs `maxWrong: 1`, so a winning run tops out at one miss today and the bottom rung is insurance for a puzzle that ever allows more. The number rides on the `scnEnd` event as `amount`, so the HUD toast prints what was actually paid instead of a hard-coded `+250`, and the result card lists the reduced figure beside a `SECOND TRY — LESS XP` chip that says why. The teacher ledger is untouched: `markQuestionResult` still sees a win, because a solved-after-a-miss question is not a question the player is missing.
- **Ranks 1–5** — gear visually "attaches" to your avatar as you climb; rank 2 unlocks the Shield Charge, rank 5 the permanent Data Magnet field. Rank pacing is derived from each maze (`s.rankStep = ((dots + red tiles) × 10 + 1400) / 6` — the whole payout of the floor, so pacing did not shift when the red tiles stopped counting as progress), so every level can actually reach rank 5 instead of hitting a flat 6000-point wall that only the biggest maze could pay out.
- **Floor tiles recharge instead of firing once** — the `INCOGNITO GATE` hands out a 5s privacy bubble and then needs 8s to refill; each `2FA CHECKPOINT` raises the mute stance (14s with a complete key, 7s with a partial one) and needs 3s before it arms again. Both timers really count down now: they used to be written and never decremented, so every gate and node worked exactly once per level, stayed drawn dimmed forever, and — since only a bubble makes a red PII tile securable — the whole privacy loop died after the first gate. A charging tile now draws a refill arc and answers a too-soon step with `GATE RECHARGING 4s` / `NODE RECHARGING 2s` rather than silence, and checkpoints grant on *arrival* and only when they raise a stance you did not already have, so camping one farms neither points nor an endless mute.
- **Two magnets, one field** — the `SANDBOX MAGNET` tile arms a 12s vacuum (grab the gift box from a safe distance and drag it to the quarantine vault for +150 / exposure −5, and eat the dots around you while it runs); rank 5 keeps that same field permanently. Picking the tile up also guarantees a gift box exists, because gifts used to spawn only on a 30s+ timer and most magnet pickups found an empty floor.
- **Exposure meter** — passive decay, spikes on mistakes; at 100 the screen goes critical. Safe play literally keeps the world visible.
- **Report & Block** — an active ability on cooldown that banishes the troll (INKY) — the mechanic *is* the lesson.
- **Bait & switch tiles** — a "FREE +500" trap that can reward or punish depending on your read. One exported `BAIT_SECONDS` (6) drives the engine timeout *and* the puzzle's countdown bar, so the bar, the toast and the fail timer can never disagree the way a CSS `5s` animation next to a `3s` toast used to.
- **Persistent save** (`localStorage`) — high score + missions unlocked, kept per profile (see Profiles below); mute toggle.

---

### Profiles — one tablet, a whole class

A classroom has one tablet and twenty-five kids. **WHO IS PLAYING?** (the strip under `NEW GAME`, or `SWITCH PROFILE`) opens the roster: pick a card, and the game plays *that* person's save.

- **Per-player progress.** Every profile keeps its own best score, missions opened, runs finished and the asked/missed question tally the drilling runs on. Two classmates on the same device never overwrite each other, and the run a teacher just watched is not what the next child is scored against.
- **Two roles.** A `CLASSMATE` plays. An `EDUCATOR` also owns a question pack and a class report (below). A kid who is signed in as a classmate gets the pack of the teacher they are linked to; with a single educator on the device every classmate is theirs automatically.
- **A profile is a label, not an account.** Names (2–18 characters, unique on the device, no duplicates, no blank) are the only thing typed, they stay in `localStorage`, and there is no sign-in, no e-mail, no server. Up to 12 profiles fit on one tablet; the last one cannot be deleted, so a device is never left with nobody playing.
- **What a player sees about themselves.** The profile screen: record, missions open, runs, and `WHAT THIS PLAYER STILL LEARNS` — the questions they keep missing, with how often they were asked. `RESET MY PROGRESS` clears one profile's record (two taps), never the roster.
- **Kids cannot rewrite their own marks.** A classmate who opens the pack gets a read-only view — the questions, the rotation in use and how often *they* were asked each one — while the editor, the class report, the import and `COPY THE GAME’S QUESTIONS` stay behind an educator profile. The title button even changes name: `MY TEACHER’S PACK` for a classmate, `EDUCATOR MODE` for a teacher.
- **What a teacher sees about a class.** `CLASS REPORT` inside the question pack ranks that educator's classmates by who needs the most help — score, missions, runs, misses and each child's top re-teach items. Two teachers on one tablet never see each other's pupils.
- **Migration, not eviction.** The first run on a profile build folds the old single save into a classmate profile and hands a pre-existing shared class pack to a `My Class` educator, once, without overwriting anything. Nobody's progress is silently dropped by this change.
- **The code.** `src/game/profiles.ts` holds the roster, the clamping and the arithmetic — pure, no DOM, so it is testable headlessly; `scripts/sim2.mjs` §24 covers migration and its idempotence, name rules, corrupt-storage repair, per-profile banking, per-teacher pack scoping and the class report.

### Classroom Mode — educators write the questions

A teacher opens **EDUCATOR MODE** from the title screen (or **QUESTION PACK** from the profile) and writes the awareness questions *their* class should face. It is not a mock-up: the pack is what the engine asks, one pack per educator profile, and a classmate can only read it.

- **Where they land.** A pack question is asked at the same moment the game would have asked one of its own 12 — when a threat catches a player. Edits take effect at the next catch, no reload, no restart.
- **Two rotations.** `MIX WITH THE GAME` blends the pack into the built-in bank; `MY QUESTIONS ONLY` replaces it, so a lesson can be assessed on the teacher's words alone. An empty pack (or `only` with nothing in it) falls back to the bank, so a catch can never open a blank card.
- **Per-threat targeting.** Each question says which threat should ask it — phishing, privacy, cyberbullying, photos & apps, public Wi-Fi, passwords/2FA — so BLINKY keeps teaching BLINKY's lesson.
- **A card, not a form.** 3 or 4 choices with exactly one ticked right, a topic headline and the explanation the player reads *after* answering: the same shape as the built-in bank. While it is being asked, the answer card carries a `FROM YOUR TEACHER` chip.
- **It drills instead of quizzing.** Each profile's save remembers which question that player missed, so a wrong answer to a teacher's question comes back sooner for them and a right one backs off. The educator screen shows `ASKED · MISSED` per question from that tally, and `CLASS REPORT` shows it per child.
- **Guard-railed input.** Validation (question length, no blank or duplicate choices, a marked answer, at least one threat, no repeated question text, 60 per pack) plus re-sanitising on every load, so a hand-edited `localStorage` value cannot crash a running game.
- **Sharing a class.** The pack is one JSON object — `EXPORT` to get it, paste one in and `ADD TO PACK` or `REPLACE PACK`. Stored under `datadash-classroom` in `localStorage`, on the device, with no server and nothing sent anywhere — and under `datadash-classroom:<profileId>` once a device has more than one teacher, so two classes on one tablet keep two packs.
- **Starting points.** `START FROM AN EXAMPLE` opens a written question to edit; `COPY THE GAME’S QUESTIONS` drops all 12 built-in questions into the pack so a teacher adapts them instead of retyping.
- **The code.** `src/game/classroom.ts` owns the shape, validation, storage and pack format — no copy, no DOM, so it is testable headlessly; `scripts/sim2.mjs` §23 covers validation, both rotations, an end-to-end catch, the tally and the pack round-trip.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | React 19 + TypeScript 5.9 |
| Build | Vite 7 — with `vite-plugin-singlefile` → ships as **one self-contained HTML file** |
| Styling | Tailwind CSS 4 (`@tailwindcss/vite`) + `clsx` / `tailwind-merge` |
| Rendering | Hand-rolled Canvas 2D renderer (`src/game/render.ts`) — no game engine dependency |
| Audio | WebAudio-synthesized SFX (`src/game/audio.ts`) — zero audio assets |
| Fonts | Google Fonts: *Titan One* (display) + *Nunito* (UI) |

The single-file build is deliberate: the game can be dropped on any static host, emailed, or run from a USB stick with no server and no install — ideal for classrooms.

### Project structure

```
data-dash/
├── index.html                 # App shell, PWA/mobile meta, SEO description
├── vite.config.ts             # react + tailwind + singlefile plugins, "@" alias
├── src/
│   ├── App.tsx                # UI shell: menus, HUD, shop, scenarios, profile, save system
│   ├── LangPicker.tsx         # EN / ΕΛ switcher (menu, HUD, pause, profile)
│   ├── main.tsx / index.css   # Entry + global styles + per-language font stacks
│   ├── utils/cn.ts            # clsx + tailwind-merge helper
│   └── game/
│       ├── engine.ts          # Core game loop: movement, ghosts, exposure, fights, economy
│       ├── levels.ts          # 6 maze definitions, PII labels, ghost roster, taunts/tips
│       ├── challenges.ts      # URL / password / PII / riddle / awareness challenge banks
│       ├── classroom.ts       # Classroom Mode: teacher questions — validation, storage, JSON packs
│       ├── profiles.ts        # Roster: per-player progress, roles, class report, migration
│       ├── scenarios.ts       # 11 branching choice scenarios (EN + GR)
│       ├── items.ts           # Merchant inventory (4 weapons, 2 gear pieces)
│       ├── render.ts          # Canvas renderer (maze, actors, speech bubbles, effects)
│       ├── audio.ts           # Synthesized sound effects + mute persistence
│       ├── i18n.ts            # Language store + txt() lookup + canvas font stack
│       └── i18n-greek.ts      # Greek catalog (638 EN→EL + 83 EL→EN entries)
└── scripts/
    ├── check.mjs              # Maze validator: BFS reachability, sealed borders, no overlaps
    ├── sim.mjs                # Headless engine smoke test (scripted input, NaN/stuck detection)
    ├── sim2.mjs               # Targeted mechanics tests (vault, Looker + its beam, the dots-only objective, bait, hearts, classroom, profiles)
    ├── app-render.mjs          # React shell smoke test (stubbed storage, server render)
    ├── render-test.mjs        # Headless renderer test (stubbed 2D context + alpha spy, every state)
    └── i18n.mjs               # Translation coverage: no missing, no orphan entries
```

---

## Getting Started

```bash
npm install
npm run dev       # start dev server
npm run build     # production build → single HTML file in dist/
npm run preview   # preview the production build
npm run dist      # build + package the two download bundles (see DOWNLOADS.md)
```

`npm run dist` writes `Data-Dash-kit.zip` — the one-file game with a plain-English
README, double-click launchers for Windows/macOS/Linux (line endings and file modes
set per platform) and the source tree — plus `Data-Dash-source.zip`. The script
refuses to package a build that still points at external asset files, and reads both
archives back afterwards. Both artefacts are gitignored; only the kit's editable
pieces live in `dist-kit/`, which also holds the template for `New-DataDash.ps1` — a
single PowerShell script that recreates the whole project on a Windows machine, with the
kit embedded as base64 and a SHA256 per file. `npm run dist` regenerates it and refuses
to emit one that still has a placeholder, is not pure ASCII, or fails a PowerShell parse.

### Validation & tests

Headless Node scripts (bundled on the fly with esbuild — no test framework needed):

```bash
node scripts/check.mjs        # validates all mazes: reachability, borders, tile sanity
node scripts/sim.mjs          # engine smoke test across every mission in the list
node scripts/sim2.mjs         # targeted mechanics regression tests
node scripts/render-test.mjs  # renderer smoke test (stubbed canvas context)
node scripts/app-render.mjs   # React shell render (roster on the title, migration, junk storage)
node scripts/i18n.mjs         # translation coverage + catalog hygiene
npm test                      # all six, in sequence
```

Every script also runs the **Greek** build: prefix with `DASH_LANG=el` (e.g. `DASH_LANG=el node scripts/sim.mjs`) to smoke-test localized content, and `node scripts/i18n.mjs` fails if any `txt('…')` string lacks a Greek entry or if a catalog entry goes unused.

`check.mjs` is the design guard-rail for the hand-authored levels, and it loops the whole list rather than a hard-coded count. Per maze it BFS-verifies that the player can reach **every** pellet and special tile, that ghost spawns/patrols live in the main ghost region, that borders are sealed on the ghost grid, that the report zone is wall-free, and that no two special kinds overlap — `buildLevel` writes tile kinds into a single array, so an overlap does not fail the build, it silently deletes whichever feature was placed second. That last rule found a real one: LEVEL 1 shipped with its second incognito gate on the same cell as a PII tile, so the gate had never existed in play. Across the list it checks that mission ids run `1..LEVELS.length` (the profile store clamps unlocks to that length and the level cards are keyed by id), that names are unique, that ghost speed never dips as missions grow and that no floor is much shorter than the one before it.

---

## Development

### Architecture decisions

- **Data-driven levels.** Mazes are authored as wall *segments* on a `cols × rows` grid with auto-walled borders (`levels.ts`), which keeps corridors wide and kid-friendly and makes automated validation practical. Grid sizes grow per level (21×17 → 25×21 → 29×25 → 29×25 → 31×25 → 33×25) to ramp difficulty without changing the rule set. `unlocked` in a player's profile is clamped to `LEVELS.length`, so adding a mission needs no counter touched anywhere else — and adding one without running `check.mjs` is how a level ships with a dead tile in it.
- **Engine / renderer / UI separation.** `engine.ts` is a pure-ish state machine (`createGame` / `updateGame` + explicit action functions like `doReportBlock`, `resolveBait`, `buyItem`), `render.ts` draws from state, and `App.tsx` owns React UI and input. This split is what makes the headless test scripts possible — the whole game logic runs in Node without a DOM.
- **Content as code.** Challenges, scenarios, ghost taunts, PII labels, tips, and the Five Rules are all plain data structures in TS files. Adding a new scenario or URL challenge is a data edit, not a code change — and every taunt is structurally paired with its educational tip so lessons can't ship without one.
- **No game engine, no assets.** Canvas 2D + synthesized audio + procedural particles keep the bundle tiny and the single-file build viable.
- **Difficulty as a dial.** Ghost base speed scales per level (104 → 114 → 126 → 132 → 138 → 144) *and* with player exposure (`v *= 1 + (exposure/100)*0.4`) — sloppy play makes threats physically faster, a mechanical metaphor for rising risk.
- **Economy with meaning.** Points/credits are awarded for *safe* behaviours (securing PII +50, verified door +100, report & block +75) and exposure is charged for mistakes (bait fail, challenge fail) — the score itself teaches the curriculum. Challenge XP is tiered the same way it is earned: `+250` cold, less with every wrong tap before the right one.

### Languages (EN / ΕΛ)

The game ships in **English and Greek**, switchable from the title screen, the in-game HUD, the pause menu and the profile panel (or by pressing `L`).

| Piece | How it works |
|---|---|
| `game/i18n.ts` | Holds the active language (persisted in `localStorage`, first run follows `navigator.language`), exposes `txt()`, the canvas font stack and `applyDoc()`. |
| Call sites | Every user-facing string is written as `txt('English source')` — menus, HUD, canvas speech bubbles, floats, ghost shouts, maze PII labels, challenge banks, scenarios, shop copy. |
| `game/i18n-greek.ts` | The catalog: `EL` maps English → Greek, `EN` maps the handful of Greek-authored sources → English, so an English player never sees stray Greek and a Greek player never sees stray English. |
| Fallback | `txt()` returns the source string if the catalog has no entry — a missing translation degrades to one line of English, never a blank or a crash. |
| Switching | Changing language persists the choice and reloads the app. That is deliberate: game content lives in module-level data, so a reload is what guarantees *everything* (including already-built level data) comes up in the new language instead of a half-swapped mix. The run is abandoned, the save (hi-score, unlocked missions, question tally) of whoever is signed in is not. |
| Fonts | Titan One/Nunito have no Greek glyphs, so `<html data-lang="el">` swaps the display face to *Play*/*Comfortaa* and the UI face to *Open Sans*; the canvas renderer uses the matching `FONT_UI` stack. |
| Guard-rail | `scripts/i18n.mjs` walks the AST, collects every `txt()` source and fails on missing entries, orphan catalog rows, empty values or stray scripts (e.g. a Cyrillic char slipping into a Greek string). |

**Adding a third language**: create `i18n-<code>.ts` with the same `Record<string, string>` shape, widen `Lang`, and `scripts/i18n.mjs` will list every string you still owe — no call-site changes needed.

### Quality process

Because levels are hand-authored and the engine is timing-sensitive, validation was built *with* the game rather than after it:

1. `check.mjs` — structural invariants for every maze (BFS connectivity for player and ghost grids separately).
2. `sim.mjs` — runs minutes of simulated play per level with scripted input to catch crashes, NaNs, stuck actors, and broken state transitions.
3. `sim2.mjs` — regression coverage for the trickier mechanics (entropy key, quarantine vault + magnet, shoulder-surfing Looker, bait tunnel, hearts, rank pacing, and every step-on tile: gate/node recharges plus the gate → bubble → secure-a-PII-tile loop), and Classroom Mode: question validation, both rotations, a teacher question reaching a real catch, pack round-trip), and Profiles: migration (and that it runs once), name rules, clamping of a hostile `localStorage`, per-profile banking, per-teacher pack scoping end-to-end and the class report (41 of its 251 assertions), and the eye: a dazzled ghost opens nothing and costs nothing, the beam still copies a key tile, the helmet and the filter split the two halves honestly, the lift-off grace lands, a quarantined Looker restores the hunt, and five seconds of hiding in the light leave every actor on the grid — plus the payout ladder (a first-try win pays `WIN_XP[0]`, the same answer after a wrong tap pays `WIN_XP[1]` with the same containment and a card that says why, two misses is a loss and not a cheap partial win, and the win event carries the amount the toast prints), the objective itself: the dot counter ignores red tiles, a red tile does not move it in either direction, the last dot clears the level with the sweep untouched, one dot short clears nothing, and a fatal duel a moment after the last dot is still settled as a win.
4. `render-test.mjs` — draws every level in every special state against a stubbed 2D context to catch renderer runtime errors headlessly.
5. `app-render.mjs` — server-renders the app shell against a stubbed device so a roster (valid, migrated or corrupt) can never blank the title screen; checks are wording-agnostic, so it passes in English and Greek alike.

---

## Content Inventory

| Category | Count |
|---|---|
| Missions (maze levels) | 6 |
| Threat ghosts | 4 |
| Branching scenarios (EN/GR) | 11 |
| URL phishing challenge sets | 6 |
| Password / PII challenge sets | 3 + 3 |
| Riddles | 6 |
| Awareness questions (with explanations) | 12 built-in + up to 60 per educator pack |
| Profiles on one device (classmates + educators) | up to 12, each with its own save |
| Shop items | 6 |
| Safety tips (loading/profile/rules) | 7 + 5 rules |

---

## Target Audience

Children & young teens (~8–14), parents, and educators. The game is mobile-ready (viewport/PWA meta tags), single-file deployable, and **fully bilingual** — every menu, maze label, ghost taunt, challenge, scenario and tip exists in English and Greek, for classroom and home use. The one thing the game never translates is a teacher's own words: Classroom Mode shows a class pack exactly as it was written.

---

## License / Status

Private project. Built with React, Vite, Tailwind CSS, and a lot of hand-authored maze geometry.
