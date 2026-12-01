# TRUNG TAM DIEU HANH CONG VIEC THONG MINH - trinh khoi dong (khong can cai dat)
# Tac gia: Tran Thanh Phuc - Cu nhan Dieu duong - Tong Giam doc dieu hanh
# Chay mot may chu web mini tren localhost (chi may nay truy cap duoc), roi mo cua so ung dung bang Microsoft Edge.
# Du lieu (tai khoan, du an, nhiem vu) luu trong thu muc "data" ben canh tep nay -> chep ca thu muc sang USB/may khac la dung duoc ngay.
param([switch]$ServerOnly)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Add-Type -AssemblyName System.Windows.Forms

function Test-PortFree([int]$p) {
  try { $l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $p); $l.Start(); $l.Stop(); return $true } catch { return $false }
}

# Cong co dinh de du lieu trinh duyet luon gan voi cung mot dia chi
$port = 8765
if (-not (Test-PortFree $port)) {
  $ours = $false
  try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 "http://localhost:$port/index.html"; $ours = $r.Content -match 'js/office\.js' } catch {}
  if (-not $ours) {
    [System.Windows.Forms.MessageBox]::Show("Cong $port dang bi chuong trinh khac su dung. Hay dong chuong trinh do roi mo lai.", "Trung tam Dieu hanh", 'OK', 'Warning') | Out-Null
    exit 1
  }
  $serverRunning = $true
}

$listener = $null; $ps = $null
if (-not $serverRunning) {
  $listener = [System.Net.HttpListener]::new()
  $listener.Prefixes.Add("http://localhost:$port/")
  $listener.Start()
  $server = {
    param($listener, $root)
    $types = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.svg' = 'image/svg+xml'; '.mp4' = 'video/mp4'; '.json' = 'application/json'; '.ico' = 'image/x-icon'; '.woff2' = 'font/woff2'; '.txt' = 'text/plain; charset=utf-8'; '.md' = 'text/plain; charset=utf-8' }
    $rootFull = [System.IO.Path]::GetFullPath($root)
    while ($listener.IsListening) {
      try { $ctx = $listener.GetContext() } catch { break }
      $res = $ctx.Response
      try {
        $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
        if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }
        $full = [System.IO.Path]::GetFullPath((Join-Path $rootFull $rel))
        $blocked = $rel -match '^(data|\.)' -or $rel -match '\.(ps1|bat)$'
        if (-not $full.StartsWith($rootFull) -or $blocked -or -not (Test-Path -LiteralPath $full -PathType Leaf)) {
          $res.StatusCode = 404; $b = [Text.Encoding]::UTF8.GetBytes('404'); $res.OutputStream.Write($b, 0, $b.Length)
        } else {
          $ext = [System.IO.Path]::GetExtension($full).ToLower()
          $res.ContentType = if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' }
          $res.Headers.Add('Cache-Control', 'no-cache')
          $bytes = [System.IO.File]::ReadAllBytes($full)
          $res.ContentLength64 = $bytes.Length
          $res.OutputStream.Write($bytes, 0, $bytes.Length)
        }
      } catch {} finally { try { $res.Close() } catch {} }
    }
  }
  $ps = [powershell]::Create().AddScript($server).AddArgument($listener).AddArgument($root)
  $null = $ps.BeginInvoke()
}

$url = "http://localhost:$port/"
if ($ServerOnly) { while ($true) { Start-Sleep -Seconds 3600 } }
$profileDir = Join-Path $root 'data\trinh-duyet'
New-Item -ItemType Directory -Force $profileDir | Out-Null
$browsers = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { $_ -and (Test-Path $_) }

if ($browsers) {
  $bargs = @("--app=$url", "--user-data-dir=`"$profileDir`"", '--no-first-run', '--no-default-browser-check', '--disable-features=Translate', '--window-size=1600,950', '--autoplay-policy=no-user-gesture-required')
  Start-Process -FilePath $browsers[0] -ArgumentList $bargs -Wait
} else {
  Start-Process $url
  [System.Windows.Forms.MessageBox]::Show("Ung dung dang chay trong trinh duyet.`nBam OK de TAT ung dung.", "Trung tam Dieu hanh", 'OK', 'Information') | Out-Null
}

if ($listener) { $listener.Stop(); $listener.Close() }
if ($ps) { $ps.Dispose() }
