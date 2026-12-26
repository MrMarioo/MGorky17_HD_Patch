param($in, $out, $cell, $rows, $cols)
Add-Type -AssemblyName System.Drawing
$i = [Drawing.Image]::FromFile($in)
$r = $rows.Split(';'); $c = $cols.Split(';'); $h = 44; $cell = [int]$cell
$b = New-Object Drawing.Bitmap $i.Width, ($i.Height + $h * ($r.Count + 1))
$g = [Drawing.Graphics]::FromImage($b)
$g.TextRenderingHint = 'AntiAliasGridFit'
$g.Clear([Drawing.Color]::FromArgb(24, 24, 24))
$f = New-Object Drawing.Font 'Segoe UI', 18, ([Drawing.FontStyle]::Bold)
$w = [Drawing.Brushes]::White; $y = [Drawing.Brushes]::Gold
for ($k = 0; $k -lt $r.Count; $k++) {
    $t = $h + $k * ($cell + $h)
    $g.DrawString($r[$k], $f, $y, 12, $t + 5)
    $g.DrawImage($i, (New-Object Drawing.Rectangle 0, ($t + $h), $i.Width, $cell), 0, ($k * $cell), $i.Width, $cell, 'Pixel')
}
for ($k = 0; $k -lt $c.Count; $k++) { $g.DrawString($c[$k], $f, $w, $k * $cell + 12, 5) }
$i.Dispose()
$b.Save($out)
