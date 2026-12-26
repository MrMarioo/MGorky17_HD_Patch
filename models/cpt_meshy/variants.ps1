# variants.ps1 DIR out.png : BEFORE, A and B side by side; q1.png = front, q2.png = back, q3.png = face, three rows each
param($dir, $out)
Add-Type -AssemblyName System.Drawing
$px = [Drawing.GraphicsUnit]::Pixel
$b = New-Object Drawing.Bitmap 2100, 2560
$g = [Drawing.Graphics]::FromImage($b)
$g.Clear([Drawing.Color]::FromArgb(50, 50, 50))
$g.TextRenderingHint = 'AntiAliasGridFit'
$bold = New-Object Drawing.Font 'Segoe UI', 44, 'Bold', $px
$plain = New-Object Drawing.Font 'Segoe UI', 30, 'Regular', $px
$c = New-Object Drawing.StringFormat; $c.Alignment = 'Center'
$t = @(@('PRZED', 'w grze teraz'), @('PO, wersja A', 'jak z Meshy, jasna'), @('PO, wersja B', 'ciemniejsza, kolory jak w grze'))
$q = 1..3 | ForEach-Object { [Drawing.Image]::FromFile("$dir\q$_.png") }
for ($i = 0; $i -lt 3; $i++) {
    $br = if ($i) { [Drawing.Brushes]::LightGreen } else { [Drawing.Brushes]::White }
    $g.DrawString($t[$i][0], $bold, $br, (New-Object Drawing.RectangleF (700 * $i), 14, 700, 60), $c)
    $g.DrawString($t[$i][1], $plain, [Drawing.Brushes]::White, (New-Object Drawing.RectangleF (700 * $i), 70, 700, 45), $c)
    $g.DrawImage($q[0], (New-Object Drawing.Rectangle (700 * $i), 120, 350, 1000), (New-Object Drawing.Rectangle 325, (1000 * $i), 350, 1000), $px)
    $g.DrawImage($q[1], (New-Object Drawing.Rectangle (700 * $i + 350), 120, 350, 1000), (New-Object Drawing.Rectangle 325, (1000 * $i), 350, 1000), $px)
    $g.DrawImage($q[2], (New-Object Drawing.Rectangle (700 * $i + 10), 1140, 680, 680), (New-Object Drawing.Rectangle 0, (700 * $i), 700, 700), $px)
}
$c2 = $b.Clone((New-Object Drawing.Rectangle 0, 0, 2100, 1830), $b.PixelFormat)
$c2.Save($out)
