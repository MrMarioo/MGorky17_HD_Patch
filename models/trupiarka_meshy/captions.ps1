param($in, $out, [string[]]$rows, [string[]]$columns)
Add-Type -AssemblyName System.Drawing
$i = [Drawing.Image]::FromFile($in)
$left = if ($rows) { 330 } else { 0 }
$n = [Math]::Max(1, $rows.Count)
$h = $i.Height / $n
$r = New-Object Drawing.Bitmap ($i.Width + $left), ($i.Height + 70)
$g = [Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50, 50, 50))
$g.TextRenderingHint = 'AntiAliasGridFit'
$g.DrawImage($i, $left, 70, $i.Width, $i.Height)
$px = [Drawing.GraphicsUnit]::Pixel
$f = New-Object Drawing.Font 'Segoe UI', 36, 'Bold', $px
$f2 = New-Object Drawing.Font 'Segoe UI', 28, 'Regular', $px
for ($k = 0; $k -lt $rows.Count; $k++) {
    $t = $rows[$k].Split('|')
    $y = 70 + $h * ($k + 0.5) - 40
    $b = if ($k) { [Drawing.Brushes]::LightGreen } else { [Drawing.Brushes]::White }
    $g.DrawString($t[0], $f, $b, 20, $y)
    $g.DrawString($t[1], $f2, [Drawing.Brushes]::White, 20, ($y + 50))
}
$s = New-Object Drawing.StringFormat
$s.Alignment = 'Center'
$c = $i.Width / $columns.Count
for ($k = 0; $k -lt $columns.Count; $k++) {
    $box = New-Object Drawing.RectangleF ($left + $k * $c), 16, $c, 50
    $g.DrawString($columns[$k], $f2, [Drawing.Brushes]::White, $box, $s)
}
$r.Save($out)
