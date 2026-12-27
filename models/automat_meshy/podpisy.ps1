param($in, $out, $captions)
Add-Type -AssemblyName System.Drawing
$c = Get-Content -Raw -Encoding UTF8 $captions | ConvertFrom-Json
$i = [Drawing.Image]::FromFile($in)
$h = $i.Height / $c.rows.Count
$w = $i.Width / $c.columns.Count
$r = New-Object Drawing.Bitmap ($i.Width + 290), ($i.Height + 70)
$g = [Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50, 50, 50))
$g.TextRenderingHint = 'AntiAliasGridFit'
$g.DrawImage($i, 290, 70, $i.Width, $i.Height)
$px = [Drawing.GraphicsUnit]::Pixel
$big = New-Object Drawing.Font 'Segoe UI', 36, 'Bold', $px
$small = New-Object Drawing.Font 'Segoe UI', 26, 'Regular', $px
$k = 0
foreach ($t in $c.rows) {
    $b = [Drawing.Brushes]::LightGreen
    if ($t[0] -eq 'PRZED') { $b = [Drawing.Brushes]::White }
    $g.DrawString($t[0], $big, $b, 20, (70 + $h * ($k + 0.5) - 45))
    $g.DrawString($t[1], $small, [Drawing.Brushes]::White, 20, (70 + $h * ($k + 0.5) + 5))
    $k++
}
$s = New-Object Drawing.StringFormat
$s.Alignment = 'Center'
$k = 0
foreach ($t in $c.columns) {
    $g.DrawString($t, $small, [Drawing.Brushes]::White, (New-Object Drawing.RectangleF (290 + $k * $w), 18, $w, 50), $s)
    $k++
}
$r.Save($out)
