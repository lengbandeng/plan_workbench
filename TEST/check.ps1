# 基线自检 · 个人计划安排工作台
# 只回答一个问题：现在能不能安全地开始改 TEST\index.html？
# 只读，不修改任何文件。退出码 0 = 正常；1 = 有必须处理的问题。
# 由 check.cmd 调用，或直接 powershell -File TEST\check.ps1

param([string]$Root)

$ErrorActionPreference = 'Stop'
if(-not $Root){ $Root = Split-Path -Parent $PSScriptRoot }

$ProdFile = Join-Path $Root 'index.html'
$TestFile = Join-Path $Root 'TEST\index.html'
$VerFile  = Join-Path $Root 'TEST\VERSION.txt'
$Archive  = Join-Path $Root 'TEST\archive'

$errors = @()
$warns  = @()
$notes  = @()

function Add-Issue([string]$kind, [string]$msg){
  if($kind -eq 'ERR'){ $script:errors += $msg }
  elseif($kind -eq 'WARN'){ $script:warns += $msg }
  else { $script:notes += $msg }
}
function Read-Utf8([string]$p){ return [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8) }
function Get-ConstValues([string]$text, [string]$name){
  $pat = 'const\s+' + $name + "\s*=\s*'([^']*)'"
  $vals = @()
  foreach($m in [regex]::Matches($text, $pat)){ $vals += $m.Groups[1].Value }
  return ,$vals
}
function Test-MarkerLine([string]$line){
  $t = $line.Trim()
  if($t -match "^const BUILD = '[^']*';$"){ return $true }
  if($t -match "^const BUILD_VERSION = '[^']*';$"){ return $true }
  return $false
}
function Get-Git([string[]]$gitArgs){
  # 注意：$ErrorActionPreference='Stop' 时，native 命令往 stderr 写任何东西
  # （哪怕只是 git 的 CRLF 警告）都会抛 NativeCommandError 并终止脚本。
  # 这里临时降级，保证「检测不到 git」不会静默变成「以为没有手改」。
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

# ── 0. 文件是否在位 ─────────────────────────────────────────
$missing = @()
foreach($p in @($ProdFile, $TestFile, $VerFile)){
  if(-not (Test-Path -LiteralPath $p)){ $missing += $p }
}
if($missing.Count -gt 0){
  Write-Host ''
  Write-Host '  基线自检：找不到必需文件' -ForegroundColor Red
  foreach($p in $missing){ Write-Host ('    ' + $p) -ForegroundColor Red }
  Write-Host ''
  exit 1
}

$prodHtml = Read-Utf8 $ProdFile
$testHtml = Read-Utf8 $TestFile
$version  = (Read-Utf8 $VerFile).Trim()

$prodBuild = Get-ConstValues $prodHtml 'BUILD'
$testBuild = Get-ConstValues $testHtml 'BUILD'
$prodVer   = Get-ConstValues $prodHtml 'BUILD_VERSION'
$testVer   = Get-ConstValues $testHtml 'BUILD_VERSION'

$prodStat = Get-Item -LiteralPath $ProdFile
$testStat = Get-Item -LiteralPath $TestFile
$prodLines = [IO.File]::ReadAllLines($ProdFile, [Text.Encoding]::UTF8)
$testLines = [IO.File]::ReadAllLines($TestFile, [Text.Encoding]::UTF8)

# 正式版内容是否逐字节等于 archive 里某份快照。
# 命中说明「这是 promote/rollback 的正常产物」，可以豁免下面几条结构判定——
# 最早的 prod-v1.3-initial.html 里还没有 BUILD 常量，回滚到它不该被判成错误。
$prodHash = (Get-FileHash -LiteralPath $ProdFile -Algorithm SHA256).Hash
$archiveMatch = $null
if(Test-Path -LiteralPath $Archive){
  foreach($f in (Get-ChildItem -LiteralPath $Archive -Filter 'prod-*.html' -ErrorAction SilentlyContinue)){
    if((Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash -eq $prodHash){ $archiveMatch = $f.Name; break }
  }
}

# ── 1. 结构检查 ────────────────────────────────────────────
if($prodBuild.Count -ne 1){
  if($archiveMatch){
    Add-Issue 'WARN' ("正式版里 const BUILD 出现 " + $prodBuild.Count + " 处，但它与 archive\" + $archiveMatch + " 逐字节一致 → 是早于 BUILD 常量的旧版快照，属正常回滚态")
  } else {
    Add-Issue 'ERR' ("正式版 index.html 里 const BUILD 出现 " + $prodBuild.Count + " 处，应当恰好 1 处（正式版内容不像 promote 的产物）")
  }
} elseif($prodBuild[0] -ne 'prod'){
  Add-Issue 'ERR' ("正式版 BUILD = '" + $prodBuild[0] + "'，应当是 'prod'")
}

if($testBuild.Count -ne 1){
  Add-Issue 'ERR' ("测试版 TEST\index.html 里 const BUILD 出现 " + $testBuild.Count + " 处，promote.ps1 要求恰好 1 处，会拒绝发布")
} elseif($testBuild[0] -ne 'test'){
  Add-Issue 'ERR' ("测试版 BUILD = '" + $testBuild[0] + "'，应当是 'test'")
}

if($prodVer.Count -ne 1){
  if($archiveMatch){
    Add-Issue 'WARN' ("正式版里 const BUILD_VERSION 出现 " + $prodVer.Count + " 处，但与 archive\" + $archiveMatch + " 逐字节一致 → 旧版快照，属正常回滚态")
  } else {
    Add-Issue 'ERR' ("正式版 const BUILD_VERSION 出现 " + $prodVer.Count + " 处，应当恰好 1 处")
  }
} elseif($prodVer[0] -ne $version){
  Add-Issue 'WARN' ("正式版版本号 '" + $prodVer[0] + "' 与 TEST\VERSION.txt '" + $version + "' 不一致（如果 VERSION.txt 已提前改成下一个版本，这是正常的中间态）")
}

if($testVer.Count -ne 1){
  Add-Issue 'ERR' ("测试版 const BUILD_VERSION 出现 " + $testVer.Count + " 处，应当恰好 1 处")
} elseif($testVer[0] -ne ($version + '-dev')){
  Add-Issue 'WARN' ("测试版版本号 '" + $testVer[0] + "' 不等于 '" + $version + "-dev'")
}

# ── 2. 两版差异 ────────────────────────────────────────────
$cmp = @(Compare-Object -ReferenceObject $prodLines -DifferenceObject $testLines)
$prodOnly = @($cmp | Where-Object { $_.SideIndicator -eq '<=' } | ForEach-Object { $_.InputObject })
$testOnly = @($cmp | Where-Object { $_.SideIndicator -eq '=>' } | ForEach-Object { $_.InputObject })
$prodOnlyOther = @($prodOnly | Where-Object { -not (Test-MarkerLine $_) })
$testOnlyOther = @($testOnly | Where-Object { -not (Test-MarkerLine $_) })

$cleanBaseline = (($prodOnlyOther.Count -eq 0) -and ($testOnlyOther.Count -eq 0))

# 按行位置比对，得到「几行不同」——这才是文档里说的"两版差异 N 行"
$sameLen = ($prodLines.Count -eq $testLines.Count)
$lineDiff = -1
if($sameLen){
  $lineDiff = 0
  for($i = 0; $i -lt $prodLines.Count; $i++){
    if($prodLines[$i] -cne $testLines[$i]){ $lineDiff++ }
  }
}

if($testOnlyOther.Count -gt 0){
  Add-Issue 'NOTE' ("测试版比正式版多 " + $testOnlyOther.Count + " 行未发布改动（正常开发态；发布前跑 TEST\e2e\run.cmd 再 promote）")
}

# ── 3. 正式版改动来源（这是「手改正式版」唯一的拦截点） ──────
# $prodHash / $archiveMatch 已在第 1 节之前算好，这里不再重复计算
$inRepo = $false
if($null -ne (Get-Git @('rev-parse', '--is-inside-work-tree'))){ $inRepo = $true }

$dirtyAdded = $null
$dirtyRemoved = $null
if($inRepo){
  $ns = Get-Git @('diff', '--numstat', 'HEAD', '--', 'index.html')
  if($ns){
    $cols = ("$ns").Trim() -split "`t"
    if($cols.Count -ge 2){ $dirtyAdded = $cols[0]; $dirtyRemoved = $cols[1] }
  }
}

if($null -ne $dirtyAdded){
  if($cleanBaseline){
    Add-Issue 'NOTE' ("正式版有未提交改动（+" + $dirtyAdded + "/-" + $dirtyRemoved + " 行），但两版仍只差版本标记 → 像是刚 promote 或 rollback 完还没提交")
  } elseif($archiveMatch){
    Add-Issue 'WARN' ("正式版有未提交改动，内容与 archive\" + $archiveMatch + " 逐字节一致 → 回滚态，属于正常")
  } else {
    Add-Issue 'ERR' ("正式版有未提交改动（+" + $dirtyAdded + "/-" + $dirtyRemoved + " 行），但两版差异不止版本标记、也不等于任何 archive 快照 → 正式版疑似被手改")
  }
} else {
  if($cleanBaseline){
    Add-Issue 'NOTE' '正式版与上次提交一致，两版只差版本标记 → 基线干净'
  } else {
    Add-Issue 'NOTE' '正式版与上次提交一致（没有手改迹象）'
  }
}

# ── 4. 文档对账：STATE.md 里的自指字段 ───────────────────
# 「HEAD」写在被提交的文件里永远差一次提交（提交动作本身会改 HEAD），
# 所以 STATE.md 只记「代码基线」= 最后一次改动 index.html 的提交，它在提交前后都不变。
# 这里只报不修：该由 TEST\status.cmd 生成，不该手敲。
$stateFile = Join-Path $Root 'status\STATE.md'
if($inRepo -and (Test-Path -LiteralPath $stateFile)){
  $stateText = Read-Utf8 $stateFile
  $cbRaw = Get-Git @('log', '-1', '--format=%h', '--', 'index.html')
  $actualBase = ''
  if($cbRaw){ $actualBase = ("$cbRaw").Trim() }
  if($actualBase -ne ''){
    $bm = [regex]::Match($stateText, '\|\s*代码基线\s*\|\s*`([0-9a-fA-F]{7,40})`')
    if(-not $bm.Success){
      Add-Issue 'WARN' 'STATE.md 里没有可解析的「代码基线」行 → 跑 TEST\status.cmd，把「硬状态」表整段贴回去'
    } elseif($bm.Groups[1].Value -ne $actualBase){
      Add-Issue 'WARN' ('STATE.md 记的代码基线 ' + $bm.Groups[1].Value + ' ≠ 实际的 ' + $actualBase + ' → 跑 TEST\status.cmd 取新值')
    }
  }
  $tm = [regex]::Match($stateText, '\*\*最后更新\*\*：\s*(\d{4}-\d{2}-\d{2} \d{2}:\d{2})')
  if($tm.Success){
    $parsed = [datetime]::MinValue
    $ok = [datetime]::TryParseExact($tm.Groups[1].Value, 'yyyy-MM-dd HH:mm', [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$parsed)
    if($ok -and $parsed -gt (Get-Date).AddMinutes(2)){
      Add-Issue 'WARN' ('STATE.md「最后更新」写成了 ' + $tm.Groups[1].Value + '，晚于当前时间 → 手写错值，改成本次核对时刻')
    }
  }
}

# ── 5. 输出 ────────────────────────────────────────────────
$bar = '=' * 64
Write-Host ''
Write-Host $bar -ForegroundColor DarkGray
Write-Host '  基线自检 · 个人计划安排工作台' -ForegroundColor Cyan
Write-Host ('  根目录  ' + $Root)
Write-Host ('  时间    ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
Write-Host $bar -ForegroundColor DarkGray
Write-Host ''
Write-Host ('  正式版   index.html        BUILD=prod  ' + $prodVer[0] + '    ' + $prodStat.Length.ToString('N0') + ' B / ' + $prodLines.Count.ToString('N0') + ' 行')
Write-Host ('  测试版   TEST\index.html   BUILD=test  ' + $testVer[0] + '    ' + $testStat.Length.ToString('N0') + ' B / ' + $testLines.Count.ToString('N0') + ' 行')
Write-Host ('  待发布   TEST\VERSION.txt  ' + $version)
Write-Host ''
if($sameLen){
  Write-Host ('  两版差异：' + $lineDiff + ' 行不同')
} else {
  Write-Host ('  两版差异：行数不同（正式版 ' + $prodLines.Count + ' 行 / 测试版 ' + $testLines.Count + ' 行），按内容比对 ' + $cmp.Count + ' 条')
}
Write-Host ('    版本标记（BUILD / BUILD_VERSION）以外：正式版独有 ' + $prodOnlyOther.Count + ' 行 / 测试版独有 ' + $testOnlyOther.Count + ' 行')
Write-Host ''

if($errors.Count -gt 0){
  foreach($e in $errors){ Write-Host ('  [错误] ' + $e) -ForegroundColor Red }
}
if($warns.Count -gt 0){
  foreach($w in $warns){ Write-Host ('  [注意] ' + $w) -ForegroundColor Yellow }
}
foreach($n in $notes){ Write-Host ('  [OK]   ' + $n) -ForegroundColor Green }

Write-Host ''
if($errors.Count -gt 0){
  Write-Host ('  结论：基线异常，共 ' + $errors.Count + ' 个错误。先修好再动代码。') -ForegroundColor Red
  Write-Host ''
  Write-Host '  怎么修：'
  Write-Host '    正式版应该只由 TEST\promote.ps1 写入。如果是手改的，撤销它：'
  Write-Host '      git checkout -- index.html        （回到上次提交的样子）'
  Write-Host '    想回退到上一份 archive 快照，用 TEST\rollback.cmd。'
  Write-Host ''
  exit 1
}
$verdict = '基线正常，没有未发布的改动。可以开始改 TEST\index.html。'
if(-not $cleanBaseline){ $verdict = ('基线正常，当前有 ' + $testOnlyOther.Count + ' 行未发布的改动（在测试版里）。') }
if($warns.Count -gt 0){ $verdict = $verdict + '（另有 ' + $warns.Count + ' 条[注意]需要处理，见上）' }
if($warns.Count -gt 0){
  Write-Host ('  结论：' + $verdict) -ForegroundColor Yellow
} else {
  Write-Host ('  结论：' + $verdict) -ForegroundColor Green
}
Write-Host ''
exit 0
