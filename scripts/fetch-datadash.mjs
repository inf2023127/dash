// Run this on any machine with Node 20+ to get the whole Data-Dash project, no git,
// no unzip, no PowerShell. Paste it into a terminal as one line, or save as
// fetch-datadash.mjs and run `node fetch-datadash.mjs`.
//
//   node fetch-datadash.mjs [target-folder]     (default: ./Data-Dash)
//
// It downloads the branch tarball from GitHub and unpacks it itself (gzip + a minimal
// tar reader, no dependencies, no external tar binary), then prints what to do next.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const BRANCH = 'arena/fabcda7a-dash'
const URL = `https://codeload.github.com/inf2023127/dash/tar.gz/refs/heads/${BRANCH}`
const target = path.resolve(process.argv[2] || 'Data-Dash')

console.log(`Downloading ${URL}`)
let res
try {
  res = await fetch(URL)
} catch (err) {
  // Seen behind corporate/VPN TLS interception: "unable to verify the first certificate".
  throw new Error(
    `could not reach ${URL} (${err.cause?.code || err.message}).\n` +
      'If you are behind a proxy that rewrites certificates, try:\n' +
      '  NODE_EXTRA_CA_CERTS=/path/to/proxy-ca.pem node fetch-datadash.mjs\n' +
      'or download the zip with your browser instead:\n' +
      '  https://github.com/inf2023127/dash/releases/download/datadash-kit/Data-Dash-kit.zip',
  )
}
if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`)
const gz = Buffer.from(await res.arrayBuffer())
console.log(`Got ${(gz.length / 1024).toFixed(0)} kB, unpacking into ${target}`)

// Minimal tar reader: 512-byte headers, name at 0..99, size in octal at 124..135,
// typeflag at 156, contents padded to a multiple of 512.
const tar = zlib.gunzipSync(gz)
let offset = 0
let files = 0
// The tarball wraps everything in "dash-<branch>/"; strip that first component.
let prefix = null
while (offset + 512 <= tar.length) {
  const header = tar.subarray(offset, offset + 512)
  if (header.every((b) => b === 0)) break
  const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '')
  const size = parseInt(header.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim() || '0', 8)
  const type = String.fromCharCode(header[156])
  const dataStart = offset + 512
  const data = tar.subarray(dataStart, dataStart + size)
  offset = dataStart + Math.ceil(size / 512) * 512

  const slash = name.indexOf('/')
  if (slash < 0) continue
  if (prefix === null) prefix = name.slice(0, slash)
  let rel = name.slice(slash + 1)
  if (!rel) continue
  const dest = path.join(target, rel)
  if (type === '5') {
    fs.mkdirSync(dest, { recursive: true })
    continue
  }
  if (type !== '0' && type !== '\0' && type !== '') continue
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(dest, data)
  if (rel.replace(/\\/g, '/').endsWith('.command')) fs.chmodSync(dest, 0o755)
  files++
}

console.log(`\nWrote ${files} files to ${target}`)
console.log(`
Next:
  cd ${target}
  npm ci                      install the build tools (once, needs Node 20.19+/22.12+)
  npm run dev                 then open http://localhost:5173
  npm test                    mazes, mechanics, render and i18n checks
  npm run build               rebuilds the one-file game: dist/index.html

This gives you the source project. If you only want to PLAY, you do not need Node at
all: download Data-Dash.html from the release instead and double-click it:
  https://github.com/inf2023127/dash/releases/download/datadash-kit/Data-Dash.html
`)
