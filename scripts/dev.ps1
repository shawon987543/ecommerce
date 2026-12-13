$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot

$Services = @(
    @{
        Name = "API"
        Port = 3002
        Command = "bun run --filter api dev"
        Directory = $Root
    },
    @{
        Name = "WEB"
        Port = 3000
        Command = "bun run --filter web dev"
        Directory = $Root
    }
)

$Conflicts = @()

foreach ($Service in $Services) {
    $Listeners = Get-NetTCPConnection `
        -LocalPort $Service.Port `
        -State Listen `
        -ErrorAction SilentlyContinue

    if ($Listeners) {
        foreach ($Listener in $Listeners) {
            $ProcessInfo = Get-CimInstance Win32_Process `
                -Filter "ProcessId = $($Listener.OwningProcess)" `
                -ErrorAction SilentlyContinue

            $Conflicts += [PSCustomObject]@{
                Service = $Service.Name
                Port = $Service.Port
                PID = $Listener.OwningProcess
                Process = $ProcessInfo.Name
                CommandLine = $ProcessInfo.CommandLine
            }
        }
    }
}

if ($Conflicts.Count -gt 0) {
    Write-Host "`nPort conflict detected!" -ForegroundColor Red
    $Conflicts | Format-List
    Write-Host "No process was stopped. Resolve the conflict and run again." -ForegroundColor Yellow
    exit 1
}

foreach ($Service in $Services) {
    $Command = "Set-Location '$($Service.Directory)'; $($Service.Command)"

    Start-Process powershell.exe `
        -WorkingDirectory $Service.Directory `
        -ArgumentList @(
            "-NoExit",
            "-ExecutionPolicy", "Bypass",
            "-Command", $Command
        )

    Write-Host "Started $($Service.Name) terminal." -ForegroundColor Green
}

Write-Host "`nDevelopment terminals launched." -ForegroundColor Green
Write-Host "API: http://localhost:3002"
Write-Host "Web: http://localhost:3000"
