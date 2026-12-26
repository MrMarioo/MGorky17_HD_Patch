param($dir, $out)
Add-Type -AssemblyName System.Drawing
$px = [Drawing.GraphicsUnit]::Pixel
$bold = New-Object Drawing.Font 'Segoe UI', 32, 'Bold', $px
$plain = New-Object Drawing.Font 'Segoe UI', 30, 'Regular', $px
$centre = New-Object Drawing.StringFormat
$centre.Alignment = 'Center'
$white = [Drawing.Brushes]::White
$green = [Drawing.Brushes]::LightGreen

function New-Sheet($w, $h) {
    $b = New-Object Drawing.Bitmap $w, $h
    $g = [Drawing.Graphics]::FromImage($b)
    $g.Clear([Drawing.Color]::FromArgb(50, 50, 50))
    $g.TextRenderingHint = 'AntiAliasGridFit'
    return $b, $g
}

$poses = 'spoczynek', 'chód', 'chód, druga noga', 'płacz, początek', 'płacz'
foreach ($p in @(@('v1', 'girl_przed_po.png'), @('v2', 'girl_przed_po_tyl.png'))) {
    $m = [Drawing.Image]::FromFile("$dir\$($p[0]).png")
    $b, $g = New-Sheet ($m.Width + 170) ($m.Height + 60)
    $g.DrawImage($m, 170, 60, $m.Width, $m.Height)
    $rows = @(@('PRZED', '', $white), @('PO, A', 'jak z Meshy', $green), @('PO, B', 'ciemniejsza', $green))
    for ($i = 0; $i -lt 3; $i++) {
        $g.DrawString($rows[$i][0], $bold, $rows[$i][2], 8, (300 + 560 * $i))
        $g.DrawString($rows[$i][1], (New-Object Drawing.Font 'Segoe UI', 24, 'Regular', $px), $white, 8, (345 + 560 * $i))
    }
    for ($i = 0; $i -lt 5; $i++) {
        $g.DrawString($poses[$i], $plain, $white, (New-Object Drawing.RectangleF (170 + 560 * $i), 12, 560, 45), $centre)
    }
    $m.Dispose()
    $b.Save("$out\$($p[1])")
}

$parts = @(@('n1', 'twarz i kucyki: spoczynek, stanie'), @('n2', 'dłonie: spoczynek, płacz'), @('n3', 'buty: spoczynek, chód'),
    @('n4', 'rąbek spódnicy z lewej: chód'), @('n5', 'kucyki z tyłu: spoczynek, płacz'), @('n6', 'rąbek spódnicy z prawej: chód'))
$b, $g = New-Sheet (130 + 3 * 1140) (2 * 1180)
for ($i = 0; $i -lt 6; $i++) {
    $x = 130 + ($i % 3) * 1140
    $y = 55 + [Math]::Floor($i / 3) * 1180
    $m = [Drawing.Image]::FromFile("$dir\$($parts[$i][0]).png")
    $g.DrawImage($m, $x, $y, 1120, 1120)
    $m.Dispose()
    $g.DrawString($parts[$i][1], $plain, $white, (New-Object Drawing.RectangleF $x, ($y - 48), 1120, 45), $centre)
    if ($i % 3 -eq 0) {
        $g.DrawString('PRZED', $bold, $white, 4, ($y + 260))
        $g.DrawString('PO, B', $bold, $green, 14, ($y + 820))
    }
}
$b.Save("$out\girl_zblizenia.png")
