# Stops ChatSaathi's local containers. Data in the Postgres volume is kept.
#   powershell -ExecutionPolicy Bypass -File scripts\dev-down.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\dev-down.ps1 -DeleteData   # also wipes the local database
param([switch]$DeleteData)

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

docker rm -f backend cs-frontend cs-admin *> $null
if ($DeleteData) {
    docker compose -f docker-compose.dev.yml -p chatsaathi-dev down -v
    Write-Host 'Stopped ChatSaathi and deleted the local database.' -ForegroundColor Yellow
} else {
    docker compose -f docker-compose.dev.yml -p chatsaathi-dev down
    Write-Host 'Stopped ChatSaathi. Your local data is kept.' -ForegroundColor Green
}
