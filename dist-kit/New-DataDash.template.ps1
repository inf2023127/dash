<#
.SYNOPSIS
    Recreates the complete Data-Dash project on this machine, with no manual steps.

.DESCRIPTION
    Writes every file the game needs - the one-file playable build, the README, the
    launchers, and the full React/TypeScript source tree - then checks each file's
    SHA256 against the manifest embedded below, so a truncated or corrupted download
    cannot quietly produce half a project.

    Two things this does that a zip from a browser cannot:
      * it does not need network access: the whole project travels inside this file;
      * it says what it did - file count, byte total, and any mismatch - instead of
        leaving you to work out whether the extraction worked.

    Requires Windows PowerShell 5.1 or PowerShell 7+ (both already present on
    Windows 10/11). Node.js is only needed for -Mode Build.

.PARAMETER Target
    Folder to create. Defaults to .\Data-Dash next to wherever you run this.

.PARAMETER Mode
    Kit    (default) write the files from the payload embedded in this script.
    Source          clone the git repository instead - needs git and internet.
    Build           Kit, then npm ci + npm test + npm run build - needs Node 20.19+.

.PARAMETER Serve
    After writing the files, serve the folder over HTTP and open the browser.
    Use this for classroom work: served over http:// the game's saved progress is
    kept separate from other pages opened from disk.

.PARAMETER Port
    Port for -Serve. Default 8000.

.PARAMETER List
    Show what would be created, then exit without writing anything.

.PARAMETER Force
    Write into a non-empty target folder. Without it, an existing non-empty folder
    is left untouched rather than half overwritten.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\New-DataDash.ps1

.EXAMPLE
    .\New-DataDash.ps1 -Target 'D:\Class\Data-Dash' -Serve

.NOTES
    Built from Data-Dash commit __COMMIT__.
    If Windows blocks the script ("...is not digitally signed"), either run it with
    -ExecutionPolicy Bypass (as in the example above) or: Unblock-File .\New-DataDash.ps1
#>
[CmdletBinding()]
param(
    [string]$Target = (Join-Path (Get-Location).Path 'Data-Dash'),
    [ValidateSet('Kit', 'Source', 'Build')]
    [string]$Mode = 'Kit',
    [switch]$Serve,
    [int]$Port = 8000,
    [switch]$List,
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$RepoUrl = 'https://github.com/inf2023127/dash.git'
$RepoBranch = 'arena/fabcda7a-dash'
$ZipSha256 = '__ZIP_SHA__'
$Inner = '__INNER_DIR__'   # folder name produced by expanding the payload

# ---------------------------------------------------------------- file manifest
# Every file the kit contains, with the SHA256 it must have. Generated, not typed;
# the single placeholder entry below becomes one line per file when this script is built.
$Manifest = [ordered]@{
    '__ENTRY__' = '__SHA256__'
}

# ---------------------------------------------------------------- the payload
# The complete project, base64 of the kit zip. Single-quoted here-string: no
# interpolation, so the base64 is safe. Newlines are stripped before decoding.
$Payload = @'
__PAYLOAD__
'@

# ---------------------------------------------------------------- small helpers
function Write-Step($msg) { Write-Host "  $msg" }
function Write-Ok($msg)   { Write-Host "[ok] $msg" -ForegroundColor Green }
function Write-Warn($msg) { Write-Host "[!] $msg" -ForegroundColor Yellow }
function Stop-WithError($msg) {
    Write-Host "[x] $msg" -ForegroundColor Red
    exit 1
}
function Format-Size($bytes) {
    if ($bytes -ge 1048576) { return '{0:N1} MB' -f ($bytes / 1048576) }
    if ($bytes -ge 1024) { return '{0:N0} kB' -f ($bytes / 1024) }
    return "$bytes B"
}
function Get-FullPath($p) {
    # Resolve without requiring the path to exist (PS 5.1 has no -IsValid on Resolve-Path).
    if ([System.IO.Path]::IsPathRooted($p)) { return [System.IO.Path]::GetFullPath($p) }
    return [System.IO.Path]::GetFullPath((Join-Path (Get-Location).Path $p))
}
function Test-HasCommand($name) {
    return [bool](Get-Command $name -ErrorAction SilentlyContinue)
}
function Get-HostNodeVersion {
    if (-not (Test-HasCommand 'node')) { return $null }
    try { return (& node --version).Trim() } catch { return $null }
}
function Assert-NodeVersion {
    $v = Get-HostNodeVersion
    if (-not $v) { return $false }
    # Vite 7 wants ^20.19.0 || >=22.12.0. Compare loosely: major, then major.minor.
    $n = $v.TrimStart('v').Split('.')
    $major = [int]$n[0]; $minor = [int]$n[1]
    if ($major -lt 20) { return $false }
    if ($major -eq 20 -and $minor -lt 19) { return $false }
    if ($major -eq 21) { return $false }
    if ($major -eq 22 -and $minor -lt 12) { return $false }
    return $true
}

Write-Host ''
Write-Host 'Data-Dash - Cyber Safety Arcade' -ForegroundColor Cyan
Write-Host '================================' -ForegroundColor Cyan
Write-Host ''

if ($List) {
    Write-Host "This script writes $($Manifest.Count) files:" -ForegroundColor Cyan
    $total = 0
    foreach ($rel in $Manifest.Keys) {
        Write-Host ("  {0,-52} {1}" -f $rel, $Manifest[$rel].Substring(0, 12))
    }
    Write-Host ''
    Write-Host "Run it without -List to create them in: $(Get-FullPath $Target)"
    exit 0
}

# ---------------------------------------------------------------- target checks
$Target = Get-FullPath $Target
$targetExists = Test-Path -LiteralPath $Target
if ($targetExists) {
    $existing = @(Get-ChildItem -LiteralPath $Target -Force)
    if ($existing.Count -gt 0 -and -not $Force) {
        Stop-WithError ("'{0}' already exists and is not empty. Pass -Force to write into it anyway, or pick another -Target." -f $Target)
    }
}
Write-Step "target folder: $Target"

# ---------------------------------------------------------------- mode: Source
if ($Mode -eq 'Source') {
    if (-not (Test-HasCommand 'git')) {
        Stop-WithError 'git is not on PATH. Use the default -Mode Kit (no tools needed), or install git from https://git-scm.com.'
    }
    if ($targetExists -and @(Get-ChildItem -LiteralPath $Target -Force).Count -gt 0) {
        Remove-Item -LiteralPath $Target -Recurse -Force
    }
    Write-Step "cloning branch $RepoBranch ..."
    & git clone --branch $RepoBranch --single-branch $RepoUrl $Target
    if ($LASTEXITCODE -ne 0) { Stop-WithError 'git clone failed. Check the network connection, or use -Mode Kit which needs no network.' }
    Write-Ok "cloned into $Target"
    if (Test-HasCommand 'npm') {
        Write-Step 'installing build tools (npm ci) ...'
        Push-Location $Target
        try { & npm ci --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { Write-Warn 'npm ci failed - the source is still complete.' } }
        finally { Pop-Location }
    }
    Write-Host ''
    Write-Host "Next:  cd '$Target'; npm run dev    (then open http://localhost:5173)" -ForegroundColor Cyan
    exit 0
}

# ---------------------------------------------------------------- write from payload
Write-Step "decoding the embedded project ($(Format-Size ($Payload.Length * 0.75))) ..."
$bytes = [Convert]::FromBase64String(($Payload -replace '\s', ''))
$tempZip = Join-Path ([System.IO.Path]::GetTempPath()) ("datadash-{0}.zip" -f ([guid]::NewGuid().ToString('N')))
try {
    [System.IO.File]::WriteAllBytes($tempZip, $bytes)

    # Integrity first: a corrupted transfer must fail here, not halfway through an
    # extraction that leaves a project which almost builds.
    $actual = (Get-FileHash -LiteralPath $tempZip -Algorithm SHA256).Hash.ToLower()
    if ($actual -ne $ZipSha256) {
        Stop-WithError "the embedded payload is corrupt (SHA256 $actual, expected $ZipSha256). Download the script again."
    }
    Write-Ok "payload verified ($(Format-Size $bytes.Length), sha256 $($ZipSha256.Substring(0, 12))...)"

    Write-Step 'expanding files ...'
    if ($targetExists) {
        Get-ChildItem -LiteralPath $Target -Force | Remove-Item -Recurse -Force
    }
    New-Item -ItemType Directory -Path $Target -Force | Out-Null
    Expand-Archive -LiteralPath $tempZip -DestinationPath $Target -Force
}
finally {
    if (Test-Path -LiteralPath $tempZip) { Remove-Item -LiteralPath $tempZip -Force }
}

# Some zips wrap everything in a single folder; move it up if so.
$innerPath = Join-Path $Target $Inner
if ((Test-Path -LiteralPath $innerPath) -and -not (Test-Path -LiteralPath (Join-Path $Target 'source'))) {
    Get-ChildItem -LiteralPath $innerPath -Force | Move-Item -Destination $Target -Force
    Remove-Item -LiteralPath $innerPath -Recurse -Force
}

# ---------------------------------------------------------------- verify
Write-Step 'verifying every file against the manifest ...'
$missing = @(); $wrong = @()
foreach ($rel in $Manifest.Keys) {
    $full = Join-Path $Target $rel
    if (-not (Test-Path -LiteralPath $full)) { $missing += $rel; continue }
    $hash = (Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash.ToLower()
    if ($hash -ne $Manifest[$rel]) { $wrong += $rel }
}
if ($missing.Count -gt 0) { Stop-WithError ("{0} file(s) missing after extraction: {1}" -f $missing.Count, ($missing -join ', ')) }
if ($wrong.Count -gt 0)   { Stop-WithError ("{0} file(s) do not match the manifest: {1}" -f $wrong.Count, ($wrong -join ', ')) }
$totalBytes = 0
foreach ($rel in $Manifest.Keys) {
    try { $totalBytes += (Get-Item -LiteralPath (Join-Path $Target $rel)).Length } catch { }
}
Write-Ok ("{0} files verified, {1} of project" -f $Manifest.Count, (Format-Size $totalBytes))

# The launcher only needs its execute bit off Windows; harmless if chmod is absent.
if (Test-HasCommand 'chmod') {
    $cmd = Join-Path $Target 'Start (Mac-Linux).command'
    if (Test-Path -LiteralPath $cmd) { & chmod +x $cmd 2>$null }
}

# ---------------------------------------------------------------- optional build
if ($Mode -eq 'Build') {
    if (-not (Test-HasCommand 'npm')) {
        Stop-WithError 'Node.js/npm is not on PATH. Install Node 20.19+ (or 22.12+) from https://nodejs.org, then rerun with -Mode Build. The files written above are already complete and playable.'
    }
    $nodeVersion = Get-HostNodeVersion
    if (-not (Assert-NodeVersion)) {
        Stop-WithError "Node $nodeVersion is too old for this project's build tools (Vite 7 needs 20.19+ or 22.12+). The game itself is already written and playable; upgrade Node to rebuild it."
    }
    Write-Step "node $nodeVersion - installing build tools ..."
    Push-Location (Join-Path $Target 'source')
    try {
        & npm ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { Stop-WithError 'npm ci failed.' }
        Write-Step 'running the test suite ...'
        & npm test
        if ($LASTEXITCODE -ne 0) { Stop-WithError 'the test suite failed.' }
        Write-Step 'building the single-file game ...'
        & npm run build
        if ($LASTEXITCODE -ne 0) { Stop-WithError 'npm run build failed.' }
    }
    finally { Pop-Location }
    Write-Ok 'rebuilt from source: source\dist\index.html'
}

# ---------------------------------------------------------------- summary
Write-Host ''
Write-Host 'Done. Files are here:' -ForegroundColor Cyan
Write-Host "  $Target"
Write-Host ''
Write-Host '  Data-Dash.html              play the game - double-click it'
Write-Host '  READ-ME-FIRST.txt           how to play, deploy and rebuild'
Write-Host '  Start (Windows).bat         serves the game at http://localhost:8000'
Write-Host '  source\                     the full project (npm ci, npm run dev)'
Write-Host ''

# ---------------------------------------------------------------- optional serve
function Start-StaticServer {
    param([string]$Root, [int]$ListenPort)
    $types = @{
        '.html' = 'text/html; charset=utf-8'; '.htm' = 'text/html; charset=utf-8'
        '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
        '.json' = 'application/json; charset=utf-8'; '.txt' = 'text/plain; charset=utf-8'
        '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'
        '.ico' = 'image/x-icon'; '.zip' = 'application/zip'; '.map' = 'application/json'
    }
    $prefix = "http://localhost:$ListenPort/"
    $listener = New-Object System.Net.HttpListener
    $listener.Prefixes.Add($prefix)
    try {
        $listener.Start()
    }
    catch {
        Write-Warn "could not open $prefix ($($_.Exception.Message))."
        if (Test-HasCommand 'python3') { Write-Step 'falling back to python3 -m http.server'; & python3 -m http.server $ListenPort --directory $Root; return }
        if (Test-HasCommand 'python')  { Write-Step 'falling back to python -m http.server';  & python -m http.server $ListenPort --directory $Root; return }
        Stop-WithError 'no HTTP server available. Open Data-Dash.html directly instead.'
    }
    Write-Ok "serving $Root at $prefix  (Ctrl-C to stop)"
    try { Start-Process $prefix | Out-Null } catch { Write-Step "open $prefix in a browser" }
    while ($listener.IsListening) {
        try { $ctx = $listener.GetContext() } catch { break }
        $res = $ctx.Response
        try {
            $relative = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
            if ($relative -eq '/' -or $relative -eq '') { $relative = '/Data-Dash.html' }
            $candidate = [System.IO.Path]::GetFullPath((Join-Path $Root $relative.TrimStart('/')))
            # Refuse anything that escapes the served folder.
            if (-not $candidate.StartsWith([System.IO.Path]::GetFullPath($Root))) {
                $res.StatusCode = 403
            }
            elseif (Test-Path -LiteralPath $candidate -PathType Container) {
                $index = Join-Path $candidate 'index.html'
                if (Test-Path -LiteralPath $index) { $candidate = $index } else { $res.StatusCode = 404 }
            }
            if ($res.StatusCode -eq 200 -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
                $ext = [System.IO.Path]::GetExtension($candidate).ToLower()
                $res.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
                $data = [System.IO.File]::ReadAllBytes($candidate)
                $res.ContentLength64 = $data.Length
                $res.OutputStream.Write($data, 0, $data.Length)
            }
            elseif ($res.StatusCode -eq 200) {
                $res.StatusCode = 404
            }
            if ($res.StatusCode -ne 200) {
                $msg = [Text.Encoding]::UTF8.GetBytes("404 - not found: $relative")
                $res.ContentType = 'text/plain; charset=utf-8'
                $res.ContentLength64 = $msg.Length
                $res.OutputStream.Write($msg, 0, $msg.Length)
            }
        }
        catch {
            try { $res.StatusCode = 500 } catch { }
        }
        finally {
            try { $res.OutputStream.Close(); $res.Close() } catch { }
        }
    }
    $listener.Stop()
}

if ($Serve) {
    Write-Host 'Starting the local server ...' -ForegroundColor Cyan
    Start-StaticServer -Root $Target -ListenPort $Port
}
