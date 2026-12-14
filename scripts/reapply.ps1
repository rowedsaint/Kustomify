<#
.SYNOPSIS
    Puts Kustomify back after Spotify has updated itself. Runs on its own.

.DESCRIPTION
    Started by the "Keep Kustomify after Spotify updates" task (keeper.ps1)
    when you log in and every 15 minutes. It acts only when all of these
    are true:

      1. Spotify's own, unchanged app file (Apps\xpui.spa) is back, which
         happens when Spotify updates.
      2. Spotify's version is different from the one Kustomify was applied
         to. So if you restore Spotify yourself, it leaves it alone.
      3. Kustomify is still the theme Spicetify is set to use.

    Then it updates Spicetify (a new Spotify often needs a new Spicetify),
    makes a fresh backup of the new Spotify and applies Kustomify again.
    Spotify restarts once, straight into Kustomify.

    What it did is written to %LOCALAPPDATA%\Kustomify\reapply.log.

    Run by hand (does the same, also when nothing changed):
        powershell -ExecutionPolicy Bypass -File reapply.ps1 -Force
#>
param([switch]$Force)

$ErrorActionPreference = "Stop"
$ThemeName = "Kustomify"
$home_ = Join-Path $env:LOCALAPPDATA "Kustomify"
$logFile = Join-Path $home_ "reapply.log"

function Write-Log($message) {
    New-Item -ItemType Directory -Force -Path $home_ | Out-Null
    Add-Content -Path $logFile -Value ("{0:yyyy-MM-dd HH:mm}  {1}" -f (Get-Date), $message) -Encoding UTF8
    # Keep the log short.
    $lines = @(Get-Content $logFile -ErrorAction SilentlyContinue)
    if ($lines.Count -gt 200) { Set-Content -Path $logFile -Value $lines[-150..-1] -Encoding UTF8 }
}

function Get-IniValue($path, $key) {
    if (-not (Test-Path $path)) { return $null }
    foreach ($line in Get-Content $path) {
        if ($line -match "^\s*$([regex]::Escape($key))\s*=\s*(.*?)\s*$") { return $Matches[1] }
    }
    return $null
}

# A small note in the corner of the screen, so a Spotify restart isn't a surprise.
function Show-Note($text) {
    try {
        Add-Type -AssemblyName System.Windows.Forms, System.Drawing
        $note = New-Object System.Windows.Forms.NotifyIcon
        $note.Icon = [System.Drawing.SystemIcons]::Information
        $note.BalloonTipTitle = "Kustomify"
        $note.BalloonTipText = $text
        $note.Visible = $true
        $note.ShowBalloonTip(6000)
        Start-Sleep -Seconds 6
        $note.Dispose()
    } catch { }
}

# --- 1. Has Spotify updated? (quick checks first: this runs every 15 minutes)
$spotifyDir = Join-Path $env:APPDATA "Spotify"
$spotifyExe = Join-Path $spotifyDir "Spotify.exe"
if (-not (Test-Path $spotifyExe)) { exit 0 }

$freshSpotify = Test-Path (Join-Path $spotifyDir "Apps\xpui.spa")
if (-not $Force -and -not $freshSpotify) { exit 0 }   # Kustomify is still on

$userData = Join-Path $env:APPDATA "spicetify"
$configPath = Join-Path $userData "config-xpui.ini"
$spotifyVersion = ("" + (Get-Item $spotifyExe).VersionInfo.FileVersion).Split(" ")[0]   # "1.3.13.2972"
$backupVersion = Get-IniValue $configPath "version"
if (-not $Force -and $backupVersion -and $spotifyVersion -and $backupVersion.StartsWith($spotifyVersion)) {
    exit 0   # same Spotify as before: someone restored it on purpose
}
if ((Get-IniValue $configPath "current_theme") -ne $ThemeName) { exit 0 }   # another theme is in use

# --- 2. Put Kustomify back.
$spicetifyBin = Join-Path $env:LOCALAPPDATA "spicetify"
if ($env:Path -notlike "*$spicetifyBin*") { $env:Path += ";$spicetifyBin" }
if (-not (Get-Command spicetify -ErrorAction SilentlyContinue)) {
    Write-Log "Spotify updated to $spotifyVersion, but Spicetify is missing. Run install.bat."
    exit 1
}

Write-Log "Spotify updated to $spotifyVersion (was $backupVersion). Putting Kustomify back."
Show-Note "Spotify has updated. Putting Kustomify back: Spotify will restart in a moment."

# -q also answers Spicetify's questions with "yes", as there's nobody to ask.
spicetify -q upgrade
spicetify -q backup apply
if ($LASTEXITCODE -ne 0) {
    Write-Log "backup apply failed (code $LASTEXITCODE), trying restore backup apply"
    spicetify -q restore backup apply
}
if ($LASTEXITCODE -ne 0) {
    Write-Log "Could not put Kustomify back (code $LASTEXITCODE). Run install.bat."
    Show-Note "Couldn't put Kustomify back after the Spotify update. Run install.bat (or 'Apply Kustomify again' in the Start menu)."
    exit 1
}
Write-Log "Done: Kustomify is back on Spotify $spotifyVersion."
