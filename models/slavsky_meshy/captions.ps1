# joins picture rows with captions: -rows "file|label;file|label" -cols "a,b,c" -cell width of a column -out file
param($rows,$cols,$cell,$out)
Add-Type -AssemblyName System.Drawing
$cell = [int]$cell
$list = @($rows.Split(';') | ForEach-Object { ,$_.Split('|') })
$names = $cols.Split(',')
$left = 250
$top = 80
$height = $top
foreach ($p in $list) { $m = [Drawing.Image]::FromFile($p[0]); $height += $m.Height; $m.Dispose() }
$r = New-Object Drawing.Bitmap ($left + $names.Count * $cell), $height
$g = [Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50,50,50))
$g.TextRenderingHint = 'AntiAliasGridFit'
$px = [Drawing.GraphicsUnit]::Pixel
$bold = New-Object Drawing.Font 'Segoe UI',42,'Bold',$px
$small = New-Object Drawing.Font 'Segoe UI',26,'Regular',$px
$head = New-Object Drawing.Font 'Segoe UI',34,'Regular',$px
$c = New-Object Drawing.StringFormat
$c.Alignment = 'Center'
$y = $top
foreach ($p in $list) {
    $m = [Drawing.Image]::FromFile($p[0])
    $g.DrawImage($m, $left, $y, $m.Width, $m.Height)
    $mid = $y + $m.Height / 2 - 60
    $brush = [Drawing.Brushes]::LightGreen
    if ($p[1] -eq 'PRZED') { $brush = [Drawing.Brushes]::White }
    $g.DrawString($p[1], $bold, $brush, (New-Object Drawing.RectangleF 0, $mid, $left, 60), $c)
    if ($p.Count -gt 2) { $g.DrawString($p[2], $small, $brush, (New-Object Drawing.RectangleF 0, ($mid + 60), $left, 120), $c) }
    $y += $m.Height
    $m.Dispose()
}
for ($i = 0; $i -lt $names.Count; $i++) {
    $g.DrawString($names[$i], $head, [Drawing.Brushes]::White, (New-Object Drawing.RectangleF ($left + $i * $cell), 18, $cell, 50), $c)
}
$r.Save($out)
