# captions.ps1 IN OUT compare|details : adds Polish captions to a picture made by view.js; details puts the models into columns and the views into rows
param($in, $out, [string]$mode)
Add-Type -AssemblyName System.Drawing
$o = [char]0xF3; $l = [char]0x142; $z = [char]0x17C
$models = @(
    @('PRZED', 'w grze teraz'),
    @('PO, wersja A', 'kolory z Meshy i obrazu'),
    @('PO, wersja B', 'kolory jak w grze')
)
$i = [Drawing.Image]::FromFile($in)
$px = [Drawing.GraphicsUnit]::Pixel
$f = New-Object Drawing.Font 'Segoe UI', 36, 'Bold', $px
$f2 = New-Object Drawing.Font 'Segoe UI', 26, 'Regular', $px
$green = [Drawing.Brushes]::LightGreen
$white = [Drawing.Brushes]::White
$s = New-Object Drawing.StringFormat
$s.Alignment = 'Center'
$left = 330
$top = 70
if ($mode -eq 'compare') {
    $cols = 2; $rows = 3
    $views = @("z g${o}ry pod skosem, prz${o}d", "z g${o}ry pod skosem, ty$l")
} else {
    $cols = 2; $rows = 4
    $views = @("d${l}ugi bok", "kr${o}tki bok", "naro${z}nik", "wierzch z g${o}ry")
    $models = $models[1..2]
}
$w = if ($mode -eq 'compare') { $i.Width / 2 } else { $i.Width / 4 }
$h = if ($mode -eq 'compare') { $i.Height / 3 } else { $i.Height / 2 }
$r = New-Object Drawing.Bitmap ([int]($left + $cols * $w)), ([int]($top + $rows * $h)), ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g = [Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(48, 48, 48))
$g.TextRenderingHint = 'AntiAliasGridFit'
for ($y = 0; $y -lt $rows; $y++) {
    for ($x = 0; $x -lt $cols; $x++) {
        $a = if ($mode -eq 'compare') { $x, $y } else { $y, $x }
        $to = New-Object Drawing.Rectangle ([int]($left + $x * $w)), ([int]($top + $y * $h)), ([int]$w), ([int]$h)
        $g.DrawImage($i, $to, [int]($a[0] * $w), [int]($a[1] * $h), [int]$w, [int]$h, $px)
    }
}
for ($y = 0; $y -lt $rows; $y++) {
    $at = $top + $h * ($y + 0.5) - 40
    if ($mode -eq 'compare') {
        $b = if ($y) { $green } else { $white }
        $g.DrawString($models[$y][0], $f, $b, 16, $at)
        $g.DrawString($models[$y][1], $f2, $white, 18, ($at + 50))
    } else {
        $g.DrawString($views[$y], $f2, $white, 18, $at)
    }
}
for ($x = 0; $x -lt $cols; $x++) {
    $box = New-Object Drawing.RectangleF ([single]($left + $x * $w)), 14, ([single]$w), 50
    if ($mode -eq 'compare') {
        $g.DrawString($views[$x], $f2, $white, $box, $s)
    } else {
        $g.DrawString("$($models[$x][0]): $($models[$x][1])", $f2, $green, $box, $s)
    }
}
$r.Save($out)
$i.Dispose()
