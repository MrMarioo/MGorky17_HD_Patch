param($dir, $out)
Add-Type -AssemblyName System.Drawing
$px = [Drawing.GraphicsUnit]::Pixel
$bold = New-Object Drawing.Font 'Segoe UI', 32, 'Bold', $px
$plain = New-Object Drawing.Font 'Segoe UI', 30, 'Regular', $px
$small = New-Object Drawing.Font 'Segoe UI', 24, 'Regular', $px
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

$poses = 'spoczynek', 'chód', 'strzał', 'klęczenie', 'śmierć'
foreach ($p in @(@('v1', 'lamar_przed_po.png'), @('v2', 'lamar_przed_po_tyl.png'))) {
    $b, $g = New-Sheet (5 * 560 + 190) (3 * 560 + 60)
    $m = [Drawing.Image]::FromFile("$dir\$($p[0]).png")
    $g.DrawImage($m, 190, 60, 2800, 1120)
    $m.Dispose()
    $m = [Drawing.Image]::FromFile("$dir\$($p[0])b.png")
    $g.DrawImage($m, 190, 1180, 2800, 560)
    $m.Dispose()
    $rows = @(@('PRZED', 'teraz w grze', $white), @('PO, A', 'kolory z Meshy', $green), @('PO, B', 'kolory z gry', $green))
    for ($i = 0; $i -lt 3; $i++) {
        $g.DrawString($rows[$i][0], $bold, $rows[$i][2], 8, (300 + 560 * $i))
        $g.DrawString($rows[$i][1], $small, $white, 8, (345 + 560 * $i))
    }
    for ($i = 0; $i -lt 5; $i++) {
        $g.DrawString($poses[$i], $plain, $white, (New-Object Drawing.RectangleF (190 + 560 * $i), 12, 560, 45), $centre)
    }
    $b.Save("$out\$($p[1])")
}

$parts = @(@('n1', 'twarz, czapka, kołnierz: spoczynek, skręt głowy'), @('n2', 'prawa dłoń: spoczynek, strzał'), @('n3', 'lewa dłoń: spoczynek, strzał'), @('n7', 'lewa pacha: strzał, rzut granatem'), @('n9', 'lewy bark: strzał, wyjmowanie'),
    @('n4', 'dół płaszcza z przodu: chód, klęczenie'), @('n5', 'dół płaszcza z tyłu: chód, klęczenie'), @('n6', 'dół płaszcza od spodu: spoczynek, chód'), @('n8', 'prawa pacha: strzał, rzut granatem'), @('n10', 'prawy bark: strzał, salut'))
$b, $g = New-Sheet (130 + 5 * 1140) (2 * 1180)
for ($i = 0; $i -lt 10; $i++) {
    $x = 130 + ($i % 5) * 1140
    $y = 55 + [Math]::Floor($i / 5) * 1180
    $m = [Drawing.Image]::FromFile("$dir\$($parts[$i][0]).png")
    $g.DrawImage($m, $x, $y, 1120, 1120)
    $m.Dispose()
    $g.DrawString($parts[$i][1], $plain, $white, (New-Object Drawing.RectangleF $x, ($y - 48), 1120, 45), $centre)
    if ($i % 5 -eq 0) {
        $g.DrawString('PRZED', $bold, $white, 4, ($y + 260))
        $g.DrawString('PO, B', $bold, $green, 14, ($y + 820))
    }
}
$b.Save("$out\lamar_zblizenia.png")
