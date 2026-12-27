# compare.ps1 out.png "x,y;x,y;..." - crops at screen size: original as the game shows it, then both faithful versions
param([string]$Out, [string]$Spots, [string]$Name = 'silos', [int]$W = 220, [int]$H = 150)
Add-Type -AssemblyName System.Drawing
$dir = $PSScriptRoot
$rows = @(
  @("$dir\${Name}_src.png", 'PRZED', 'jak w grze teraz', 1),
  @("$dir\${Name}_smooth.png", 'PO 1', "bez kwadratów,`nnic nie dodane", 3),
  @("$dir\${Name}_detail.png", 'PO 2', "ostrzejsze,`npilnowane oryginałem", 3)
)
$list = $Spots -split ';'
$left = 230
$b = New-Object Drawing.Bitmap ($left + $list.Count * ($W * 3 + 10)), ($rows.Count * ($H * 3 + 10))
$g = [Drawing.Graphics]::FromImage($b)
$g.Clear([Drawing.Color]::FromArgb(40, 40, 40))
$g.TextRenderingHint = 'AntiAlias'
$g.InterpolationMode = 'NearestNeighbor'
$g.PixelOffsetMode = 'Half'
$big = New-Object Drawing.Font 'Segoe UI', 24, ([Drawing.FontStyle]::Bold)
$small = New-Object Drawing.Font 'Segoe UI', 13
for ($r = 0; $r -lt $rows.Count; $r++) {
  $file, $title, $note, $k = $rows[$r]
  $i = [Drawing.Image]::FromFile($file)
  $y = $r * ($H * 3 + 10)
  $g.DrawString($title, $big, [Drawing.Brushes]::White, 10, ($y + 160))
  $g.DrawString($note, $small, [Drawing.Brushes]::Gainsboro, 12, ($y + 210))
  for ($c = 0; $c -lt $list.Count; $c++) {
    $sx, $sy = $list[$c] -split ',' | ForEach-Object { [int]$_ }
    $to = New-Object Drawing.Rectangle ($left + $c * ($W * 3 + 10)), $y, ($W * 3), ($H * 3)
    $g.DrawImage($i, $to, ($sx * $k), ($sy * $k), ($W * $k), ($H * $k), 'Pixel')
  }
  $i.Dispose()
}
$b.Save($Out)
$g.Dispose()
