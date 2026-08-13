<#
.SYNOPSIS
    One-shot installer for the Android SDK components ModelMini needs, downloading
    directly through the corporate proxy with your current Windows login.
    No Android Studio required.

.DESCRIPTION
    Downloads and lays out, under the SDK root:
      - platforms/android-34        (platform-34-ext7_r03.zip)
      - build-tools/34.0.0          (build-tools_r34-windows.zip)
      - ndk/26.1.10909125           (android-ndk-r26b-windows.zip)   ~661 MB
      - cmake/3.22.1                (cmake-3.22.1-windows.zip)
    Also writes the accepted-license marker files so Gradle/AGP won't prompt.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\scripts\setup-android-sdk.ps1

.EXAMPLE
    # custom SDK path / proxy / force re-download
    .\scripts\setup-android-sdk.ps1 -SdkRoot 'D:\Android\Sdk' -Proxy 'http://<你的代理地址>:<端口>' -Force
#>
[CmdletBinding()]
param(
    [string]$SdkRoot = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:LOCALAPPDATA\Android\Sdk" }),
    [string]$Proxy   = '',
    [string]$TempDir = "$env:TEMP\modelmini-sdk",
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$base = 'https://dl.google.com/android/repository'
$packages = @(
    @{ Name = 'Platform android-34'; Url = "$base/platform-34-ext7_r03.zip"; Target = Join-Path $SdkRoot 'platforms\android-34';      Check = 'android.jar' }
    @{ Name = 'Build-Tools 34.0.0';  Url = "$base/build-tools_r34-windows.zip"; Target = Join-Path $SdkRoot 'build-tools\34.0.0';    Check = 'aapt2.exe' }
    @{ Name = 'CMake 3.22.1';        Url = "$base/cmake-3.22.1-windows.zip";    Target = Join-Path $SdkRoot 'cmake\3.22.1';          Check = 'bin\cmake.exe' }
    @{ Name = 'NDK 26.1.10909125';   Url = "$base/android-ndk-r26b-windows.zip";Target = Join-Path $SdkRoot 'ndk\26.1.10909125';     Check = 'source.properties' }
)

function New-ProxyWebClient {
    param([string]$ProxyUrl)
    $wc = New-Object System.Net.WebClient
    if ($ProxyUrl) {
        $p = New-Object System.Net.WebProxy($ProxyUrl, $true)
        $p.Credentials = [System.Net.CredentialCache]::DefaultNetworkCredentials
        $wc.Proxy = $p
    }
    return $wc
}

function Get-RemoteSize {
    param([string]$Url, [string]$ProxyUrl)
    try {
        $req = [System.Net.HttpWebRequest]::Create($Url)
        $req.Method = 'HEAD'
        if ($ProxyUrl) {
            $p = New-Object System.Net.WebProxy($ProxyUrl, $true)
            $p.Credentials = [System.Net.CredentialCache]::DefaultNetworkCredentials
            $req.Proxy = $p
        }
        $resp = $req.GetResponse()
        $len = $resp.ContentLength
        $resp.Close()
        return $len
    } catch { return -1 }
}

Write-Host "SDK root : $SdkRoot" -ForegroundColor Cyan
Write-Host "Proxy    : $Proxy (current Windows credentials)" -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
New-Item -ItemType Directory -Force -Path $SdkRoot | Out-Null

foreach ($pkg in $packages) {
    $checkPath = Join-Path $pkg.Target $pkg.Check
    if ((Test-Path $checkPath) -and -not $Force) {
        Write-Host "[skip] $($pkg.Name) already installed." -ForegroundColor DarkGray
        continue
    }

    $zip = Join-Path $TempDir (Split-Path $pkg.Url -Leaf)
    $remote = Get-RemoteSize -Url $pkg.Url -ProxyUrl $Proxy
    $needDownload = $true
    if ((Test-Path $zip) -and $remote -gt 0 -and ((Get-Item $zip).Length -eq $remote)) {
        Write-Host "[cache] $($pkg.Name): using existing $zip" -ForegroundColor DarkGray
        $needDownload = $false
    }

    if ($needDownload) {
        $sizeTxt = if ($remote -gt 0) { "{0:N0} MB" -f ($remote / 1MB) } else { 'unknown size' }
        Write-Host "[down] $($pkg.Name) ($sizeTxt) ..." -ForegroundColor Yellow
        $wc = New-ProxyWebClient -ProxyUrl $Proxy
        try {
            $wc.DownloadFile($pkg.Url, $zip)
        } finally {
            $wc.Dispose()
        }
    }

    # Extract to a clean temp folder
    $extract = Join-Path $TempDir ("x_" + [IO.Path]::GetFileNameWithoutExtension($zip))
    if (Test-Path $extract) { Remove-Item -Recurse -Force $extract }
    New-Item -ItemType Directory -Force -Path $extract | Out-Null
    Write-Host "[unzip] $($pkg.Name) ..." -ForegroundColor Yellow
    Expand-Archive -Path $zip -DestinationPath $extract -Force

    # Payload = the single top-level dir if the archive is wrapped, else the extract root
    $children = Get-ChildItem -Force $extract
    $payload = $extract
    if ($children.Count -eq 1 -and $children[0].PSIsContainer) {
        $payload = $children[0].FullName
    }

    # Place into the target folder
    if (Test-Path $pkg.Target) { Remove-Item -Recurse -Force $pkg.Target }
    New-Item -ItemType Directory -Force -Path $pkg.Target | Out-Null
    Get-ChildItem -Force $payload | Move-Item -Destination $pkg.Target -Force

    if (Test-Path (Join-Path $pkg.Target $pkg.Check)) {
        Write-Host "[ok]   $($pkg.Name) -> $($pkg.Target)" -ForegroundColor Green
    } else {
        Write-Warning "$($pkg.Name): expected '$($pkg.Check)' not found in $($pkg.Target). Layout may differ."
    }

    Remove-Item -Recurse -Force $extract -ErrorAction SilentlyContinue
}

# ---- Accept SDK licenses so Gradle/AGP won't fail on "license not accepted" ----
$licDir = Join-Path $SdkRoot 'licenses'
New-Item -ItemType Directory -Force -Path $licDir | Out-Null
$licenses = @{
    'android-sdk-license' = @(
        '8933bad161af4178b1185d1a37fbf41ea5269c55',
        'd56f5187479451eabf01fb78af6dfcb131a6481e',
        '24333f8a63b6825ea9c5514f83c2829b004d1fee'
    )
    'android-sdk-preview-license' = @('84831b9409646a918e30573bab4c9c91346d8abd')
}
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
foreach ($name in $licenses.Keys) {
    $content = ($licenses[$name] | ForEach-Object { $_ }) -join "`n"
    [System.IO.File]::WriteAllText((Join-Path $licDir $name), "`n$content`n", $utf8NoBom)
}
Write-Host "[ok]   SDK licenses accepted." -ForegroundColor Green

Write-Host "`nDone. Verifying:" -ForegroundColor Cyan
foreach ($pkg in $packages) {
    $ok = Test-Path (Join-Path $pkg.Target $pkg.Check)
    $mark = if ($ok) { 'OK ' } else { 'MISSING' }
    Write-Host ("  [{0}] {1}" -f $mark, $pkg.Target)
}
Write-Host "`nNext: cd android; .\gradlew.bat :app:assembleDebug   (or: npm run android)" -ForegroundColor Cyan
