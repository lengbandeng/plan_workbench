# 状态快照 · 个人计划安排工作台
# 输出一段可以直接粘贴到 status\STATE.md「硬状态」表的 markdown，省掉手敲数字。
# 只读，不修改任何文件。
#   powershell -File TEST\status.ps1            生成 markdown 表
#   powershell -File TEST\status.ps1 -Compact   只输出一行摘要（run.cmd 跑完测试后调用）

param([switch]$Compact, [string]$Root)

$ErrorActionPreference = 'Stop'
if(-not $Root){ $Root = Split-Path -Parent $PSScriptRoot }

$ProdFile = Join-Path $Root 'index.html'
$TestFile = Join-Path $Root 'TEST\index.html'
$VerFile  = Join-Path $Root 'TEST\VERSION.txt'
$Archive  = Join-Path $Root 'TEST\archive'
$SpecDir  = Join-Path $Root 'TEST\e2e\specs'

function Read-Utf8([string]$p){ return [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8) }
function Get-ConstValue([string]$text, [string]$name, [string]$fallback){
  $pat = 'const\s+' + $name + "\s*=\s*'([^']*)'"
  $m = [regex]::Match($text, $pat)
  if($m.Success){ return $m.Groups[1].Value }
  return $fallback
}
function Get-Git([string[]]$gitArgs){
  # native 命令的 stderr 在 $ErrorActionPreference='Stop' 下会抛异常，临时降级
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $code = -1
  $out = $null
  try {
    $out = & git -C $Root @gitArgs 2>$null
    $code = $LASTEXITCODE
  } catch {
    $out = $null
    $code = -1
  } finally {
    $ErrorActionPreference = $prev
  }
  if($code -ne 0){ return $null }
  return $out
}

if(-not (Test-Path -LiteralPath $ProdFile)){ Write-Host ('找不到正式版：' + $ProdFile) -ForegroundColor Red; exit 1 }
if(-not (Test-Path -LiteralPath $TestFile)){ Write-Host ('找不到测试版：' + $TestFile) -ForegroundColor Red; exit 1 }

$prodHtml  = Read-Utf8 $ProdFile
$testHtml  = Read-Utf8 $TestFile
$version   = '（缺失）'
if(Test-Path -LiteralPath $VerFile){ $version = (Read-Utf8 $VerFile).Trim() }

$prodVer = Get-ConstValue $prodHtml 'BUILD_VERSION' '（未找到）'
$testVer = Get-ConstValue $testHtml 'BUILD_VERSION' '（未找到）'

$prodStat  = Get-Item -LiteralPath $ProdFile
$testStat  = Get-Item -LiteralPath $TestFile
$prodLines = [IO.File]::ReadAllLines($ProdFile, [Text.Encoding]::UTF8)
$testLines = [IO.File]::ReadAllLines($TestFile, [Text.Encoding]::UTF8)

$cmp = @(Compare-Object -ReferenceObject $prodLines -DifferenceObject $testLines)

# archive 分类：prod-*.html 通配会把 before-rollback 和 initial 一起算进来，必须按正则分开
$arcAll = @(); $arcSnap = 0; $arcRollback = 0; $arcInitial = 0; $arcLog = 0
if(Test-Path -LiteralPath $Archive){
  $arcAll = @(Get-ChildItem -LiteralPath $Archive -File -ErrorAction SilentlyContinue)
  foreach($f in $arcAll){
    if($f.Name -match '^prod-\d{8}-\d{6}\.html$'){ $arcSnap++ }
    elseif($f.Name -like 'prod-before-rollback-*.html'){ $arcRollback++ }
    elseif($f.Name -like 'prod-v*.html'){ $arcInitial++ }
    elseif($f.Name -like '更新日志-*.md'){ $arcLog++ }
  }
}

# 回归测试项数：解析 specs 里每个用例的 name: 行（与 run.js 的注册方式对应）
$specFiles = @(); $testCount = 0
if(Test-Path -LiteralPath $SpecDir){
  $specFiles = @(Get-ChildItem -LiteralPath $SpecDir -Filter '*.js' -File -ErrorAction SilentlyContinue | Sort-Object Name)
  foreach($f in $specFiles){
    $t = Read-Utf8 $f.FullName
    $testCount += ([regex]::Matches($t, "(?m)^\s*name:\s*['`"]")).Count
  }
}

# git
$headShort = '（不是 git 仓库）'
$headWhen  = ''
$codeBase  = '（不是 git 仓库）'
$codeBaseWhen = ''
$dirty     = 0
$inRepo    = $false
if($null -ne (Get-Git @('rev-parse', '--is-inside-work-tree'))){
  $inRepo = $true
  $h = Get-Git @('log', '-1', '--format=%h|%ad', '--date=format:%Y-%m-%d %H:%M')
  if($h){
    $hp = ("$h").Trim() -split '\|'
    $headShort = $hp[0]
    if($hp.Count -ge 2){ $headWhen = $hp[1] }
  }
  # 代码基线 = 最后一次改动 index.html 的提交（提交文档前后都不变，因此可核对）。
  # 不用 HEAD：这份产物要贴进 STATE.md 再提交，而提交动作本身会改变 HEAD，
  # 记 HEAD 必然「写完就过期」（2026-12-06 踩过：矫正过一次，提交后又错）。
  $cb = Get-Git @('log', '-1', '--format=%h|%ad', '--date=format:%Y-%m-%d %H:%M', '--', 'index.html')
  if($cb){
    $cbp = ("$cb").Trim() -split '\|'
    $codeBase = $cbp[0]
    if($cbp.Count -ge 2){ $codeBaseWhen = $cbp[1] }
  }
  $st = Get-Git @('status', '--porcelain')
  if($st){ $dirty = @($st).Count } else { $dirty = 0 }
}

# 「两版差异 N 行」按行位置比对，与文档口径一致（Compare-Object 会把改前改后各记一条）
$sameLen = ($prodLines.Count -eq $testLines.Count)
$lineDiff = -1
$onlyMarkers = $false
if($sameLen){
  $lineDiff = 0
  $onlyMarkers = $true
  for($i = 0; $i -lt $prodLines.Count; $i++){
    if($prodLines[$i] -cne $testLines[$i]){
      $lineDiff++
      $t = $prodLines[$i].Trim()
      if($t -notmatch "^const BUILD(_VERSION)? = '[^']*';$"){ $onlyMarkers = $false }
    }
  }
}

if(-not $sameLen){
  $diffText = ('行数不同（正式版 ' + $prodLines.Count + ' 行 / 测试版 ' + $testLines.Count + ' 行）')
} elseif($onlyMarkers){
  $diffText = ('' + $lineDiff + ' 行（仅 `BUILD` / `BUILD_VERSION`）')
} else {
  $diffText = ('' + $lineDiff + ' 行（含未发布改动）')
}
$diffCompact = $diffText
if(-not $sameLen){ $diffCompact = '行数不同' }
$arcText = ('' + $arcAll.Count + ' 个文件：' + $arcSnap + ' 份快照 + ' + $arcRollback + ' 份回滚前备份 + ' + $arcInitial + ' 份初始版 + ' + $arcLog + ' 份日志')
$testText = ('' + $specFiles.Count + ' 组 ' + $testCount + ' 项')
$workText = '干净'
if($dirty -gt 0){ $workText = ('' + $dirty + ' 个文件已改未提交') }

if($Compact){
  Write-Host ('  快照  正式版 ' + $prodVer + ' (' + $prodStat.Length.ToString('N0') + ' B / ' + $prodLines.Count.ToString('N0') + ' 行) · 测试版 ' + $testVer + ' (' + $testStat.Length.ToString('N0') + ' B / ' + $testLines.Count.ToString('N0') + ' 行) · 两版差异 ' + $diffCompact)
  Write-Host ('         archive ' + $arcAll.Count + ' 个 · 回归测试 ' + $testText + ' · 代码基线 ' + $codeBase + ' · 工作区 ' + $workText)
  exit 0
}

Write-Host ''
Write-Host ('<!-- 由 TEST\status.ps1 生成 · ' + (Get-Date -Format 'yyyy-MM-dd HH:mm') + ' -->')
Write-Host '| 项 | 值 |'
Write-Host '|---|---|'
Write-Host ('| 正式版 | `index.html` · `BUILD=''prod''` · `' + $prodVer + '` · ' + $prodStat.Length.ToString('N0') + ' B / ' + $prodLines.Count.ToString('N0') + ' 行 |')
Write-Host ('| 测试版 | `TEST\index.html` · `BUILD=''test''` · `' + $testVer + '` · ' + $testStat.Length.ToString('N0') + ' B / ' + $testLines.Count.ToString('N0') + ' 行 |')
Write-Host ('| 两版差异 | ' + $diffText + ' |')
Write-Host ('| 版本号文件 | `TEST\VERSION.txt` = `' + $version + '` |')
Write-Host ('| archive | ' + $arcText + ' |')
Write-Host ('| 回归测试 | ' + $testText + '（解析 `TEST\e2e\specs`） |')
if($inRepo){
  Write-Host ('| 代码基线 | `' + $codeBase + '`' + $(if($codeBaseWhen){ '（' + $codeBaseWhen + '）' } else { '' }) + ' · 最后一次改动 `index.html` 的提交；不记 HEAD（HEAD 每次提交都变，写进去必然过期） |')
}
Write-Host ('| 工作区 | ' + $workText + ' |')
Write-Host ''
exit 0
