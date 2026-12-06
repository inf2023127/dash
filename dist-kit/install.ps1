# Data-Dash one-shot installer (Windows).
# Paste this whole file into PowerShell, or save it as install.ps1 and run:
#   powershell -ExecutionPolicy Bypass -File .\install.ps1
#
# Fetches the source branch, installs the build tools, runs the tests and builds the
# single-file game. No git needed; needs Node 20.19+ / 22.12+ (https://nodejs.org).
[CmdletBinding()]
param([string]$Target = 'Data-Dash')

$ErrorActionPreference = 'Stop'
$Branch = 'arena/fabcda7a-dash'
$Url = "https://codeload.github.com/inf2023127/dash/tar.gz/refs/heads/$Branch"

function Say($m) { Write-Host "`n$m" -ForegroundColor Cyan }
function Die($m) {
    Write-Host "`n[x] $m" -ForegroundColor Red
    exit 1
}

Say 'Data-Dash installer'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Die 'Node.js is not installed. Get 22 LTS from https://nodejs.org, then run this again.'
}
$nodeVersion = (& node --version).Trim()
Say "node $nodeVersion"

# Vite 7 needs ^20.19 or >=22.12. Check up front instead of failing inside npm ci.
& node -e "const v=process.versions.node.split('.').map(Number);process.exit(((v[0]===20&&v[1]>=19)||v[0]>=22&&(v[0]>22||v[1]>=12)||v[0]===21)?0:1)"
if ($LASTEXITCODE -ne 0) {
    Die "Node $nodeVersion is too old: the build tools need 20.19+ or 22.12+.
If you only want to play, download Data-Dash.html instead - it needs no Node at all."
}

$Target = if ([System.IO.Path]::IsPathRooted($Target)) { $Target } else { Join-Path (Get-Location).Path $Target }
if (Test-Path -LiteralPath $Target) {
    if (@(Get-ChildItem -LiteralPath $Target -Force).Count -gt 0) {
        Die "'$Target' already exists and is not empty. Move it, or pass another folder: .\install.ps1 -Target MyFolder"
    }
}

Say "downloading $Url"
New-Item -ItemType Directory -Path $Target -Force | Out-Null
$tempTar = Join-Path ([System.IO.Path]::GetTempPath()) ("datadash-{0}.tar.gz" -f ([guid]::NewGuid().ToString('N')))
try {
    # -UseBasicParsing keeps this working on Windows PowerShell 5.1 without IE first-run setup.
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -Uri $Url -OutFile $tempTar -UseBasicParsing
    Say "extracting (tar ships with Windows 10 1803+)"
    if (-not (Get-Command tar -ErrorAction SilentlyContinue)) {
        Die 'tar is missing. Use the kit zip + Start (Windows).bat instead, or update Windows 10/11.'
    }
    # Argument array rather than a command line: PowerShell builds the native command
    # as separate arguments this way, so a target path containing spaces cannot be split.
    $tarArgs = @('-xzf', $tempTar, '--strip-components=1', '-C', $Target)
    & tar $tarArgs
    if ($LASTEXITCODE -ne 0) { Die 'extraction failed.' }
}
finally {
    if (Test-Path -LiteralPath $tempTar) { Remove-Item -LiteralPath $tempTar -Force }
}
if (-not (Test-Path -LiteralPath (Join-Path $Target 'package.json'))) {
    Die 'the archive did not contain the project (no package.json).'
}
Say ("fetched {0} files into {1}" -f (@(Get-ChildItem -LiteralPath $Target -Recurse -File).Count), $Target)

Push-Location $Target
try {
    Say 'installing build tools (npm ci)'
    & npm ci --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { Die 'npm ci failed.' }

    Say 'running the test suite'
    & npm test
    if ($LASTEXITCODE -ne 0) { Die 'the test suite failed - stopping rather than shipping a suspect build.' }

    Say 'building the single-file game'
    & npm run build
    if ($LASTEXITCODE -ne 0) { Die 'the build failed.' }
}
finally { Pop-Location }

Say 'done'
Write-Host "Play:     open $Target\dist\index.html in a browser (double-click it)"
Write-Host 'Develop:  npm run dev    then open http://localhost:5173'
