# Downloads

Two bundles, both built from commit `ce6cafb` on branch `arena/fabcda7a-dash`.
They are generated artefacts: each is ignored by git and rebuilt by `npm run dist`.

| File | Size | What it is |
|---|---|---|
| `Data-Dash-kit.zip` | ~393 kB | The classroom kit. `Data-Dash.html` (the whole game, one file), a `READ-ME-FIRST.txt`, and `source/` with the full project inside. |
| `Data-Dash-source.zip` | ~218 kB | Just the source tree — for a developer who already knows what to do with it. |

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

## Rebuilding

```sh
npm ci && npm run build && npm run dist
```

`npm run dist` re-copies `dist/index.html`, re-exports the source via
`git archive HEAD` (so only tracked files, never stray local files), and re-zips both.

## Known limits (deliberate, documented in the README)

* **Google Fonts** is the only network call. Offline the game falls back to system
  fonts and plays identically.
* **Progress is per browser origin**, in `localStorage`. Opening the `.html` directly
  puts every `file://` page in one bucket, which is why the launchers exist; per-class
  progress survives best served over `http://`.
* Nothing is uploaded, and there is no telemetry or network code in the game itself.
