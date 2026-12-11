# Runs the ChatSaathi app on a USB-connected Android phone (or emulator) for development.
# Usage (from mobile/):  powershell -ExecutionPolicy Bypass -File scripts\android-dev.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not $env:JAVA_HOME -and (Test-Path 'C:\Program Files\Java\jdk-17')) { $env:JAVA_HOME = 'C:\Program Files\Java\jdk-17' }
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:LOCALAPPDATA\Android\Sdk" }
$adb = Join-Path $sdk 'platform-tools\adb.exe'
if (-not (Test-Path $adb)) { throw "adb not found. Install the Android SDK (Android Studio) and set ANDROID_HOME." }

$devices = & $adb devices | Select-Object -Skip 1 | Where-Object { $_ -match '\tdevice$' }
if (-not $devices) { throw "No Android device found. Connect the phone by USB, enable USB debugging and accept the prompt." }

Write-Host "==> Forwarding API (18080), web app (18081) and Metro (8081) from the phone to this PC"
& $adb reverse tcp:18080 tcp:18080 | Out-Null
& $adb reverse tcp:18081 tcp:18081 | Out-Null
& $adb reverse tcp:8081 tcp:8081 | Out-Null

if (-not (Test-Path (Join-Path $root 'node_modules'))) {
    Write-Host "==> Installing packages"
    npm install
}

Write-Host "==> Building and installing the debug app (Metro starts in a new window)"
npx react-native run-android
