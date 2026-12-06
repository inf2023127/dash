#!/bin/sh
# Serve the game so saved progress and Greek/English persistence work properly.
# Double-click in Finder, or run: sh "Start (Mac-Linux).command"
cd "$(dirname "$0")" || exit 1
echo "Starting Data-Dash on http://localhost:8000  (Ctrl-C to stop)"
( sleep 1; command -v open >/dev/null && open http://localhost:8000/Data-Dash.html; command -v xdg-open >/dev/null && xdg-open http://localhost:8000/Data-Dash.html ) &
exec python3 -m http.server 8000
