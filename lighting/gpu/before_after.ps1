# before_after.ps1 [-Match REGEX] : from the game copy's screenshots makes before_after\<level>.png (before on top, after below) and overview sheets per region
param([string]$Match = '.', [string]$Shots = "$PSScriptRoot\..\..\game_tests\copy_out", [string]$Out = "$PSScriptRoot\before_after")
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $Out | Out-Null
$po = 'PO'; $przed = 'PRZED'

function Read-Shot([string]$path) {
    $src = [Drawing.Image]::FromFile($path)
    $w = [int]($src.Height * 4 / 3)
    $b = New-Object Drawing.Bitmap 1280, 960
    $g = [Drawing.Graphics]::FromImage($b)
    $g.InterpolationMode = 'HighQualityBicubic'
    $g.DrawImage($src, (New-Object Drawing.Rectangle 0, 0, 1280, 960), (New-Object Drawing.Rectangle ([int](($src.Width - $w) / 2)), 0, $w, $src.Height), 'Pixel')
    $g.Dispose(); $src.Dispose()
    $b
}

function Add-Label($g, [string]$text, [int]$x, [int]$y, [int]$size) {
    $f = New-Object Drawing.Font 'Segoe UI', $size, ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
    $m = $g.MeasureString($text, $f)
    $g.FillRectangle((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(200, 0, 0, 0))), $x, $y, $m.Width + 8, $m.Height)
    $g.DrawString($text, $f, [Drawing.Brushes]::White, $x + 4, $y)
    $f.Dispose()
}

$levels = Get-ChildItem $Shots -Filter 'f?_0*.png' | ForEach-Object { $_.BaseName.Substring(3) } | Sort-Object -Unique | Where-Object { $_ -match $Match }
$pairs = @()
foreach ($l in $levels) {
    $old = Get-ChildItem $Shots -Filter 'b?_0*.png' | Where-Object { $_.BaseName.Substring(3) -eq $l } | Select-Object -First 1
    $new = Get-ChildItem $Shots -Filter 'f?_0*.png' | Where-Object { $_.BaseName.Substring(3) -eq $l } | Sort-Object LastWriteTime | Select-Object -Last 1
    if (-not $old) { "brak PRZED: $l"; continue }
    $a = Read-Shot $old.FullName; $b = Read-Shot $new.FullName
    $s = New-Object Drawing.Bitmap 1280, 1930
    $g = [Drawing.Graphics]::FromImage($s)
    $g.DrawImage($a, 0, 0); $g.DrawImage($b, 0, 970)
    Add-Label $g "$przed  $l" 8 8 34
    Add-Label $g "$po  $l" 8 978 34
    $g.Dispose(); $a.Dispose(); $b.Dispose()
    $s.Save("$Out\$l.png"); $pairs += [pscustomobject]@{ level = $l; pic = $s }
}
foreach ($r in $pairs | Group-Object { $_.level.Substring(0, 2) }) {
    $c = 4; $w = 480; $h = 724; $n = $r.Group.Count
    $s = New-Object Drawing.Bitmap ($c * ($w + 10)), ([int][math]::Ceiling($n / $c) * ($h + 44))
    $g = [Drawing.Graphics]::FromImage($s); $g.InterpolationMode = 'HighQualityBicubic'; $i = 0
    foreach ($p in $r.Group) {
        $x = ($i % $c) * ($w + 10); $y = [int][math]::Floor($i / $c) * ($h + 44); $i++
        $g.DrawImage($p.pic, $x, $y + 32, $w, $h)
        Add-Label $g ($p.level -replace '^\d\d__', '') $x $y 22
    }
    $g.Dispose(); $s.Save("$Out\_$($r.Name).png"); $s.Dispose()
}
$pairs | ForEach-Object { $_.pic.Dispose() }
"obrazow $($pairs.Count)"
