param($dir,$out)
Add-Type -AssemblyName System.Drawing
$names = 'n1','n2','n3','n4'
$labels = 'głowa: spoczynek, atak','broń w dłoniach: atak, klęczy','plecy: spoczynek, klęczy','nogi: chód, klęczy'
$s = 640
$r = New-Object Drawing.Bitmap (130 + 4 * $s), (4 * $s + 140)
$g = [Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50,50,50))
$g.TextRenderingHint = 'AntiAliasGridFit'
$px = [Drawing.GraphicsUnit]::Pixel
$f = New-Object Drawing.Font 'Segoe UI',34,'Bold',$px
$f2 = New-Object Drawing.Font 'Segoe UI',34,'Regular',$px
$c = New-Object Drawing.StringFormat
$c.Alignment = 'Center'
for ($i = 0; $i -lt 4; $i++) {
    $x = 130 + ($i % 2) * 2 * $s
    $y = 70 + [Math]::Floor($i / 2) * (2 * $s + 70)
    $m = [Drawing.Image]::FromFile("$dir\$($names[$i]).png")
    $g.DrawImage($m, $x, $y, 2 * $s, 2 * $s)
    $m.Dispose()
    $g.DrawString($labels[$i], $f2, [Drawing.Brushes]::White, (New-Object Drawing.RectangleF $x, ($y - 58), (2 * $s), 50), $c)
    if ($i % 2 -eq 0) {
        $g.DrawString('PRZED', $f, [Drawing.Brushes]::White, 4, ($y + $s / 2))
        $g.DrawString('PO', $f, [Drawing.Brushes]::LightGreen, 34, ($y + $s * 1.5))
    }
}
$r.Save($out)
