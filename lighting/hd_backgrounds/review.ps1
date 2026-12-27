# review.ps1 -Name X -Out file.png [-Spots "x,y;..."] [-W 220 -H 150] - crops at screen size: original, final, AI trust map
param([string]$Name, [string]$Out, [string]$Spots, [int]$W = 220, [int]$H = 150, [switch]$NoMap)
Add-Type -AssemblyName System.Drawing
$d = $PSScriptRoot
$rows = @(@("$d\src_png\$Name.png", 'PRZED', 1), @("$d\out\$Name.png", 'PO', 3), @("$d\maps\$Name.png", 'MAPA', 1))
if ($NoMap) { $rows = $rows[0..1] }
$list = $Spots -split ';'
$left = 120
$b = New-Object Drawing.Bitmap ($left + $list.Count * ($W * 3 + 10)), ($rows.Count * ($H * 3 + 10))
$g = [Drawing.Graphics]::FromImage($b)
$g.Clear([Drawing.Color]::FromArgb(40, 40, 40))
$g.TextRenderingHint = 'AntiAlias'
$g.InterpolationMode = 'NearestNeighbor'
$g.PixelOffsetMode = 'Half'
$f = New-Object Drawing.Font 'Segoe UI', 18, ([Drawing.FontStyle]::Bold)
for ($r = 0; $r -lt $rows.Count; $r++) {
  $file, $title, $k = $rows[$r]
  $i = [Drawing.Image]::FromFile($file)
  $y = $r * ($H * 3 + 10)
  $g.DrawString($title, $f, [Drawing.Brushes]::White, 6, ($y + 20))
  for ($c = 0; $c -lt $list.Count; $c++) {
    $sx, $sy = $list[$c] -split ',' | ForEach-Object { [int]$_ }
    $to = New-Object Drawing.Rectangle ($left + $c * ($W * 3 + 10)), $y, ($W * 3), ($H * 3)
    $g.DrawImage($i, $to, ($sx * $k), ($sy * $k), ($W * $k), ($H * $k), 'Pixel')
  }
  $i.Dispose()
}
$b.Save($Out, [Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
