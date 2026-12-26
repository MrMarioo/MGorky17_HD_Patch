# labels.ps1 in.png out.png CELL "row|row" "column|column" : adds a bar with column names and row names to a preview grid
param([string]$In, [string]$Out, [int]$Cell, [string]$Rows, [string]$Columns)
Add-Type -AssemblyName System.Drawing
$bar = 54
$src = [Drawing.Image]::FromFile($In)
$bmp = New-Object Drawing.Bitmap $src.Width, ($src.Height + $bar)
$g = [Drawing.Graphics]::FromImage($bmp)
$g.TextRenderingHint = 'AntiAlias'
$g.Clear([Drawing.Color]::FromArgb(28, 28, 28))
$g.DrawImage($src, 0, $bar, $src.Width, $src.Height)
$font = New-Object Drawing.Font 'Segoe UI', 20, ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
$big = New-Object Drawing.Font 'Segoe UI', 28, ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
$i = 0
foreach ($c in $Columns.Split('|')) {
    $w = $g.MeasureString($c, $font).Width
    $g.DrawString($c, $font, [Drawing.Brushes]::White, $i * $Cell + ($Cell - $w) / 2, 13)
    $i++
}
$i = 0
foreach ($r in $Rows.Split('|')) {
    $y = $bar + $i * $Cell
    if ($i) { $g.FillRectangle([Drawing.Brushes]::Black, 0, $y - 2, $src.Width, 4) }
    $s = $g.MeasureString($r, $big)
    $g.FillRectangle((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(170, 0, 0, 0))), 0, $y + 4, $s.Width + 16, $s.Height + 6)
    $g.DrawString($r, $big, [Drawing.Brushes]::Gold, 8, $y + 7)
    $i++
}
$g.Dispose()
$src.Dispose()
$bmp.Save($Out, [Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
