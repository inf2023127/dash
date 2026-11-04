// Validates Data-Dash mazes: row integrity, player reachability of every
// pellet/special, ghost reachability of every spawn, zone sanity.
import { build } from 'esbuild'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
await build({
  entryPoints: ['src/game/levels.ts'],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: 'scripts/.levels.cjs',
})
const L = require('./.levels.cjs')
let bad = false
const fail = (m) => {
  bad = true
  console.error('  ✗ ' + m)
}
const ok = (m) => console.log('  ✓ ' + m)

for (const def of L.LEVELS) {
  console.log(`\n=== Level ${def.id}: ${def.name} (${def.cols}x${def.rows}) ===`)
  const b = L.buildLevel(def)
  const COLS = def.cols
  const ROWS = def.rows
  const n = COLS * ROWS
  const at = (c, r) => r * COLS + c

  const open = (grid) => (c, r) =>
    c >= 0 && c < COLS && r >= 0 && r < ROWS && grid[at(c, r)] === 0

  const bfs = (start, isOpen) => {
    const seen = new Uint8Array(n)
    const q = [at(start[0], start[1])]
    seen[q[0]] = 1
    while (q.length) {
      const i = q.pop()
      const c = i % COLS
      const r = (i / COLS) | 0
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nc = c + dx
        const nr = r + dy
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue
        const j = at(nc, nr)
        if (!seen[j] && isOpen(nc, nr)) {
          seen[j] = 1
          q.push(j)
        }
      }
    }
    return seen
  }

  // borders must be solid for ghosts too
  let borderOpen = 0
  for (let c = 0; c < COLS; c++) {
    if (!b.gwalls[c]) borderOpen++
    if (!b.gwalls[(ROWS - 1) * COLS + c]) borderOpen++
  }
  for (let r = 0; r < ROWS; r++) {
    if (!b.gwalls[r * COLS]) borderOpen++
    if (!b.gwalls[r * COLS + COLS - 1]) borderOpen++
  }
  // a ghost may not wake up on top of the player, or one tile away from them
  let tooClose = def.spawns.filter(([, c, r]) => Math.abs(c - def.player[0]) + Math.abs(r - def.player[1]) < 5)
  if (tooClose.length) fail(`${tooClose.length} ghost spawn(s) within 5 tiles of the player start`)
  else ok('no threat starts within reach of the spawn cell')
  // the public-Wi-Fi pocket is a trap, not a floor covering: inside it the game
  // drops the ghost-wall protection along with your exposure, so it may never be
  // where you start or where you file the report
  {
    const [w0, w1, w2, w3] = def.wifiRect
    const inRect = (c, r) => c >= w0 && c <= w2 && r >= w1 && r <= w3
    if (inRect(def.player[0], def.player[1])) fail('the player starts inside the public Wi-Fi zone')
    const [r0, r1, r2, r3] = def.reportZone
    let overlap = 0
    for (let c = r0; c <= r2; c++) for (let r = r1; r <= r3; r++) if (inRect(c, r)) overlap++
    if (overlap) fail(`${overlap} cell(s) of the report zone sit under the public Wi-Fi`)
    else ok('the Wi-Fi trap covers neither the start nor the report desk')
  }
  if (borderOpen) fail(`${borderOpen} border cells open in ghost grid`)
  else ok('ghost grid sealed at borders')

  const pOpen = open(b.walls)
  if (!pOpen(def.player[0], def.player[1])) fail('player start is inside a wall')
  const reach = bfs(def.player, pOpen)

  let pellets = 0
  let pelletBad = 0
  for (let i = 0; i < n; i++) {
    if (b.pellets[i]) {
      pellets++
      if (!reach[i]) pelletBad++
    }
  }
  ok(`pellet count: ${pellets}`)
  if (pelletBad) fail(`${pelletBad} pellets unreachable by player`)
  else ok('all pellets reachable')

  const specials = [
    ...def.power.map((p) => ['power', p]),
    ...def.pii.map((p) => ['pii', p]),
    ['up', def.entropy.up],
    ['num', def.entropy.num],
    ['spec', def.entropy.spec],
    ['magnet', def.magnet],
    ['filter', def.filter],
    ['bait', def.bait],
    ['vault', def.vault],
    ['looker', def.looker],
    ...def.vpn.map((p) => ['vpn', p]),
    ...def.gateP.map((p) => ['gateP', p]),
    ...def.gateH.map((p) => ['gateH', p]),
    ['doorT', def.doorT],
    ['doorF', def.doorF],
    ['merchant', def.merchant],
  ]
  for (const [kind, [c, r]] of specials) {
    const i = at(c, r)
    if (b.walls[i]) fail(`${kind} at ${c},${r} is inside a wall`)
    else if (!reach[i]) fail(`${kind} at ${c},${r} unreachable by player`)
  }
  ok(`special tiles: ${specials.length} checked`)

  const gOpen = open(b.gwalls)
  const spawns = def.spawns.map((s) => [s[1], s[2]])
  const greach = bfs(spawns[0], gOpen)
  for (const [kind, c, r] of def.spawns) {
    if (!gOpen(c, r)) fail(`ghost ${kind} spawn at ${c},${r} inside ghost wall`)
    else if (!greach[at(c, r)]) fail(`ghost ${kind} spawn at ${c},${r} not in main ghost area`)
  }
  for (const [c, r] of def.patrol) {
    if (!gOpen(c, r)) fail(`patrol point ${c},${r} is a ghost wall`)
    else if (!greach[at(c, r)]) fail(`patrol point ${c},${r} not in main ghost area`)
  }
  ok('ghost spawns & patrol reachable')

  const [zx1, zy1, zx2, zy2] = def.reportZone
  let reportOpen = true
  for (let x = zx1; x <= zx2; x++)
    for (let y = zy1; y <= zy2; y++)
      if (!pOpen(x, y)) reportOpen = false
  if (!reportOpen) fail('report zone contains walls')
  else ok('report zone clear')

  // no two special tiles (or floor actors, or ghost spawns) may share a cell:
  // `setKind` overwrites silently, so an overlap does not fail the build, it just
  // quietly deletes whichever feature was placed second
  const claim = new Map()
  const take = (c, r, who) => {
    const i = at(c, r)
    claim.set(i, [...(claim.get(i) || []), who])
  }
  def.power.forEach(([c, r]) => take(c, r, 'power'))
  def.pii.forEach(([c, r]) => take(c, r, 'pii'))
  def.vpn.forEach(([c, r]) => take(c, r, 'vpn'))
  def.gateP.forEach(([c, r]) => take(c, r, 'gateP'))
  def.gateH.forEach(([c, r]) => take(c, r, 'gateH'))
  take(def.doorT[0], def.doorT[1], 'doorT')
  take(def.doorF[0], def.doorF[1], 'doorF')
  take(def.entropy.up[0], def.entropy.up[1], 'up')
  take(def.entropy.num[0], def.entropy.num[1], 'num')
  take(def.entropy.spec[0], def.entropy.spec[1], 'spec')
  take(def.magnet[0], def.magnet[1], 'magnet')
  take(def.filter[0], def.filter[1], 'filter')
  take(def.bait[0], def.bait[1], 'bait')
  take(def.vault[0], def.vault[1], 'vault')
  take(def.merchant[0], def.merchant[1], 'merchant')
  take(def.looker[0], def.looker[1], 'looker')
  take(def.player[0], def.player[1], 'player')
  def.spawns.forEach(([k, c, r]) => take(c, r, `${k} spawn`))
  {
    const shared = [...claim].filter(([, who]) => who.length > 1)
    if (shared.length)
      fail(shared.map(([i, who]) => `${who.join(' + ')} share cell ${i % COLS},${(i / COLS) | 0}`).join('; '))
    else ok('every special tile, actor and spawn has its own cell')
  }

  // connectivity: all player-open cells should be reachable
  let orphan = 0
  for (let r = 1; r < ROWS - 1; r++)
    for (let c = 1; c < COLS - 1; c++)
      if (b.walls[at(c, r)] === 0 && !reach[at(c, r)]) orphan++
  if (orphan) fail(`${orphan} corridor cells unreachable`)
  else ok('full maze connected for player')
}

// the list *is* the mission count (profiles clamp `unlocked` to LEVELS.length and
// the level cards are keyed by `lv.id`), so the numbering has to be exact
{
  const ids = L.LEVELS.map((d) => d.id)
  const names = L.LEVELS.map((d) => d.name)
  if (ids.some((id, i) => id !== i + 1)) fail(`level ids must run 1..${L.LEVELS.length}, got ${ids.join(',')}`)
  else ok(`level ids run 1..${L.LEVELS.length} (the list is the mission count)`)
  if (new Set(names).size !== names.length) fail('two levels share a name')
  else ok('level names are unique')
  const speeds = L.LEVELS.map((d) => d.ghostSpeed)
  if (speeds.some((v, i) => i && v < speeds[i - 1])) fail(`ghost speed must not drop as missions grow: ${speeds.join(' → ')}`)
  else ok(`threat pace climbs ${speeds.join(' → ')}`)
  const dots = L.LEVELS.map((d) => {
    const bb = L.buildLevel(d)
    let n2 = 0
    for (let i = 0; i < bb.pellets.length; i++) if (bb.pellets[i]) n2++
    return n2
  })
  if (dots.some((v, i) => i && v < dots[i - 1] * 0.95))
    fail(`a mission should not be much shorter than the one before it: ${dots.join(' → ')} dots`)
  else ok(`objective length grows ${dots.join(' → ')} dots`)
}

console.log(bad ? '\nRESULT: FAIL' : '\nRESULT: ALL MAZES OK')
process.exit(bad ? 1 : 0)
