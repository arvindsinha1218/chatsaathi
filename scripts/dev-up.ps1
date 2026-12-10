# Starts ChatSaathi locally in Docker: Postgres, backend API, customer app and admin panel.
#   powershell -ExecutionPolicy Bypass -File scripts\dev-up.ps1            # start (builds only what is missing)
#   powershell -ExecutionPolicy Bypass -File scripts\dev-up.ps1 -Rebuild   # rebuild backend and both apps first
# Customer app: http://localhost:18081   Admin panel: http://localhost:18082
# API: http://localhost:18080/api/v1      Postgres: localhost:15432
# AI keys are read from .env.dev (git-ignored).
param([switch]$Rebuild)

# 'Continue', not 'Stop': in Windows PowerShell 5.1 a native command writing to stderr
# (e.g. "docker rm" of a missing container) would otherwise abort the script. Exit codes are checked instead.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$network = 'chatsaathi-dev_default'

function Write-Step($text) { Write-Host "==> $text" -ForegroundColor Green }

docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker is not running. Start Docker Desktop and try again.' }

if (-not (Test-Path '.env.dev')) {
    "AI_PROVIDER=gemini`nGEMINI_API_KEY=" | Out-File -Encoding ascii '.env.dev'
    Write-Host 'Created .env.dev. Add your GEMINI_API_KEY there to enable AI replies.' -ForegroundColor Yellow
}

Write-Step 'Starting Postgres (port 15432)'
$env:DEV_DB_PORT = '15432'
docker compose -f docker-compose.dev.yml -p chatsaathi-dev up -d | Out-Null
for ($i = 0; $i -lt 40; $i++) {
    docker compose -f docker-compose.dev.yml -p chatsaathi-dev exec -T postgres pg_isready -U postgres -d assistantdb *> $null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 1
}

$jar = Join-Path $root 'backend\target\assistant-0.1.0.jar'
if ($Rebuild -or -not (Test-Path $jar)) {
    Write-Step 'Building backend (Maven in Docker, first run takes a few minutes)'
    docker rm -f backend *> $null
    docker run --rm -v "${root}\backend:/src" -v chatsaathi-m2:/root/.m2 -w /src maven:3.9-eclipse-temurin-17 mvn -B -q clean package -DskipTests
    if ($LASTEXITCODE -ne 0) { throw 'Backend build failed.' }
}

Write-Step 'Starting backend API (port 18080)'
# Local defaults, used only for keys that .env.dev does not set (docker -e would otherwise override the file).
$defaults = [ordered]@{
    DB_HOST                = 'postgres'
    STORAGE_DIR            = '/data/uploads'
    WHATSAPP_APP_SECRET    = 'local-dev-secret'
    WHATSAPP_VERIFY_TOKEN  = 'local-verify'
    RAZORPAY_WEBHOOK_SECRET = 'local-webhook-secret'
    CORS_ALLOWED_ORIGINS   = 'http://localhost:18081,http://localhost:18082'
}
$fileKeys = @(Get-Content '.env.dev' | ForEach-Object { if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*\S') { $Matches[1] } })
$envArgs = @()
foreach ($key in $defaults.Keys) {
    if ($fileKeys -notcontains $key) { $envArgs += @('-e', "$key=$($defaults[$key])") }
}
docker rm -f backend *> $null
docker run -d --name backend --network $network -p 127.0.0.1:18080:8080 `
    -v "${root}\backend\target:/app:ro" -v chatsaathi-uploads:/data/uploads `
    --env-file "${root}\.env.dev" @envArgs `
    eclipse-temurin:17-jre java -jar /app/assistant-0.1.0.jar | Out-Null

docker image inspect chatsaathi/frontend:dev *> $null
if ($Rebuild -or $LASTEXITCODE -ne 0) {
    Write-Step 'Building customer app image'
    docker build -q -t chatsaathi/frontend:dev frontend | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Customer app build failed.' }
}

Write-Step 'Starting customer app (port 18081)'
docker rm -f cs-frontend *> $null
docker run -d --name cs-frontend --network $network -p 127.0.0.1:18081:80 chatsaathi/frontend:dev | Out-Null

docker image inspect chatsaathi/admin:dev *> $null
if ($Rebuild -or $LASTEXITCODE -ne 0) {
    Write-Step 'Building admin panel image'
    docker build -q -t chatsaathi/admin:dev admin-web | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Admin panel build failed.' }
}

Write-Step 'Starting admin panel (port 18082)'
docker rm -f cs-admin *> $null
docker run -d --name cs-admin --network $network -p 127.0.0.1:18082:80 chatsaathi/admin:dev | Out-Null

Write-Step 'Waiting for the backend to be ready'
$ready = $false
for ($i = 0; $i -lt 90; $i++) {
    $log = (docker logs backend 2>&1 | Out-String)
    if ($log -match 'Started ChatSaathiApplication') { $ready = $true; break }
    if ($log -match 'Application run failed') { break }
    Start-Sleep -Seconds 2
}
if (-not $ready) {
    docker logs --tail 40 backend
    throw 'Backend did not start. See the log above.'
}
$aiLine = ($log -split "`n" | Where-Object { $_ -match 'AI provider' } | Select-Object -First 1)
if ($aiLine) { Write-Host ($aiLine -replace '.*AiGateway\s*:\s*', '    ') }

Write-Host ''
Write-Host 'ChatSaathi is running:' -ForegroundColor Green
Write-Host '    Customer app  http://localhost:18081'
Write-Host '    Admin panel   http://localhost:18082'
Write-Host '    API           http://localhost:18080/api/v1'
Write-Host '    Stop with  powershell -ExecutionPolicy Bypass -File scripts\dev-down.ps1'
Start-Process 'http://localhost:18081'
