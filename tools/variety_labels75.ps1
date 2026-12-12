Add-Type -AssemblyName System.Drawing
$recordDir = Join-Path (Get-Location) 'output/variety-2026-12-12'
$renderLabel = if ($args[0]) { $args[0] } else { 'final' }
$sceneIds = if ($args[1]) { $args[1].Split(',') } else { @('lake','shipyard','snowfair') }
$captionFont = New-Object System.Drawing.Font('Meiryo', 15)
$noteFont = New-Object System.Drawing.Font('Meiryo', 11)
$ink = [System.Drawing.Brushes]::DarkSlateGray
foreach ($sceneId in $sceneIds) {
  $targetPath = Join-Path $recordDir "compare-$renderLabel-$sceneId.png"
  if (Test-Path -LiteralPath $targetPath) { throw "Already exists: $targetPath" }
  $bitmap = [System.Drawing.Bitmap]::FromFile((Join-Path $recordDir "cpu-$renderLabel-$sceneId.bmp"))
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $beforeStage = Get-Content -Raw -Encoding UTF8 (Join-Path $recordDir "before-picture-$sceneId.json") | ConvertFrom-Json
  $afterStage = Get-Content -Raw -Encoding UTF8 (Join-Path $recordDir "after-$renderLabel-picture-$sceneId.json") | ConvertFrom-Json
  $graphics.DrawString(($beforeStage.report.modeLabel + ' / 同じ文・seed 1 / 実際の部品の形をCPU描画'), $captionFont, $ink, 18, 12)
  foreach ($topView in @(0,1)) {
    $viewName = if ($topView -eq 1) { '上から' } else { '斜めから' }
    $graphics.DrawString(('前：' + $beforeStage.report.layoutName + '（' + $viewName + '）'), $noteFont, $ink, 18, (58 + 500 * $topView))
    $graphics.DrawString(('後：' + $afterStage.report.layoutName + '（' + $viewName + '）'), $captionFont, $ink, 818, (58 + 500 * $topView))
  }
  $graphics.DrawString('模様・モデル差替え・影は省略。製品画面の撮影ではありません。', $noteFont, $ink, 18, 1032)
  $bitmap.Save($targetPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose()
  $bitmap.Dispose()
}
$captionFont.Dispose()
$noteFont.Dispose()
