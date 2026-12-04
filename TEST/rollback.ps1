param([switch]$Yes)

$ErrorActionPreference = 'Stop'

$TestDir  = $PSScriptRoot
$Root     = Split-Path -Parent $TestDir
$ProdFile = Join-Path $Root 'index.html'
$ProdLog  = Join-Path $Root '更新日志.md'
$Archive  = Join-Path $TestDir 'archive'

if(-not (Test-Path $ProdFile)){ throw '找不到正式版 index.html' }

$items = @(Get-ChildItem $Archive -Filter 'prod-*.html' | Where-Object { $_.Name -match '^prod-\d{8}-\d{6}\.html$' } | Sort-Object Name -Descending)
if($items.Count -eq 0){ throw '没有可回滚的正式版备份（archive 里没有 prod-*.html）' }

$latest = $items[0]
Write-Host ''
Write-Host '即将回滚到：' -ForegroundColor Cyan
Write-Host "  文件：$($latest.Name)"
Write-Host "  时间：$($latest.LastWriteTime)"
Write-Host "  正式版：$ProdFile"
Write-Host ''

if(-not $Yes){
  $ans = Read-Host '确认回滚请输入 Y（其它任意键取消）'
  if($ans -ne 'Y' -and $ans -ne 'y'){
    Write-Host '已取消，未改动任何文件。' -ForegroundColor Yellow
    exit 1
  }
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$before = Join-Path $Archive "prod-before-rollback-$stamp.html"
Copy-Item -LiteralPath $ProdFile -Destination $before -Force
Copy-Item -LiteralPath $latest.FullName -Destination $ProdFile -Force

$logStamp = [regex]::Match($latest.Name, '\d{8}-\d{6}').Value
$logBackup = Join-Path $Archive "更新日志-$logStamp.md"
if(Test-Path $logBackup){
  Copy-Item -LiteralPath $logBackup -Destination $ProdLog -Force
  Write-Host '日志已一并恢复。'
}else{
  Write-Host '提示：没有找到配套日志备份，仅恢复 index.html。' -ForegroundColor Yellow
}

Write-Host ''
Write-Host '✅ 已回滚到上一份正式版。' -ForegroundColor Green
Write-Host "   回滚前的版本已备份：$before"
Write-Host '   请打开正式版 index.html 确认页面与数据正常；确认无误后可重新发布。'
Write-Host ''