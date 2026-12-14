; Kustomify-Setup.exe, built with Inno Setup 6 (https://jrsoftware.org/isinfo.php).
;
; The setup is only a friendly wrapper: it copies the same files as the zip
; into %LOCALAPPDATA%\Programs\Kustomify and runs scripts\install.ps1, just
; like install.bat. Uninstalling runs scripts\restore.ps1, so Spotify goes
; back to how it was.
;
; Everything is per user and never asks for administrator rights, because
; Spicetify refuses to run as administrator.
;
; Build:  ISCC.exe /DAppVersion=0.6.0 installer\kustomify.iss
; (GitHub builds it for every release: .github\workflows\release.yml)

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif

[Setup]
AppId={{323BEF7D-7C21-4429-B04A-2C0DD10C3539}
AppName=Kustomify
AppVersion={#AppVersion}
AppVerName=Kustomify {#AppVersion}
AppPublisher=rowedsaint
AppPublisherURL=https://github.com/rowedsaint/Kustomify
AppSupportURL=https://github.com/rowedsaint/Kustomify/issues
AppUpdatesURL=https://github.com/rowedsaint/Kustomify/releases
DefaultDirName={localappdata}\Programs\Kustomify
DisableDirPage=yes
DefaultGroupName=Kustomify
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
; 64-bit Windows runs the 64-bit PowerShell, which sees the real System32.
ArchitecturesInstallIn64BitMode=x64compatible
LicenseFile=..\LICENSE
OutputDir=..\dist\installer
OutputBaseFilename=Kustomify-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
; Look: the banner colours. Several sizes so it stays sharp on high-DPI screens.
WizardStyle=modern dynamic
SetupIconFile=art\kustomify.ico
UninstallDisplayIcon={app}\kustomify.ico
WizardImageFile=art\wizard-side-100.png,art\wizard-side-150.png,art\wizard-side-250.png
WizardSmallImageFile=art\wizard-small-64.png,art\wizard-small-128.png,art\wizard-small-256.png
UninstallDisplayName=Kustomify for Spotify
VersionInfoVersion={#AppVersion}
VersionInfoDescription=Kustomify for Spotify setup

[Messages]
WelcomeLabel2=This puts Kustomify on your Spotify desktop app.%n%nYou need Spotify from spotify.com (not the Microsoft Store), opened once and logged in.%n%nSpotify will restart at the end. Uninstalling Kustomify puts Spotify back exactly as it was.

[Tasks]
Name: "keeper"; Description: "Put Kustomify back automatically after Spotify updates (recommended)"

[Files]
Source: "..\install.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\restore.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\scripts\*.ps1"; DestDir: "{app}\scripts"; Flags: ignoreversion
Source: "..\src\*"; DestDir: "{app}\src"; Flags: ignoreversion recursesubdirs
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\NOTICE.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\THIRD-PARTY-NOTICES.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\CHANGELOG.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "art\kustomify.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\Apply Kustomify again"; Filename: "{app}\install.bat"; IconFilename: "{app}\kustomify.ico"; Comment: "Put Kustomify on Spotify again, e.g. after a Spotify update"
Name: "{group}\Restore original Spotify"; Filename: "{app}\restore.bat"; IconFilename: "{app}\kustomify.ico"; Comment: "Take Kustomify off and put Spotify back as it was"
Name: "{group}\Kustomify on GitHub"; Filename: "https://github.com/rowedsaint/Kustomify"; IconFilename: "{app}\kustomify.ico"

[Run]
; Shown in a window so you can see what happens (and answer Spicetify if it asks).
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\install.ps1"" -Yes -Wait -AutoReapply {code:KeeperChoice}"; StatusMsg: "Putting Kustomify on Spotify..."; Flags: waituntilterminated

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\restore.ps1"" -Mode original -Yes"; RunOnceId: "RestoreSpotify"; Flags: waituntilterminated runhidden

[UninstallDelete]
; Made by the build on your PC, not by the setup itself.
Type: filesandordirs; Name: "{app}\dist"

[Code]
function KeeperChoice(Param: String): String;
begin
  if WizardIsTaskSelected('keeper') then
    Result := 'on'
  else
    Result := 'off';
end;
