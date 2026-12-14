<#
.SYNOPSIS
    Removes Kustomify and puts Spotify back the way it was.

.DESCRIPTION
    Option 1 (recommended): "spicetify restore" - Spotify goes back to 100%
             original. Nothing from Kustomify or Spicetify stays active.
    Option 2: switch Spicetify back to the theme you used before Kustomify
             (only offered if you had one).

    Your Kustomify settings are kept inside Spotify's storage and do nothing
    while Kustomify is off, so reinstalling later picks them up again.

    Both options also switch off "put Kustomify back after Spotify updates"
    (keeper.ps1), so Kustomify stays off.

    Run by double-clicking restore.bat, or:
        powershell -ExecutionPolicy Bypass -File scripts\restore.ps1

    Options (the uninstaller uses these):
        -Mode original   Choose option 1 without asking.
        -Yes             Don't ask anything; also delete the theme files.
#>
param(
    [ValidateSet("", "original", "previous")][string]$Mode = "",
    [switch]$Yes
)

$ErrorActionPreference = "Stop"
$ThemeName = "Kustomify"

# Stop putting Kustomify back after Spotify updates.
. (Join-Path $PSScriptRoot "keeper.ps1")
function Stop-Keeper {
    if (Test-KustomifyKeeper) {
        Disable-KustomifyKeeper
        Write-Host "Kustomify will no longer put itself back after Spotify updates."
    }
}

$spicetifyBin = Join-Path $env:LOCALAPPDATA "spicetify"
if ((Test-Path $spicetifyBin) -and ($env:Path -notlike "*$spicetifyBin*")) { $env:Path += ";$spicetifyBin" }

if (-not (Get-Command spicetify -ErrorAction SilentlyContinue)) {
    Stop-Keeper
    Write-Host "Spicetify is not installed, so Spotify is already in its original state." -ForegroundColor Green
    exit 0
}

$userData = $null
try { $userData = (spicetify path userdata | Select-Object -First 1) } catch { }
if (-not $userData -or -not (Test-Path $userData)) { $userData = Join-Path $env:APPDATA "spicetify" }
$previousFile = Join-Path $userData "kustomify-previous-theme.txt"
$previousTheme = $null
$previousScheme = $null
if (Test-Path $previousFile) {
    $lines = @(Get-Content $previousFile)
    $previousTheme = "$($lines[0])".Trim()
    if ($lines.Count -gt 1) { $previousScheme = "$($lines[1])".Trim() }
}

if ($Mode -eq "original") { $choice = "1" }
elseif ($Mode -eq "previous") { $choice = "2" }
else {
    Write-Host ""
    Write-Host "How do you want to restore Spotify?" -ForegroundColor Cyan
    Write-Host "  1) Fully original Spotify (recommended)"
    if ($previousTheme) { Write-Host "  2) Switch back to my previous Spicetify theme: $previousTheme" }
    Write-Host "  0) Cancel"
    $choice = Read-Host "Choose"
}
if ($choice -in @("1", "2")) { Stop-Keeper }

switch ($choice) {
    "1" {
        if ($Yes) { spicetify -q restore } else { spicetify restore }
        if ($LASTEXITCODE -ne 0) { Write-Host "spicetify restore reported a problem (see above)." -ForegroundColor Red; exit 1 }
        Write-Host ""
        Write-Host "Spotify is back to its original state." -ForegroundColor Green
        Write-Host "To use Kustomify again later, run install.bat."
    }
    "2" {
        if (-not $previousTheme) { Write-Host "No previous theme recorded."; exit 1 }
        spicetify config current_theme $previousTheme
        # An empty scheme can't be passed on the command line; Spicetify then
        # uses the theme's first colour scheme.
        if ($previousScheme) { spicetify config color_scheme $previousScheme }
        spicetify apply
        if ($LASTEXITCODE -ne 0) { Write-Host "spicetify apply reported a problem (see above)." -ForegroundColor Red; exit 1 }
        Remove-Item $previousFile -ErrorAction SilentlyContinue
        Write-Host ""
        Write-Host "Switched back to $previousTheme." -ForegroundColor Green
    }
    default { Write-Host "Cancelled. Nothing changed." }
}

$themeDir = Join-Path $userData "Themes\$ThemeName"
if ($choice -in @("1", "2") -and (Test-Path $themeDir)) {
    $remove = if ($Yes) { "Y" } else { Read-Host "Also delete the Kustomify theme files from $themeDir ? (Y/N)" }
    if ($remove -match "^[Yy]") {
        Remove-Item $themeDir -Recurse -Force
        Write-Host "Theme files deleted."
    }
}
