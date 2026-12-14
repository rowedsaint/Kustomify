<#
.SYNOPSIS
    Installs (or updates) Kustomify for Spotify on Windows.

.DESCRIPTION
    1. Checks you have the spotify.com version of Spotify (not the Microsoft Store one).
    2. Checks Spicetify is installed (offers to install it if not).
    3. Builds the theme and copies it into Spicetify's Themes folder.
    4. Tells Spicetify to use it and applies it to Spotify.
    5. Optionally keeps Kustomify on after Spotify updates (keeper.ps1).

    Safe to run again at any time, e.g. after editing the code or after
    Spotify has updated itself.

    Run by double-clicking install.bat, or:
        powershell -ExecutionPolicy Bypass -File scripts\install.ps1

    Options (Kustomify-Setup.exe uses these):
        -Yes                Don't ask: install Spicetify if it's missing.
        -AutoReapply on|off Keep Kustomify after Spotify updates, or not.
                            Left out: asks (or, with -Yes, keeps what you had).
        -Wait               After an error, wait for Enter before closing; after
                            success, close by itself after a few seconds.
#>
param(
    [switch]$Yes,
    [ValidateSet("", "on", "off")][string]$AutoReapply = "",
    [switch]$Wait
)

$ErrorActionPreference = "Stop"
$ThemeName = "Kustomify"

function Write-Step($message) { Write-Host ""; Write-Host "==> $message" -ForegroundColor Cyan }
function Write-Ok($message) { Write-Host "    $message" -ForegroundColor Green }
function Wait-ForEnter { if ($Wait) { Write-Host ""; Read-Host "Press Enter to close" | Out-Null } }
function Stop-WithError($message) {
    Write-Host ""
    Write-Host "[!] $message" -ForegroundColor Red
    Wait-ForEnter
    exit 1
}

# Reads "key = value" from Spicetify's config-xpui.ini.
function Get-SpicetifySetting($configPath, $key) {
    if (-not (Test-Path $configPath)) { return $null }
    foreach ($line in Get-Content $configPath) {
        if ($line -match "^\s*$([regex]::Escape($key))\s*=\s*(.*?)\s*$") { return $Matches[1] }
    }
    return $null
}

# ---------------------------------------------------------------------------
# 0. Spicetify refuses to run with administrator rights.
# ---------------------------------------------------------------------------
$identity = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if ($identity.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Stop-WithError "Please run this as a normal user, not as administrator."
}

# ---------------------------------------------------------------------------
# 1. Spotify: must be the spotify.com version.
# ---------------------------------------------------------------------------
Write-Step "Checking Spotify"

$storeSpotify = Get-AppxPackage -Name "SpotifyAB.SpotifyMusic" -ErrorAction SilentlyContinue
if ($storeSpotify) {
    Stop-WithError ("The Microsoft Store version of Spotify is installed. Kustomify needs the version from spotify.com.`n" +
        "    1. Settings > Apps > Installed apps > Spotify > Uninstall`n" +
        "    2. Download Spotify from https://www.spotify.com/download/windows/ and install it`n" +
        "    3. Open Spotify once and log in, close it, then run this installer again.")
}

$spotifyDir = Join-Path $env:APPDATA "Spotify"
if (-not (Test-Path (Join-Path $spotifyDir "Spotify.exe"))) {
    Stop-WithError ("Spotify was not found in $spotifyDir.`n" +
        "    Install it from https://www.spotify.com/download/windows/, open it once and log in, then try again.")
}
Write-Ok "Found Spotify in $spotifyDir"

# ---------------------------------------------------------------------------
# 2. Spicetify: install if missing.
# ---------------------------------------------------------------------------
Write-Step "Checking Spicetify"

# The Spicetify installer puts spicetify.exe here; make sure this window can see it.
$spicetifyBin = Join-Path $env:LOCALAPPDATA "spicetify"
if ((Test-Path $spicetifyBin) -and ($env:Path -notlike "*$spicetifyBin*")) { $env:Path += ";$spicetifyBin" }

if (-not (Get-Command spicetify -ErrorAction SilentlyContinue)) {
    Write-Host "    Spicetify is not installed. Kustomify runs on top of it."
    Write-Host "    It will be installed with the official command from https://spicetify.app"
    $answer = if ($Yes) { "Y" } else { Read-Host "    Install Spicetify now? (Y/N)" }
    if ($answer -notmatch "^[Yy]") { Stop-WithError "Spicetify is required. Install it from https://spicetify.app and run this again." }

    Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/spicetify/cli/main/install.ps1" | Invoke-Expression
    if ($env:Path -notlike "*$spicetifyBin*") { $env:Path += ";$spicetifyBin" }
    if (-not (Get-Command spicetify -ErrorAction SilentlyContinue)) {
        Stop-WithError "Spicetify still can't be found. Close this window, open a new one and run the installer again."
    }
}
# Spotify updates itself often; an older Spicetify then refuses to work
# ("Spotify version mismatch"). Always update Spicetify first.
Write-Host "    Making sure Spicetify is up to date..."
spicetify upgrade
if ($LASTEXITCODE -ne 0) { Write-Host "    Could not update Spicetify; continuing with the installed version." -ForegroundColor Yellow }
Write-Ok "Spicetify $(spicetify --version)"

# Where Spicetify keeps its config and themes (normally %APPDATA%\spicetify).
$userData = $null
try { $userData = (spicetify path userdata | Select-Object -First 1) } catch { }
if (-not $userData -or -not (Test-Path $userData)) { $userData = Join-Path $env:APPDATA "spicetify" }
$configPath = Join-Path $userData "config-xpui.ini"

# Make sure Spicetify points at the spotify.com install (it may still point at an
# old Microsoft Store install).
$currentSpotifyPath = Get-SpicetifySetting $configPath "spotify_path"
if ($currentSpotifyPath -and ($currentSpotifyPath.TrimEnd('\') -ne $spotifyDir.TrimEnd('\'))) {
    Write-Host "    Spicetify was pointing at: $currentSpotifyPath"
    Write-Host "    Switching it to:           $spotifyDir"
    spicetify config spotify_path "$spotifyDir" prefs_path "$(Join-Path $spotifyDir 'prefs')"
}

# ---------------------------------------------------------------------------
# 3. Build the theme and copy it into Spicetify's Themes folder.
# ---------------------------------------------------------------------------
Write-Step "Building Kustomify"

$repoRoot = Split-Path $PSScriptRoot -Parent
$distDir = Join-Path $repoRoot "dist\$ThemeName"
& (Join-Path $PSScriptRoot "build.ps1") -OutDir $distDir

$themeDir = Join-Path $userData "Themes\$ThemeName"
New-Item -ItemType Directory -Force -Path $themeDir | Out-Null
Copy-Item (Join-Path $distDir "*") $themeDir -Recurse -Force
Write-Ok "Theme copied to $themeDir"

# Remember the theme that was active before Kustomify, so restore.ps1 can bring it back.
# Line 1 = theme, line 2 = colour scheme.
$previousTheme = Get-SpicetifySetting $configPath "current_theme"
$previousScheme = Get-SpicetifySetting $configPath "color_scheme"
$previousFile = Join-Path $userData "kustomify-previous-theme.txt"
if ($previousTheme -and $previousTheme -ne $ThemeName -and -not (Test-Path $previousFile)) {
    Set-Content -Path $previousFile -Value @($previousTheme, "$previousScheme") -Encoding ASCII
}

# ---------------------------------------------------------------------------
# 4. Configure Spicetify and apply.
# ---------------------------------------------------------------------------
Write-Step "Applying Kustomify to Spotify"
Write-Host "    Spotify will restart. If Spicetify asks a question, answer Y."

spicetify config current_theme $ThemeName color_scheme Dark inject_css 1 replace_colors 1 overwrite_assets 1 inject_theme_js 1
if ($LASTEXITCODE -ne 0) { Stop-WithError "Could not update Spicetify's settings (see the message above)." }

# "apply" works when a backup of the original Spotify exists. On a first install,
# or after Spotify updated itself, a fresh backup is needed first.
spicetify apply
if ($LASTEXITCODE -ne 0) {
    Write-Host "    No up-to-date backup yet: creating one and applying..."
    spicetify backup apply
    if ($LASTEXITCODE -ne 0) {
        Stop-WithError ("Spicetify could not apply the theme (see the message above).`n" +
            "    Common fixes: close Spotify fully and run again, or run 'spicetify restore backup apply'.")
    }
}

# ---------------------------------------------------------------------------
# 5. Keep Kustomify on after Spotify updates (a small scheduled task).
# ---------------------------------------------------------------------------
Write-Step "Keeping Kustomify after Spotify updates"
. (Join-Path $PSScriptRoot "keeper.ps1")
$keeperWasOn = Test-KustomifyKeeper
if (-not $AutoReapply) {
    if ($Yes) {
        $AutoReapply = if ($keeperWasOn) { "on" } else { "off" }
    } else {
        Write-Host "    Spotify updates itself every few weeks, which removes Kustomify."
        Write-Host "    Kustomify can put itself back automatically (Spotify then restarts once)."
        $answer = Read-Host "    Put Kustomify back automatically after Spotify updates? (Y/N, Enter = Y)"
        $AutoReapply = if ($answer -match "^[Nn]") { "off" } else { "on" }
    }
}
try {
    if ($AutoReapply -eq "on") {
        Enable-KustomifyKeeper
        Write-Ok "On: Kustomify comes back by itself after Spotify updates."
    } else {
        Disable-KustomifyKeeper
        Write-Ok "Off: after a Spotify update, run install.bat again."
    }
} catch {
    Write-Host "    Couldn't set this up: $($_.Exception.Message)" -ForegroundColor Yellow
    Write-Host "    Kustomify works anyway; after a Spotify update, run install.bat again."
}

Write-Host ""
Write-Host "Kustomify is installed." -ForegroundColor Green
Write-Host "  - Customise colours, background and more: gear icon in the title bar, top right."
Write-Host "  - Search: Ctrl+K.  Lyrics: Ctrl+Shift+L.  Collapse library: Ctrl+B."
Write-Host "  - Spotify's own view (its settings and anything Kustomify doesn't show): Ctrl+Shift+K."
Write-Host "  - Undo everything: double-click restore.bat."
if ($Wait) {
    Write-Host ""
    Write-Host "This window closes by itself in 10 seconds."
    Start-Sleep -Seconds 10
}
