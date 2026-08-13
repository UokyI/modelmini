<#
.SYNOPSIS
  Produces a debug APK of ModelMini. Android only by design.

.DESCRIPTION
  Debug builds exist purely for on-device debugging of the Android app (Metro
  bundler, redbox, Flipper). Other platforms always ship release builds, so
  this script deliberately refuses to run anywhere else.

  By default the JS bundle is pre-built into the APK assets so it runs
  standalone without Metro. Pass -Metro to skip that and use the usual
  "connect to the dev server" workflow instead.

.EXAMPLE
  pwsh scripts/build-debug.ps1
  pwsh scripts/build-debug.ps1 -Metro -Install
#>
[CmdletBinding()]
param(
  [string[]]$Arch = @('arm64-v8a'),

  [switch]$Clean,
  [switch]$Install,

  # Keep the dev-server workflow (do not embed a bundle).
  [switch]$Metro,

  [string]$AdbPath = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $root 'android'
$dist = Join-Path $root 'dist'
$gradlew = Join-Path $androidDir 'gradlew.bat'

function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }

if (-not (Test-Path $gradlew)) { throw "未找到 $gradlew" }

Get-Process java -ErrorAction SilentlyContinue |
  Stop-Process -Force -ErrorAction SilentlyContinue

$archArg = '-PreactNativeArchitectures=' + ($Arch -join ',')
$tasks = @()
if ($Clean) { $tasks += ':app:clean' }
$tasks += ':app:assembleDebug'

# RN 0.74 never bundles for debuggable variants, so to get a standalone APK the
# bundle has to be generated into the assets folder before Gradle runs.
if (-not $Metro) {
  Write-Step '预打包 JS bundle'
  $assets = Join-Path $androidDir 'app\src\main\assets'
  New-Item -ItemType Directory -Force -Path $assets | Out-Null
  Push-Location $root
  try {
    & npx react-native bundle --platform android --dev true `
      --entry-file index.js `
      --bundle-output (Join-Path $assets 'index.android.bundle') `
      --assets-dest (Join-Path $androidDir 'app\src\main\res')
    if ($LASTEXITCODE -ne 0) { throw 'JS bundle 打包失败。' }
  } finally { Pop-Location }
}

Write-Step "Gradle 构建 debug ($($Arch -join ','))$(if ($Metro) { ' · 需要 Metro' } else { ' · 内置 bundle' })"
& $gradlew -p $androidDir @tasks $archArg --no-daemon
if ($LASTEXITCODE -ne 0) { throw 'Android debug 构建失败。' }

$apk = Join-Path $androidDir 'app\build\outputs\apk\debug\app-debug.apk'
if (-not (Test-Path $apk)) { throw "构建结束但未找到 APK：$apk" }

New-Item -ItemType Directory -Force -Path $dist | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
$out = Join-Path $dist "ModelMini-debug-$stamp.apk"
Copy-Item $apk $out -Force
Write-Host "产物: $out" -ForegroundColor Green
Write-Host ("大小: {0:N1} MB" -f ((Get-Item $out).Length / 1MB)) -ForegroundColor Green

if ($Install) {
  if (-not (Test-Path $AdbPath)) { throw "未找到 adb：$AdbPath（可用 -AdbPath 指定）" }
  Write-Step '安装到已连接设备'
  & $AdbPath install -r $apk
  if ($Metro) {
    & $AdbPath reverse tcp:8081 tcp:8081
    Write-Host '已建立 8081 端口转发，记得先运行 npm start。' -ForegroundColor Yellow
  }
}

Write-Step '完成'
