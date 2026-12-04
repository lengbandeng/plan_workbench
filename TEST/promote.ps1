param([switch]$Yes)

$ErrorActionPreference = 'Stop'

$TestDir   = $PSScriptRoot
$Root      = Split-Path -Parent $TestDir
$TestFile  = Join-Path $TestDir 'index.html'
$ProdFile  = Join-Path $Root 'index.html'
$ProdLog   = Join-Path $Root '更新日志.md'
$DraftLog  = Join-Path $TestDir 'CHANGELOG.md'
$VersionFile = Join-Path $TestDir 'VERSION.txt'
$Archive   = Join-Path $TestDir 'archive'

function Read-Text([string]$path){
  return [IO.File]::ReadAllText($path, [Text.Encoding]::UTF8)
}
function Write-Text([string]$path, [string]$text){
  [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding($false)))
}

if(-not (Test-Path $TestFile)){ throw '找不到 TEST/index.html' }
if(-not (Test-Path $ProdFile)){ throw '找不到正式版 index.html' }
if(-not (Test-Path $VersionFile)){ throw '找不到 TEST/VERSION.txt' }

$version = (Read-Text $VersionFile).Trim()
if(-not $version){ throw 'VERSION.txt 内容为空' }
$version = $version -replace '[^0-9A-Za-z\.\-_]', ''
if(-not $version){ throw 'VERSION.txt 版本号不合法' }

$html = Read-Text $TestFile
$marker = "const BUILD = 'test';"
$count = ([regex]::Matches($html, [regex]::Escape($marker))).Count
if($count -ne 1){ throw "测试版 BUILD 标记异常（找到 $count 处，应为 1），已中止" }
if($html -notmatch "const BUILD_VERSION = '[^']*';"){ throw '测试版缺少 BUILD_VERSION 标记，已中止' }

Write-Host ''
Write-Host "准备发布 v$version" -ForegroundColor Cyan
Write-Host "  测试版：$TestFile"
Write-Host "  正式版：$ProdFile"
Write-Host "  日志：  $ProdLog"
Write-Host ''

if(-not $Yes){
  $ans = Read-Host '确认发布请输入 Y（其它任意键取消）'
  if($ans -ne 'Y' -and $ans -ne 'y'){
    Write-Host '已取消，未改动任何文件。' -ForegroundColor Yellow
    exit 1
  }
}

New-Item -ItemType Directory -Force -Path $Archive | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupHtml = Join-Path $Archive "prod-$stamp.html"
Copy-Item -LiteralPath $ProdFile -Destination $backupHtml -Force
(Get-Item -LiteralPath $backupHtml).LastWriteTime = Get-Date

$backupLog = ''
if(Test-Path $ProdLog){
  $backupLog = Join-Path $Archive "更新日志-$stamp.md"
  Copy-Item -LiteralPath $ProdLog -Destination $backupLog -Force
  (Get-Item -LiteralPath $backupLog).LastWriteTime = Get-Date
}

$html = $html.Replace($marker, "const BUILD = 'prod';")
$html = [regex]::Replace($html, "const BUILD_VERSION = '[^']*';", "const BUILD_VERSION = '$version';")

$tmp = "$ProdFile.new"
Write-Text $tmp $html
Move-Item -LiteralPath $tmp -Destination $ProdFile -Force

# 发布后校验：BUILD 必须为 prod，版本号必须匹配；失败自动恢复备份
$check = Read-Text $ProdFile
if($check -notmatch "const BUILD = 'prod';" -or $check -notmatch [regex]::Escape("const BUILD_VERSION = '$version';")){
  Copy-Item -LiteralPath $backupHtml -Destination $ProdFile -Force
  throw '发布后校验失败，已自动恢复上一份正式版'
}

$merged = $false
if(Test-Path $DraftLog){
  $draft = (Read-Text $DraftLog).Trim()
  if($draft){
    if($draft -notmatch '^##\s'){
      $draft = "## v$version`r`n`r`n$draft"
    }
    $heading = ($draft -split "`r?`n")[0].Trim()
    $oldLog = if(Test-Path $ProdLog){ Read-Text $ProdLog } else { "# 更新日志`r`n`r`n<!-- NEW-RELEASES -->`r`n" }
    if($oldLog.Contains($heading)){
      Write-Host "提示：正式日志已包含「$heading」，本次跳过日志合并（避免重复）。" -ForegroundColor Yellow
    }elseif($oldLog.Contains('<!-- NEW-RELEASES -->')){
      $oldLog = $oldLog.Replace('<!-- NEW-RELEASES -->', "<!-- NEW-RELEASES -->`r`n`r`n$draft`r`n")
      Write-Text $ProdLog $oldLog
      $merged = $true
    }else{
      $oldLog = "# 更新日志`r`n`r`n<!-- NEW-RELEASES -->`r`n`r`n$draft`r`n`r`n---`r`n`r`n$oldLog"
      Write-Text $ProdLog $oldLog
      $merged = $true
    }
  }
}

$keep = 20
$prodBackups = @(Get-ChildItem $Archive -Filter 'prod-*.html' | Where-Object { $_.Name -match '^prod-\d{8}-\d{6}\.html$' } | Sort-Object Name -Descending)
if($prodBackups.Count -gt $keep){
  $prodBackups | Select-Object -Skip $keep | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force }
  Write-Host "已清理超过 $keep 份的旧正式版备份。" -ForegroundColor DarkGray
}
$logBackups = @(Get-ChildItem $Archive -Filter '更新日志-*.md' | Where-Object { $_.Name -match '^更新日志-\d{8}-\d{6}\.md$' } | Sort-Object Name -Descending)
if($logBackups.Count -gt $keep){
  $logBackups | Select-Object -Skip $keep | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force }
}

Write-Host ''
Write-Host "✅ 已发布 v$version" -ForegroundColor Green
Write-Host "   正式版：$ProdFile"
Write-Host "   备份：  $backupHtml"
if($backupLog){ Write-Host "   日志备份：$backupLog" }
Write-Host ("   日志合并：" + $(if($merged){ '已写入' } else { '未改动' }))
Write-Host ''
Write-Host '下一步：双击正式版 index.html 检查页面顶部没有「TEST 测试版」角标、页脚版本为 v' -NoNewline
Write-Host "$version。" -NoNewline
Write-Host ''