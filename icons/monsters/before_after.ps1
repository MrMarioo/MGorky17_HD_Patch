# before_after.ps1 : all monster icons at in-game size (3x), old above new -> before_after.png,
# and the report screen from a game screenshot with the old and the new icon -> report.png
Add-Type -AssemblyName System.Drawing
$dir = $PSScriptRoot
$names = @(node -p "Object.keys(require(process.argv[1]).models).join('\n')" "$dir\settings.js")
$bare = @{ 'lillith' = @(25, 20, 38, 44); 'lucy' = @(28, 18, 36, 42); 'schizo family' = @(52, 3, 30, 27) }
$W = 276; $H = 255; $cols = 10; $rows = [int][Math]::Ceiling($names.Count / $cols)
$cell = 2 * $H + 40; $top = 46; $left = 40
$b = New-Object Drawing.Bitmap ([int]($left + $cols * $W)), ([int]($top + $rows * $cell))
$g = [Drawing.Graphics]::FromImage($b)
$g.Clear([Drawing.Color]::FromArgb(40, 40, 42))
$g.TextRenderingHint = 'AntiAlias'
$g.PixelOffsetMode = 'Half'
$title = New-Object Drawing.Font 'Segoe UI Semibold', 18
$small = New-Object Drawing.Font 'Segoe UI', 12
$teal = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(150, 200, 200))
$g.DrawString("Obrazki zabitych na ekranie po walce: PRZED (g$([char]0xF3)ra) i PO (d$([char]0xF3)$([char]0x142)), wielko$([char]0x15B)$([char]0x107) jak w grze", $title, $teal, 8, 6)

function Get-Old([string]$name) {
    $im = New-Object Drawing.Bitmap "$dir\render\$($name)_old.png"
    if ($bare.ContainsKey($name)) {
        $r = $bare[$name]
        for ($y = $r[1]; $y -lt $r[1] + $r[3]; $y++) {
            for ($x = $r[0]; $x -lt $r[0] + $r[2]; $x++) {
                if ($im.GetPixel($x, $y).A -gt 0) { $im.SetPixel($x, $y, [Drawing.Color]::FromArgb(70, 72, 74)) }
            }
        }
    }
    $im
}

for ($i = 0; $i -lt $names.Count; $i++) {
    [int]$x = $left + ($i % $cols) * $W
    [int]$y = $top + [Math]::Floor($i / $cols) * $cell
    $old = Get-Old $names[$i]
    $new = [Drawing.Image]::FromFile("$dir\render\$($names[$i]).png")
    $g.InterpolationMode = 'NearestNeighbor'
    $g.DrawImage($old, $x, $y, $W, $H)
    $g.InterpolationMode = 'HighQualityBicubic'
    $g.DrawImage($new, $x, $y + $H + 6, $W, $H)
    $g.DrawString(($names[$i] -replace '_rap', ''), $small, $teal, $x + 90, $y + 2 * $H + 8)
    $old.Dispose(); $new.Dispose()
}
for ($r = 0; $r -lt $rows; $r++) {
    [int]$y = $top + $r * $cell
    foreach ($t in @(@('PRZED', 60), @('PO', 350))) {
        $s = $g.Save()
        $g.TranslateTransform(8, $y + $t[1] + 60)
        $g.RotateTransform(-90)
        $g.DrawString($t[0], $title, [Drawing.Brushes]::White, 0, 0)
        $g.Restore($s)
    }
    if ($r) { $g.FillRectangle($teal, 0, $y - 4, $b.Width, 1) }
}
$b.Save("$dir\before_after.png")

# the old icon is found in the screenshot, wiped with the empty row above it, and the new one drawn in its place
$shot = New-Object Drawing.Bitmap "$dir\..\..\game_tests\zrzuty\z0110_234948.jpg"
$X = 340; $Y = 140; $CW = 1300; $CH = 700; $ix = 820; $iy = 552
$o = New-Object Drawing.Bitmap $CW, (2 * $CH + 80)
$g = [Drawing.Graphics]::FromImage($o)
$g.Clear([Drawing.Color]::FromArgb(40, 40, 42))
$g.TextRenderingHint = 'AntiAlias'
$g.DrawString('PRZED (zrzut z gry)', $title, $teal, 8, 4)
$g.DrawString("PO (nowy obrazek wstawiony w ten sam zrzut, poza gr$([char]0x105))", $title, $teal, 8, $CH + 44)
foreach ($d in 40, ($CH + 80)) {
    $g.DrawImage($shot, (New-Object Drawing.Rectangle 0, $d, $CW, $CH), $X, $Y, $CW, $CH, 'Pixel')
}
$d = $CH + 80
foreach ($r in @(@(0, 0, $W, 208), @(38, 208, ($W - 38), ($H - 208)))) {
    $to = New-Object Drawing.Rectangle ($ix - $X + $r[0]), ($iy - $Y + $d + $r[1]), $r[2], $r[3]
    $g.DrawImage($shot, $to, ($ix + $r[0]), ($iy - 306 + $r[1]), $r[2], $r[3], 'Pixel')
}
$new = [Drawing.Image]::FromFile("$dir\render\smoke.png")
$g.DrawImage($new, $ix - $X, $iy - $Y + $d, $W, $H)
$o.Save("$dir\report.png")
