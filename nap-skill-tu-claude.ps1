# NAP SKILL TU CLAUDE VAO UNG DUNG (chi tren may nay)
# Quet tat ca skill (SKILL.md) cua cac plugin da cai trong ung dung Claude tren may,
# dong goi thanh tep JSON de ung dung Trung tam Dieu hanh tu nap.
# Tep goi nam trong thu muc "skills-local" (KHONG dua len GitHub vi nhieu skill co ban quyen rieng)
# va mot ban sao tren Desktop de nap vao ban web (Cai dat -> Skill -> Nap tep).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$claude = Join-Path $env:LOCALAPPDATA 'Claude-Data'
if (-not (Test-Path $claude)) { Write-Host "Khong tim thay thu muc Claude: $claude"; exit 1 }

function Read-Utf8([string]$p) { [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8) }
function Get-PluginInfo([IO.DirectoryInfo]$dir) {
  $d = $dir
  for ($i = 0; $i -lt 5 -and $d; $i++) {
    $pj = Get-ChildItem $d.FullName -Filter plugin.json -Recurse -Depth 1 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pj) { try { $j = Read-Utf8 $pj.FullName | ConvertFrom-Json; $a = if ($j.author.name) { $j.author.name } else { "$($j.author)" }; return @{ name = $j.name; author = $a; license = "$($j.license)" } } catch {} }
    $d = $d.Parent
  }
  return @{ name = ''; author = ''; license = '' }
}

$byName = @{}
Get-ChildItem $claude -Recurse -Filter SKILL.md -ErrorAction SilentlyContinue | ForEach-Object {
  $txt = Read-Utf8 $_.FullName
  $name = $_.Directory.Name; $desc = ''
  if ($txt -match '(?s)^---\s*\r?\n(.*?)\r?\n---') {
    $fm = $Matches[1]
    if ($fm -match '(?m)^name:\s*"?([^"\r\n]+)"?') { $name = $Matches[1].Trim() }
    if ($fm -match '(?m)^description:\s*"?(.+?)"?\s*$') { $desc = $Matches[1].Trim() }
  }
  $cur = $byName[$name]
  if (-not $cur -or $_.LastWriteTime -gt $cur.time) {
    $pi = Get-PluginInfo $_.Directory
    $refs = @(Get-ChildItem $_.Directory.FullName -Recurse -File -Include *.md -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne 'SKILL.md' } | ForEach-Object { $_.Name })
    $byName[$name] = @{ time = $_.LastWriteTime; o = [ordered]@{ id = $name; name = $name; description = $desc; plugin = $pi.name; author = $pi.author; license = $pi.license; refs = $refs; body = $txt } }
  }
}
$list = @($byName.Values | ForEach-Object { $_.o } | Sort-Object { $_.plugin }, { $_.name })
$pkg = [ordered]@{ format = 'ttdh-skills'; version = 1; source = 'claude-local'; exportedAt = (Get-Date).ToString('o'); skills = $list }
$json = $pkg | ConvertTo-Json -Depth 6 -Compress
$outDir = Join-Path $root 'skills-local'
New-Item -ItemType Directory -Force $outDir | Out-Null
$enc = New-Object Text.UTF8Encoding $false
[IO.File]::WriteAllText((Join-Path $outDir 'claude-skills.json'), $json, $enc)
$desk = [Environment]::GetFolderPath('Desktop')
[IO.File]::WriteAllText((Join-Path $desk 'skill-claude-cua-toi.ttdh-skills'), $json, $enc)
Write-Host "Da dong goi $($list.Count) skill."
Write-Host " - Ban may (tu nap khi mo MO UNG DUNG.bat): $outDir\claude-skills.json"
Write-Host " - Ban web (Cai dat > Skill > Nap tep): $desk\skill-claude-cua-toi.ttdh-skills"
