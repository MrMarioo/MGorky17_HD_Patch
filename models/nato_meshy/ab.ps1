# ab.ps1 DIR OUT : puts q1.png (front), q2.png (back) and q3.png (face) of DIR side by side for the packed model and both textures
param([string]$Dir, [string]$Out)
Add-Type -AssemblyName System.Drawing
$px = [Drawing.GraphicsUnit]::Pixel
$b = New-Object Drawing.Bitmap 2760, 1830
$g = [Drawing.Graphics]::FromImage($b)
$g.Clear([Drawing.Color]::FromArgb(50, 50, 50))
$g.TextRenderingHint = 'AntiAliasGridFit'
$bold = New-Object Drawing.Font 'Segoe UI', 44, 'Bold', $px
$plain = New-Object Drawing.Font 'Segoe UI', 30, 'Regular', $px
$c = New-Object Drawing.StringFormat; $c.Alignment = 'Center'
$t = @(@('PRZED', 'w grze teraz'), @('PO, wersja A', 'jak z Meshy, jasna'), @('PO, wersja B', 'ciemniejsza, kolory jak w grze'))
$q = 1..3 | ForEach-Object { [Drawing.Image]::FromFile("$Dir\q$_.png") }
for ($i = 0; $i -lt 3; $i++) {
    $br = if ($i) { [Drawing.Brushes]::LightGreen } else { [Drawing.Brushes]::White }
    $g.DrawString($t[$i][0], $bold, $br, (New-Object Drawing.RectangleF (920 * $i), 14, 920, 60), $c)
    $g.DrawString($t[$i][1], $plain, [Drawing.Brushes]::White, (New-Object Drawing.RectangleF (920 * $i), 70, 920, 45), $c)
    $g.DrawImage($q[0], (New-Object Drawing.Rectangle (920 * $i), 120, 460, 1000), (New-Object Drawing.Rectangle 270, (1000 * $i), 460, 1000), $px)
    $g.DrawImage($q[1], (New-Object Drawing.Rectangle (920 * $i + 460), 120, 460, 1000), (New-Object Drawing.Rectangle 270, (1000 * $i), 460, 1000), $px)
    $g.DrawImage($q[2], (New-Object Drawing.Rectangle (920 * $i + 120), 1140, 680, 680), (New-Object Drawing.Rectangle 0, (700 * $i), 700, 700), $px)
}
$b.Save($Out)
