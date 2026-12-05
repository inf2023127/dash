@echo off
REM Serve the game so saved progress and Greek/English persistence work properly.
REM Opening the .html file directly also works, but all file:// pages share one
REM storage bucket, so served over http:// your classroom progress stays separate.
cd /d "%~dp0"
echo Starting Data-Dash on http://localhost:8000  (close this window to stop)
start "" http://localhost:8000/Data-Dash.html
python -m http.server 8000
if errorlevel 1 (
  echo.
  echo Python was not found. You can simply double-click Data-Dash.html instead.
  pause
)
