# Downloads

Three artefacts, all built from the committed tree of branch `arena/fabcda7a-dash`
(`npm run dist` records the exact commit inside the PowerShell script's help text).
They are generated artefacts: each is ignored by git and rebuilt by `npm run dist`.

| File | Size | What it is |
|---|---|---|
| `New-DataDash.ps1` | ~552 kB | **Self-extracting.** One PowerShell script that writes every file below, verifies each SHA256, and can serve (`-Serve`) or rebuild (`-Mode Build`) it. No unzip, no network, no git. |
| `Data-Dash-kit.zip` | ~400 kB | The classroom kit. `Data-Dash.html` (the whole game, one file), a `READ-ME-FIRST.txt`, and `source/` with the full project inside. |
| `Data-Dash-source.zip` | ~225 kB | Just the source tree — for a developer who already knows what to do with it. |

## Running it on your own computer

**Play only, no tools at all:** download `Data-Dash.html` and double-click it.

**Paste-able installer** (about 4 kB - safe to paste, unlike a script carrying the whole
payload as base64, which terminals truncate). Both do the same thing: fetch the branch
tarball, check the Node version before starting, `npm ci`, run the full test suite, then
`npm run build` and leave you a playable `dist/index.html`.

macOS / Linux:

```sh
sh install.sh            # or: sh install.sh MyFolder
```

Windows PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

They live in `dist-kit/` in the repo, so `curl -fsSLO <raw github url>` works too, and
the branch tarball they use is
`https://codeload.github.com/inf2023127/dash/tar.gz/refs/heads/arena/fabcda7a-dash`.

Fetch the source only (no install, no git):

```sh
node fetch-datadash.mjs                 # scripts/fetch-datadash.mjs
```

## The PowerShell script

```powershell
# write all files into .\Data-Dash and open the game over http://localhost:8000
powershell -ExecutionPolicy Bypass -File .\New-DataDash.ps1 -Serve

# write the files only (Kit is the default mode)
powershell -ExecutionPolicy Bypass -File .\New-DataDash.ps1 -Target 'D:\Class\Data-Dash'

# see what it would write, then exit
powershell -ExecutionPolicy Bypass -File .\New-DataDash.ps1 -List

# no embedded payload: clone the branch instead (needs git + internet)
.\New-DataDash.ps1 -Mode Source

# write, then npm ci + npm test + npm run build (needs Node 20.19+ / 22.12+)
.\New-DataDash.ps1 -Mode Build
```

It is **generated** from `dist-kit/New-DataDash.template.ps1` by `npm run dist`, which
injects the kit as a base64 payload, a SHA256 of that payload and a SHA256 per file.
The generator refuses to emit a script that still contains a placeholder, that is not
pure ASCII (Windows PowerShell 5.1 would mis-decode non-ASCII without a BOM), or that
does not parse as PowerShell.

## Contents of the kit

```
Data-Dash.html              the entire game: code, styles and art inlined
READ-ME-FIRST.txt           how to play, deploy, and rebuild
Start (Windows).bat         serves the folder at http://localhost:8000 (CRLF line endings)
Start (Mac-Linux).command    same, executable bit set
source/                     React + TypeScript + Vite project, no node_modules
```

## Verified

* `kit/Data-Dash.html` is byte-identical to `dist/index.html`.
* The build has **zero** external asset references — no `/assets/...` URLs, so the
  file works from `file://`, a USB stick, or a web server unchanged.
* Serving the unzipped folder with `python3 -m http.server` returns `200` and the
  right `<title>`, so the launchers do what the README claims.
* `sh -n` parses the shell launcher; the `.bat` is CRLF.
* Both zips pass `unzip -t`.
* `New-DataDash.ps1`: its base64 payload decodes to a zip whose SHA256 equals the
  embedded `$ZipSha256`; its 38 manifest entries match the zip's 38 files with no
  hash mismatch; it parses cleanly with a PowerShell grammar; it is pure ASCII.

## Rebuilding

```sh
npm ci && npm run build && npm run dist
```

`npm run dist` re-copies `dist/index.html`, re-exports the source via
`git archive HEAD` (so only tracked files, never stray local files), re-zips both, and
regenerates `New-DataDash.ps1` from its template.

## Not verified here

There is no PowerShell interpreter in the development sandbox and the pwsh release
download is blocked by the network allowlist, so the script has been checked
**statically** (grammar parse, payload hashes, ASCII, marker hygiene) but never
executed. Anything Windows-specific — `Expand-Archive`, the `HttpListener` used by
`-Serve` — follows documented .NET behaviour and has no runtime proof from this
machine. Run it once with `-Target` pointing at a scratch folder before trusting it
with a class.

## Known limits (deliberate, documented in the README)

* **Google Fonts** is the only network call. Offline the game falls back to system
  fonts and plays identically.
* **Progress is per browser origin**, in `localStorage`. Opening the `.html` directly
  puts every `file://` page in one bucket, which is why the launchers exist; per-class
  progress survives best served over `http://`.
* Nothing is uploaded, and there is no telemetry or network code in the game itself.
