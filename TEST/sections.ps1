# 分区索引 · 个人计划安排工作台
# 把 TEST\index.html 里已有的 /* ── 名称 ── */ 锚点导成「行号区间 / 行数 / 名称」表，
# 并按 <style> / <script> 切成 CSS / HTML / JS 三块——跨块统计会把两段无关代码并成一个区
# （第一版踩过：CSS 的「重复任务设置」被算成 466 行，实际跨过了 </style> 和 <script>）。
# 语义：锚点给它**下面**的代码命名，直到下一个锚点或所在块的末尾。
# 用途：e2e 某组红了，先看它落在哪个块哪个区，只读那一区的 diff，不必全文搜；
#       某个区行数暴涨（改一个小功能却让某区多了 300 行）也能一眼看见。
# 只读，不修改任何文件。
#   powershell -File TEST\sections.ps1                     索引 TEST\index.html
#   powershell -File TEST\sections.ps1 -File index.html    索引正式版

param([string]$File, [string]$Root, [int]$Top = 8)

$ErrorActionPreference = 'Stop'
if(-not $File){
  if(-not $Root){ $Root = Split-Path -Parent $PSScriptRoot }
  $File = Join-Path $Root 'TEST\index.html'
}
if(-not (Test-Path -LiteralPath $File)){ Write-Host ('找不到文件：' + $File) -ForegroundColor Red; exit 1 }

$lines = [IO.File]::ReadAllLines($File, [Text.Encoding]::UTF8)
$total = $lines.Count

function Find-LineIndex([string]$pattern){
  for($i = 0; $i -lt $lines.Count; $i++){ if($lines[$i] -match $pattern){ return $i } }
  return -1
}

$iStyleOpen   = Find-LineIndex '^\s*<style'
$iStyleClose  = Find-LineIndex '^\s*</style>'
$iScriptOpen  = Find-LineIndex '^\s*<script'
$iScriptClose = Find-LineIndex '^\s*</script>'

$regions = @()
if($iStyleOpen -ge 0 -and $iStyleClose -gt $iStyleOpen){
  $regions += [pscustomobject]@{ Name = 'CSS'; Start = ($iStyleOpen + 2); End = $iStyleClose }
  $htmlStart = $iStyleClose + 2
} else { $htmlStart = 1 }
if($iScriptOpen -ge 0){
  $regions += [pscustomobject]@{ Name = 'HTML'; Start = $htmlStart; End = $iScriptOpen }
  if($iScriptClose -gt $iScriptOpen){
    $regions += [pscustomobject]@{ Name = 'JS'; Start = ($iScriptOpen + 2); End = $iScriptClose }
  } else {
    $regions += [pscustomobject]@{ Name = 'JS'; Start = ($iScriptOpen + 2); End = $total }
  }
} else {
  $regions += [pscustomobject]@{ Name = 'ALL'; Start = 1; End = $total }
}

$anchors = @()
for($i = 0; $i -lt $lines.Count; $i++){
  $m = [regex]::Match($lines[$i], '^\s*/\* ── (.+?) ── \*/\s*$')
  if($m.Success){ $anchors += [pscustomobject]@{ Line = $i + 1; Name = $m.Groups[1].Value } }
}
if($anchors.Count -eq 0){
  Write-Host '没有找到 /* ── 名称 ── */ 形式的锚点。' -ForegroundColor Yellow
  exit 1
}

$bar = '=' * 78
Write-Host ''
Write-Host $bar -ForegroundColor DarkGray
Write-Host ('  分区索引 · ' + (Split-Path -Leaf $File) + ' · ' + $total.ToString('N0') + ' 行 · ' + $anchors.Count + ' 个锚点') -ForegroundColor Cyan
Write-Host $bar -ForegroundColor DarkGray

$allRows = @()
foreach($r in $regions){
  if($r.End -lt $r.Start){ continue }
  $inRegion = @($anchors | Where-Object { $_.Line -ge $r.Start -and $_.Line -le $r.End } | Sort-Object Line)

  $rows = @()
  $segStart = $r.Start
  $segName  = '（未命名区段）'
  foreach($a in $inRegion){
    if($a.Line -gt $segStart){
      $rows += [pscustomobject]@{ Region = $r.Name; Start = $segStart; End = ($a.Line - 1); Name = $segName }
    }
    $segStart = $a.Line
    $segName  = $a.Name
  }
  $rows += [pscustomobject]@{ Region = $r.Name; Start = $segStart; End = $r.End; Name = $segName }
  foreach($x in $rows){ $x | Add-Member -NotePropertyName Span -NotePropertyValue ($x.End - $x.Start + 1) -Force }

  Write-Host ''
  Write-Host ('  [' + $r.Name + ' · L' + $r.Start + '-' + $r.End + ' · ' + ($r.End - $r.Start + 1).ToString('N0') + ' 行 · ' + $rows.Count + ' 段]') -ForegroundColor Yellow
  foreach($x in $rows){
    $pct = [math]::Round(100.0 * $x.Span / $total, 1)
    Write-Host ('    L' + $x.Start.ToString().PadLeft(4) + '-' + $x.End.ToString().PadLeft(4) + '  ' + $x.Span.ToString().PadLeft(4) + ' 行  ' + $pct.ToString('0.0').PadLeft(5) + '%  ' + $x.Name)
  }
  $allRows += $rows
}

Write-Host ''
$n = [math]::Min($Top, $allRows.Count)
Write-Host ('  最大的 ' + $n + ' 段（改动最可能波及的地方）：') -ForegroundColor Yellow
foreach($x in ($allRows | Sort-Object Span -Descending | Select-Object -First $n)){
  Write-Host ('    ' + $x.Region.PadRight(5) + $x.Span.ToString().PadLeft(4) + ' 行  L' + $x.Start + '-' + $x.End + '  ' + $x.Name)
}
Write-Host ''
exit 0