<#
.SYNOPSIS
  Produces a release build of ModelMini for a given platform.

.DESCRIPTION
  Android is the only platform implemented today. The Windows / macOS branches
  are stubbed on purpose so that the release pipeline shape is already fixed
  once the desktop targets land — the JS/TS layer is already platform agnostic
  (see src/services/platform/capabilities.ts).

.EXAMPLE
  pwsh scripts/build-release.ps1
  pwsh scripts/build-release.ps1 -Arch arm64-v8a,armeabi-v7a -Install
  pwsh scripts/build-release.ps1 -Platform all
#>
[CmdletBinding()]
param(
  [ValidateSet('android', 'windows', 'macos', 'all')]
  [string]$Platform = 'android',

  [string[]]$Arch = @('arm64-v8a'),

  [switch]$Clean,
  [switch]$Install,

  [string]$AdbPath = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root 'dist'

function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
function Write-Warn($msg) { Write-Host "!!  $msg" -ForegroundColor Yellow }

function Invoke-Typecheck {
  Write-Step 'TypeScript 类型检查'
  Push-Location $root
  try {
    & npx tsc --noEmit
    if ($LASTEXITCODE -ne 0) { throw '类型检查未通过，已中止构建。' }
  } finally { Pop-Location }
}

function Build-Android {
  $androidDir = Join-Path $root 'android'
  $gradlew = Join-Path $androidDir 'gradlew.bat'
  if (-not (Test-Path $gradlew)) { throw "未找到 $gradlew" }

  # Stale Gradle daemons hold locks on build/ and cause random failures.
  Get-Process java -ErrorAction SilentlyContinue |
    Stop-Process -Force -ErrorAction SilentlyContinue

  $archArg = '-PreactNativeArchitectures=' + ($Arch -join ',')
  $tasks = @()
  if ($Clean) { $tasks += ':app:clean' }
  $tasks += ':app:assembleRelease'

  Write-Step "Gradle 构建 release ($($Arch -join ','))"
  & $gradlew -p $androidDir @tasks $archArg --no-daemon
  if ($LASTEXITCODE -ne 0) { throw 'Android release 构建失败。' }

  $apk = Join-Path $androidDir 'app\build\outputs\apk\release\app-release.apk'
  if (-not (Test-Path $apk)) { throw "构建结束但未找到 APK：$apk" }

  New-Item -ItemType Directory -Force -Path $dist | Out-Null
  $stamp = Get-Date -Format 'yyyyMMdd-HHmm'
  $out = Join-Path $dist "ModelMini-release-$stamp.apk"
  Copy-Item $apk $out -Force
  Write-Host "产物: $out" -ForegroundColor Green
  Write-Host ("大小: {0:N1} MB" -f ((Get-Item $out).Length / 1MB)) -ForegroundColor Green

  if ($Install) {
    if (-not (Test-Path $AdbPath)) { throw "未找到 adb：$AdbPath（可用 -AdbPath 指定）" }
    Write-Step '安装到已连接设备'
    & $AdbPath install -r $apk
  }
}

function Build-Desktop($name) {
  Write-Warn "$name 平台尚未接入原生工程。"
  Write-Host @"
  已完成的准备工作：
    - 业务层通过 src/services/platform/capabilities.ts 声明各平台能力
    - 图片/视频生成走纯 HTTP（MediaService），桌面端无需改动
    - 本脚本的 -Platform $name 分支预留给 react-native-$name 工程

  接入步骤（待办）：
    1. npx react-native-$name-init --overwrite
    2. 用 node-llama-cpp 或 llama.cpp 动态库实现 LlamaService 的桌面绑定
    3. 在此处调用 msbuild / xcodebuild 输出 release 包到 dist/
"@
}

Invoke-Typecheck

switch ($Platform) {
  'android' { Build-Android }
  'windows' { Build-Desktop 'windows' }
  'macos'   { Build-Desktop 'macos' }
  'all' {
    Build-Android
    Build-Desktop 'windows'
    Build-Desktop 'macos'
  }
}

Write-Step '完成'
