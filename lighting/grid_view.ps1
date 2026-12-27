# grid_view.ps1 IN.json OUT.png : draws points (x, y, colour) and texts on a background, for grid_view.js
param([string]$in, [string]$out, [double]$scale = 1)
Add-Type -AssemblyName System.Drawing
$j = Get-Content -LiteralPath $in -Raw | ConvertFrom-Json
$m = [Drawing.Image]::FromFile($j.bg); $b = New-Object Drawing.Bitmap ([int]($m.Width * $scale)), ([int]($m.Height * $scale)); $g = [Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'AntiAlias'
$g.ScaleTransform($scale, $scale); $g.DrawImage($m, 0, 0, $m.Width, $m.Height)
foreach ($p in $j.p) { $c = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($p[2])); $r = $p[3]; $g.FillEllipse($c, [float]($p[0] - $r), [float]($p[1] - $r), [float](2 * $r), [float](2 * $r)) }
$f = New-Object Drawing.Font 'Segoe UI Semibold', (11 / [math]::Max(.6, $scale))
foreach ($t in $j.t) { $g.DrawString($t[2], $f, [Drawing.Brushes]::Black, [float]($t[0] + 1), [float]($t[1] + 1)); $g.DrawString($t[2], $f, [Drawing.Brushes]::White, [float]$t[0], [float]$t[1]) }
$g.Dispose(); $m.Dispose(); $b.Save($out); $b.Dispose()
