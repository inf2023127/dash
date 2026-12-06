#!/usr/bin/env node
// Serve the download page on 5180 with the headers a browser needs to actually SAVE
// the files instead of trying to display them.
//
//   npm run downloads          (or: node scripts/downloads.mjs [port])
//
// Two things python's http.server cannot do and this does:
//   * Content-Disposition: attachment, so clicking a link downloads rather than
//     rendering Data-Dash.html in the tab (and the .ps1 no longer opens as text);
//   * Range requests, so a dropped connection on a slow school network can resume
//     instead of restarting a 550 kB transfer from zero.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..', 'dl')
const port = Number(process.argv[2] || process.env.PORT || 5180)

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
  '.ps1': 'text/plain; charset=utf-8',
  '.sh': 'text/x-shellscript; charset=utf-8',
  '.bat': 'application/x-msdos-program',
  '.command': 'application/octet-stream',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
}
// Served inline (the page itself, and the game for the "play here" link); everything
// else is offered as a download.
const INLINE = new Set(['index.html', 'Data-Dash.html', 'READ-ME-FIRST.txt', 'SHA256SUMS.txt'])

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  let rel = decodeURIComponent(url.pathname)
  if (rel === '/' || rel === '') rel = '/index.html'
  const file = path.resolve(root, '.' + rel)
  // Never serve outside dl/.
  if (!file.startsWith(root + path.sep) && file !== root) {
    res.writeHead(403, { 'content-type': 'text/plain' })
    res.end('403')
    return
  }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('404 - not found: ' + rel)
      return
    }
    const name = path.basename(file)
    const ext = path.extname(file).toLowerCase()
    const headers = {
      'content-type': TYPES[ext] || 'application/octet-stream',
      'accept-ranges': 'bytes',
      'cache-control': 'no-cache',
    }
    if (!INLINE.has(name) && name !== 'Data-Dash.html') {
      headers['content-disposition'] = `attachment; filename="${name}"`
    }
    // Range support: browsers use it for resuming and for large-file previews.
    const range = req.headers.range
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range)
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0
        const end = m[2] ? parseInt(m[2], 10) : stat.size - 1
        if (start >= stat.size || end >= stat.size || start > end) {
          res.writeHead(416, { 'content-range': `bytes */${stat.size}` })
          res.end()
          return
        }
        res.writeHead(206, {
          ...headers,
          'content-range': `bytes ${start}-${end}/${stat.size}`,
          'content-length': end - start + 1,
        })
        fs.createReadStream(file, { start, end }).pipe(res)
        return
      }
    }
    res.writeHead(200, { ...headers, 'content-length': stat.size })
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    fs.createReadStream(file).pipe(res)
  })
})

if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error(`✗ ${root}/index.html is missing — run \`npm run dist\` first`)
  process.exit(1)
}
server.listen(port, '0.0.0.0', () => {
  console.log(`Downloads: http://localhost:${port}/  (serving ${root})`)
})
