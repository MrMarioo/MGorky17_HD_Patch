# draw_shapes.ps1 IN.json OUT.png : draws lines, dots and texts on a picture, for lamp_try.js and painted_light.js
param([string]$in, [string]$out)
Add-Type -AssemblyName System.Drawing
$j = Get-Content -LiteralPath $in -Raw -Encoding UTF8 | ConvertFrom-Json
$m = [Drawing.Image]::FromFile($j.bg); $b = New-Object Drawing.Bitmap $m.Width, $m.Height; $g = [Drawing.Graphics]::FromImage($b)
$g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'; $g.DrawImage($m, 0, 0, $m.Width, $m.Height); $m.Dispose()
foreach ($l in $j.lines) {
    $n = $l.p.Count / 2; $q = New-Object 'Drawing.PointF[]' $n
    for ($i = 0; $i -lt $n; $i++) { $q[$i] = New-Object Drawing.PointF ([float]$l.p[2 * $i]), ([float]$l.p[2 * $i + 1]) }
    $pen = New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml($l.c)), ([float]$l.w)
    if ($l.dash) { $pen.DashStyle = 'Dash' }
    if ($l.arrow) { $pen.CustomEndCap = New-Object Drawing.Drawing2D.AdjustableArrowCap 4, 5 }
    if ($n -gt 1) { $g.DrawLines($pen, $q) }
    $pen.Dispose()
}
foreach ($d in $j.dots) {
    if ($d.fill) { $s = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($d.fill)); $g.FillEllipse($s, [float]($d.x - $d.r), [float]($d.y - $d.r), [float](2 * $d.r), [float](2 * $d.r)); $s.Dispose() }
    if ($d.line) { $pen = New-Object Drawing.Pen ([Drawing.ColorTranslator]::FromHtml($d.line)), 2; if ($d.dash) { $pen.DashStyle = 'Dash' }; $g.DrawEllipse($pen, [float]($d.x - $d.r), [float]($d.y - $d.r), [float](2 * $d.r), [float](2 * $d.r)); $pen.Dispose() }
}
foreach ($t in $j.texts) {
    $f = New-Object Drawing.Font 'Segoe UI Semibold', ([float]$t.size), ([Drawing.FontStyle]::Regular), ([Drawing.GraphicsUnit]::Pixel)
    $x = [float]$t.x; $y = [float]$t.y
    if ($t.mid) { $z = $g.MeasureString($t.s, $f); $x -= $z.Width / 2; $y -= $z.Height / 2 }
    if ($t.shade) { $g.DrawString($t.s, $f, [Drawing.Brushes]::Black, $x + 1, $y + 1) }
    $s = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($t.c)); $g.DrawString($t.s, $f, $s, $x, $y); $s.Dispose(); $f.Dispose()
}
$g.Dispose(); $b.Save($out, [Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
