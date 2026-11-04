// Hands-on awareness challenges (not quiz dialogue): the player reads, spots,
// sorts or solves under time pressure. Educational explanations appear only
// AFTER the player responds.
import { txt } from './i18n'
import type { ScnCat } from './scenarios'

export type ChallengeKind = 'url' | 'tracker' | 'password' | 'pii' | 'riddle' | 'question'

export interface ChItem {
  text: string
  icon: number // for tracker: 0-6 loot, 7 = tracker; else -1
  correct: boolean
  picked: boolean
  wrong: boolean
}
export interface Challenge {
  kind: ChallengeKind
  prompt: string
  riddle: string
  items: ChItem[]
  need: number
  maxWrong: number
  time: number
  timeMax: number
  pickedCount: number
  wrongCount: number
}

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]
function shuffled<T>(a: T[]): T[] {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}
const item = (text: string, correct: boolean, icon = -1): ChItem => ({
  text,
  icon,
  correct,
  picked: false,
  wrong: false,
})

const URL_SETS: [string, string, string][] = [
  ['roblox.com/dev', 'rob1ox-rewards.win', 'free-robu4.xyz'],
  ['discord.com/login', 'dlsc0rd-verify.ru', 'discord-gift.xyz'],
  ['instagram.com', 'insta-gr0ut.com/free', 'ig-followers.win'],
  ['tiktok.com', 'tik-t0k-gifts.xyz', 'tiktok-login.ru'],
  ['gmail.com', 'gmaill-secure.win', 'mail-verify.xyz'],
  ['netflix.com', 'netflix-free.xyz', 'n3tflix.com'],
]

const PASSWORD_SETS: { strong: string[]; weak: string[] }[] = [
  { strong: [txt('Troll$42'), txt('Mn7!qRz'), txt('Xk9#Lm2')], weak: ['blue123', 'sunshine', '2015'] },
  { strong: [txt('Vb3@Zk9'), txt('Qw8!Rx4'), txt('Mn5$Tt7')], weak: ['password', 'dragon', '12345'] },
  { strong: [txt('Gh4#Pq2'), txt('Zx9!Wm6'), txt('Kt3@Vb8')], weak: ['admin', 'qwerty', 'love123'] },
]

const PII_SETS: { priv: string[]; pub: string[] }[] = [
  {
    priv: [txt('Home address'), txt('Phone number'), txt('Password')],
    pub: [txt('Gaming high score'), txt('Favorite song'), txt('Meme you made')],
  },
  {
    priv: [txt('School name'), txt('Birthday'), txt('Wi-Fi name')],
    pub: [txt('Movie you watched'), txt('Food you like'), txt('Game you play')],
  },
  {
    priv: [txt('Live location'), txt('Full name + city'), txt('Mom\'s name')],
    pub: [txt('Cartoon you like'), txt('Team you support'), txt('Pizza topping')],
  },
]

const RIDDLES: { q: string; a: [string, string, string] }[] = [
  { q: txt('I wear a mask of a friend, but what I want is your password. What am I?'), a: [txt('A phishing trap'), txt('A cookie'), txt('A backup file')] },
  { q: txt('I fly with your photo, silently carrying your street name. What am I?'), a: [txt('A kite'), txt('GPS metadata'), txt('A watermark')] },
  { q: txt('The more you share with me, the more I sell about you to everyone. What am I?'), a: [txt('A librarian'), txt('A data broker'), txt('A vault')] },
  { q: txt('I am invisible, I hide inside every photo, and I know where you sleep. What am I?'), a: [txt('Dust'), txt('A shadow'), txt('EXIF metadata')] },
  { q: txt('They shout in the group chat until someone presses BLOCK. Who am I?'), a: [txt('A mascot'), txt('A referee'), txt('A troll')] },
  { q: txt('I pretend to be a lock, but the door is wide open. What am I?'), a: [txt('A fake HTTPS badge'), txt('A real padlock'), txt('A keychain')] },
]

export function buildChallenge(cat: ScnCat): Challenge {
  const base: Challenge = {
    kind: 'url',
    prompt: '',
    riddle: '',
    items: [],
    need: 1,
    maxWrong: 1,
    time: 10,
    timeMax: 10,
    pickedCount: 0,
    wrongCount: 0,
  }
  let kind: ChallengeKind
  if (cat === 'phish') kind = pick(['url', 'tracker'] as ChallengeKind[])
  else if (cat === 'privacy') kind = pick(['pii', 'riddle'] as ChallengeKind[])
  else if (cat === 'bully') kind = pick(['pii', 'riddle'] as ChallengeKind[])
  else if (cat === 'biometric') kind = pick(['tracker', 'riddle'] as ChallengeKind[])
  else if (cat === 'network') kind = pick(['riddle', 'pii', 'tracker'] as ChallengeKind[])
  else kind = 'password'

  if (kind === 'url') {
    const [real, f1, f2] = pick(URL_SETS)
    return {
      ...base,
      kind,
      prompt: txt('TAP THE REAL URL — the other two are traps'),
      items: shuffled([item(real, true), item(f1, false), item(f2, false)]),
      need: 1,
      maxWrong: 1,
      time: 14,
      timeMax: 14,
    }
  }
  if (kind === 'tracker') {
    const trackerPos = Math.floor(Math.random() * 8)
    const items: ChItem[] = []
    for (let i = 0; i < 8; i++) items.push(item('', i === trackerPos, i === trackerPos ? 7 : i % 7))
    return {
      ...base,
      kind,
      prompt: txt('TAP THE HIDDEN TRACKER hiding among the loot'),
      items: shuffled(items),
      need: 1,
      maxWrong: 1,
      time: 11,
      timeMax: 11,
    }
  }
  if (kind === 'password') {
    const ds = pick(PASSWORD_SETS)
    const items = shuffled([...ds.strong.map((t) => item(t, true)), ...ds.weak.map((t) => item(t, false))])
    return {
      ...base,
      kind,
      prompt: txt('TAP ALL 3 STRONG passwords (mix of cases, numbers, symbols)'),
      items,
      need: 3,
      maxWrong: 1,
      time: 15,
      timeMax: 15,
    }
  }
  if (kind === 'pii') {
    const ds = pick(PII_SETS)
    const items = shuffled([...ds.priv.map((t) => item(t, true)), ...ds.pub.map((t) => item(t, false))])
    return {
      ...base,
      kind,
      prompt: txt('TAP ALL 3 you would NEVER share with a stranger'),
      items,
      need: 3,
      maxWrong: 1,
      time: 15,
      timeMax: 15,
    }
  }
  const r = pick(RIDDLES)
  return {
    ...base,
    kind,
    prompt: txt('SOLVE THE RIDDLE'),
    riddle: r.q,
    items: shuffled([item(r.a[0], true), item(r.a[1], false), item(r.a[2], false)]),
    need: 1,
    maxWrong: 1,
    time: 20,
    timeMax: 20,
  }
}

// Awareness question bank — used when a threat CATCHES you:
// answer the question to escape unharmed.
export interface ScnQuestion {
  /** stable key so the game can remember what THIS player got wrong */
  id: string
  q: string
  topic: string
  /** which threat(s) should ask this — a catch teaches its own lesson */
  cats: ScnCat[]
  options: string[]
  correct: number
  why: string
}

export const QUESTIONS: ScnQuestion[] = [
  {
    id: 'stranger-gift',
    cats: ['privacy', 'phish'],
    q: txt('A "friend" you met in a game asks for your home address to "send a gift." What do you do?'),
    topic: txt('Stranger danger & PII'),
    options: [txt('Share it — it is a gift'), txt('Never share it, block & tell a parent'), txt('Share only your school name')],
    correct: 1,
    why: txt('Strangers online can be anyone. Your address is a key to your door — never a gift.'),
  },
  {
    id: 'urgent-email',
    cats: ['phish', 'auth'],
    q: txt('An email screams: "URGENT! Your account is deleted in 1 hour! CLICK NOW." Best move?'),
    topic: txt('Phishing & urgency traps'),
    options: [txt('Click fast before it is too late'), txt('Do not click — close it and report it'), txt('Re-type your password to "prove" you exist')],
    correct: 1,
    why: txt('Urgency is a trap. Real services never threaten you in an hour.'),
  },
  {
    id: 'password-popup',
    cats: ['phish', 'auth'],
    q: txt('A popup sticker offers +1000 coins if you type your password into it. That is…'),
    topic: txt('Password harvesting'),
    options: [txt('A real bonus — type it!'), txt('A phishing trick — never type it'), txt('A school project, it is fine')],
    correct: 1,
    why: txt('Free prizes want your password. No real game ever asks for one.'),
  },
  {
    id: 'bully-upstand',
    cats: ['bully'],
    q: txt('A classmate is bullied in the group chat. The strongest response is to…'),
    topic: txt('Cyberbullying & upstanding'),
    options: [txt('Add an even worse insult'), txt('Report & block the bully, support the friend'), txt('Leave the group forever')],
    correct: 1,
    why: txt('Upstanders stop bullying: report the behavior, support the person, tell an adult.'),
  },
  {
    id: 'password-strong',
    cats: ['auth'],
    q: txt('Which password is the strongest?'),
    topic: txt('Password strength'),
    options: ['123456', 'mybirthday2014', txt('Xk9$Mn7!Pqz')],
    correct: 2,
    why: txt('Long + mixed characters + nothing personal = very hard to guess.'),
  },
  {
    id: 'public-wifi',
    cats: ['network'],
    q: txt('You want to log in while on mall public Wi-Fi. What do you do?'),
    topic: txt('Public networks'),
    options: [txt('Log in normally, it is faster'), txt('Use a VPN or wait for home Wi-Fi'), txt('Log in twice to be extra safe')],
    correct: 1,
    why: txt('Open networks let others read your traffic. VPN or wait.'),
  },
  {
    id: 'blackmail',
    cats: ['privacy', 'bully'],
    q: txt('A stranger DMs: "Send a selfie or I will tell your friends." You should…'),
    topic: txt('Blackmail & self-harm traps'),
    options: [txt('Send it to keep the peace'), txt('Block, report, and tell a trusted adult'), txt('Ignore it and never tell anyone')],
    correct: 1,
    why: txt('That is blackmail. Never send — block, report, and tell an adult. Hiding makes it grow.'),
  },
  {
    id: 'photo-clues',
    cats: ['privacy', 'biometric'],
    q: txt('Before posting a photo from your bedroom, what should you check?'),
    topic: txt('Photos & location clues'),
    options: [txt('The lighting'), txt('That no window, street sign or address is visible'), txt('The camera flash')],
    correct: 1,
    why: txt('Photos hide location clues — and metadata — about exactly where you live.'),
  },
  {
    id: 'app-permissions',
    cats: ['biometric', 'privacy'],
    q: txt('A new app wants camera, microphone AND location permission, but you only wanted filters. You…'),
    topic: txt('App permissions'),
    options: [txt('Allow everything to be safe'), txt('Deny what it does not need'), txt('Allow for 1 hour only')],
    correct: 1,
    why: txt('Give apps only the permissions they truly need. The rest is listening.'),
  },
  {
    id: 'password-share',
    cats: ['auth'],
    q: txt('Your friend whispers: "Lend me your password just this once." You say…'),
    topic: txt('Password sharing'),
    options: [txt('Sure — friends share'), txt('No — passwords are personal'), txt('Only if you share yours first')],
    correct: 1,
    why: txt('Shared means lost. "Just this once" is how accounts get taken.'),
  },
  {
    id: 'verify-stranger',
    cats: ['privacy'],
    q: txt('A profile with no photo and the name "Xx_Cool_2014" sends you a friend request. Best move?'),
    topic: txt('Verifying strangers'),
    options: [txt('Accept — more friends!'), txt('Keep it private until you know who it is'), txt('Share your phone number to prove trust')],
    correct: 1,
    why: txt('Verify before you trust. Real people verify themselves too.'),
  },
  {
    id: 'fake-badge',
    cats: ['phish'],
    q: txt('A "verified badge" sticker in chat says: "Tap here to claim 500 gems!" You…'),
    topic: txt('Fake badges & lures'),
    options: [txt('Tap it — it is verified!'), txt('Never tap; badges in chat are easy to fake'), txt('Tap it slowly and carefully')],
    correct: 1,
    why: txt('Badges inside chats are drawn pixels, not proof. Lures always move fast.'),
  },
]

/**
 * Per-player memory of the awareness bank: how often a question was asked and
 * how often it was FAILED. Fed by the engine, seeded from the save file, so the
 * game keeps drilling the judgement calls the player actually struggles with.
 */
export interface QuestionProgress {
  seen: Record<string, number>
  fail: Record<string, number>
  last?: string
}
export const newQuestionProgress = (): QuestionProgress => ({ seen: {}, fail: {} })
export const markQuestionAsked = (p: QuestionProgress, id: string) => {
  p.seen[id] = (p.seen[id] || 0) + 1
  p.last = id
}
export const markQuestionResult = (p: QuestionProgress, id: string, ok: boolean) => {
  if (!ok) p.fail[id] = (p.fail[id] || 0) + 1
  else if (p.fail[id]) p.fail[id] = Math.max(0, p.fail[id] - 1) // earned it: back off
}

/**
 * Pick the question that teaches the most right now, instead of rolling a
 * uniform die over 12 items (which reused the same question and ignored which
 * threat just caught you). `cat` = the threat that triggered this catch.
 *
 * `pool` is Classroom Mode: a teacher's pack either joins the bank (blend) or
 * replaces it (only). A pool with nothing in it falls back to the bank, so a
 * catch can never open a card with no question on it.
 */
export function buildQuestion(
  cat: ScnCat | null = null,
  prog: QuestionProgress = newQuestionProgress(),
  pool: ScnQuestion[] | null = null
): { ch: Challenge; topic: string; why: string; id: string } {
  const bank = pool && pool.length ? pool : QUESTIONS
  let best: ScnQuestion | null = null
  let bestScore = -Infinity
  for (const q of bank) {
    let score = Math.random() * 0.9 // keep it from feeling scripted
    if (cat && q.cats.includes(cat)) score += 6 // the lesson matches the threat
    score += (prog.fail[q.id] || 0) * 3.5 // wrong before → ask again sooner
    score -= (prog.seen[q.id] || 0) * 1.7 // fresh questions are worth more
    if (prog.last === q.id) score -= 5 // never back-to-back
    if (score > bestScore) {
      bestScore = score
      best = q
    }
  }
  const q = best ?? bank[Math.floor(Math.random() * bank.length)]
  // banks may offer 3 or 4 choices, so the card is built from the question itself
  const idxs = q.options.map((_, i) => i)
  for (let i = idxs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[idxs[i], idxs[j]] = [idxs[j], idxs[i]]
  }
  const ch: Challenge = {
    kind: 'question',
    prompt: txt('ANSWER TO ESCAPE!'),
    riddle: q.q,
    items: idxs.map((i) => ({ text: q.options[i], icon: -1, correct: i === q.correct, picked: false, wrong: false })),
    need: 1,
    maxWrong: 1,
    time: 20,
    timeMax: 20,
    pickedCount: 0,
    wrongCount: 0,
  }
  return { ch, topic: q.topic, why: q.why, id: q.id }
}
