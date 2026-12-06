#!/bin/sh
# Data-Dash one-shot installer. Paste this whole file into a terminal, or run:
#   sh install.sh [target-folder]
#
# Fetches the source branch, installs the build tools, runs the tests and builds the
# single-file game. No git needed; needs curl (or wget) and Node 20.19+/22.12+.
set -eu

BRANCH="arena/fabcda7a-dash"
URL="https://codeload.github.com/inf2023127/dash/tar.gz/refs/heads/$BRANCH"
TARGET="${1:-Data-Dash}"

say() { printf '\n\033[36m%s\033[0m\n' "$*"; }
die() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

say "Data-Dash installer"
command -v node >/dev/null 2>&1 || die "Node.js is not installed. Get 22 LTS from https://nodejs.org, then run this again."
NODE_VERSION="$(node --version)"
say "node $NODE_VERSION"

# Vite 7 needs Node ^20.19 or >=22.12. Check rather than fail halfway through npm ci.
node -e '
const v = process.versions.node.split(".").map(Number)
const ok = (v[0] === 20 && v[1] >= 19) || v[0] === 21 || v[0] >= 22 && (v[0] > 22 || v[1] >= 12)
process.exit(ok ? 0 : 1)
' || die "Node $NODE_VERSION is too old: this project's build tools need 20.19+ or 22.12+.
The game itself is tiny - if you only want to play, download Data-Dash.html instead."

[ -e "$TARGET" ] && die "'$TARGET' already exists. Move it, or pass another folder: sh install.sh MyFolder"

say "downloading $URL"
if command -v curl >/dev/null 2>&1; then
  curl -fsSL --retry 3 "$URL" | tar xz --strip-components=1 -C "$(mkdir -p "$TARGET" && echo "$TARGET")" \
    || die "download or extraction failed. Check the network, then retry."
elif command -v wget >/dev/null 2>&1; then
  mkdir -p "$TARGET"
  wget -qO- "$URL" | tar xz --strip-components=1 -C "$TARGET" || die "download or extraction failed."
else
  die "neither curl nor wget found. Install one, or download the source zip with a browser."
fi
[ -f "$TARGET/package.json" ] || die "the archive did not contain the project (no package.json)."
say "fetched $(find "$TARGET" -type f | wc -l | tr -d ' ') files into $TARGET/"

cd "$TARGET"
say "installing build tools (npm ci)"
npm ci --no-audit --no-fund || die "npm ci failed."

say "running the test suite"
npm test || die "the test suite failed - the build would be suspect, so stopping."

say "building the single-file game"
npm run build || die "the build failed."

say "done"
printf 'Play:      open %s/dist/index.html in a browser (double-click it)\n' "$PWD"
printf 'Develop:   npm run dev   then open http://localhost:5173\n'
