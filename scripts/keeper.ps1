<#
.SYNOPSIS
    Turns "put Kustomify back after Spotify updates" on or off.

.DESCRIPTION
    Spotify replaces its own files when it updates, which removes Kustomify.
    The keeper is a small Windows scheduled task, for your user only, that
    runs reapply.ps1 when you log in and every 15 minutes after that.
    reapply.ps1 only does something when Spotify has really updated: most
    of the time it looks at two files and stops.

    Nothing runs as administrator, and nothing is sent anywhere. The task
    lives in Task Scheduler under "Kustomify", and restore.ps1 (or the
    uninstaller) removes it again.

    Used by install.ps1 and restore.ps1 (dot-sourced):
        . (Join-Path $PSScriptRoot "keeper.ps1")
        Enable-KustomifyKeeper
        Disable-KustomifyKeeper
        Test-KustomifyKeeper
#>

$KeeperTaskName = "Keep Kustomify after Spotify updates"
$KeeperTaskPath = "\Kustomify\"
# reapply.ps1 is copied here so it keeps working even if you move or delete
# the folder you installed from.
$KeeperHome = Join-Path $env:LOCALAPPDATA "Kustomify"

function Test-KustomifyKeeper {
    return [bool](Get-ScheduledTask -TaskName $KeeperTaskName -TaskPath $KeeperTaskPath -ErrorAction SilentlyContinue)
}

function Enable-KustomifyKeeper {
    New-Item -ItemType Directory -Force -Path $KeeperHome | Out-Null
    $script = Join-Path $KeeperHome "reapply.ps1"
    Copy-Item (Join-Path $PSScriptRoot "reapply.ps1") $script -Force

    $user = "$env:USERDOMAIN\$env:USERNAME"
    $psArgs = "-NoProfile -ExecutionPolicy Bypass -File `"$script`""
    # conhost --headless runs PowerShell without a window popping up.
    # A 32-bit PowerShell (the setup's, for one) sees System32 as SysWOW64,
    # which has no conhost.exe: look in Sysnative too, the real System32.
    $conhost = Join-Path $env:SystemRoot "System32\conhost.exe"
    $hasConhost = (Test-Path $conhost) -or (Test-Path (Join-Path $env:SystemRoot "Sysnative\conhost.exe"))
    $action = if ($hasConhost) {
        New-ScheduledTaskAction -Execute $conhost -Argument "--headless powershell.exe $psArgs"
    } else {
        New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-WindowStyle Hidden $psArgs"
    }
    $triggers = @(
        (New-ScheduledTaskTrigger -AtLogOn -User $user),
        (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 15))
    )
    $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
        -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -MultipleInstances IgnoreNew
    $description = "Puts Kustomify back on Spotify after Spotify updates itself. Does nothing otherwise. " +
        "Remove it with restore.bat or by uninstalling Kustomify."

    Register-ScheduledTask -TaskName $KeeperTaskName -TaskPath $KeeperTaskPath -Action $action -Trigger $triggers `
        -Principal $principal -Settings $settings -Description $description -Force | Out-Null
}

function Disable-KustomifyKeeper {
    Unregister-ScheduledTask -TaskName $KeeperTaskName -TaskPath $KeeperTaskPath -Confirm:$false -ErrorAction SilentlyContinue
    # Remove the empty "Kustomify" folder in Task Scheduler too.
    try {
        $service = New-Object -ComObject Schedule.Service
        $service.Connect()
        $service.GetFolder("\").DeleteFolder("Kustomify", 0)
    } catch { }
    Remove-Item (Join-Path $KeeperHome "reapply.ps1") -ErrorAction SilentlyContinue
}
