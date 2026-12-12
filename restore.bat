@echo off
rem Double-click to remove Kustomify and restore Spotify to its original state.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\restore.ps1"
echo.
pause
