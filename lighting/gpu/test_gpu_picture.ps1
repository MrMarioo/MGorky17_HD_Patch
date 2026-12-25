# Usage: test_gpu_picture.ps1 out.png columns cellWidth cellHeight "file|label" ...   (contact sheet, row by row)
param($out, [int]$cols, [int]$w, [int]$h)
Add-Type -AssemblyName System.Drawing; $n = $args.Count; $rows = [Math]::Ceiling($n / $cols); $top = 26
$r = New-Object Drawing.Bitmap ($cols * $w), ($rows * ($h + $top)); $g = [Drawing.Graphics]::FromImage($r); $g.Clear([Drawing.Color]::FromArgb(30, 30, 30)); $g.InterpolationMode = 'HighQualityBicubic'; $f = New-Object Drawing.Font 'Arial', 12, ([Drawing.FontStyle]::Bold)
for ($i = 0; $i -lt $n; $i++) { $p = $args[$i].Split('|'); $x = ($i % $cols) * $w; $y = [Math]::Floor($i / $cols) * ($h + $top); $m = [Drawing.Image]::FromFile((Resolve-Path $p[0])); $g.DrawImage($m, $x, $y + $top, $w, $h); $m.Dispose(); $g.DrawString($p[1], $f, [Drawing.Brushes]::White, $x + 4, $y + 3) }
$g.Dispose(); $r.Save($out); "$out $($r.Width)x$($r.Height)"
