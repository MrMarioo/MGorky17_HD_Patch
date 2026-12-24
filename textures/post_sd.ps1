# Obrobka wynikow SD: przywraca czarne (puste) obszary atlasu z oryginalu, zmniejsza do 512 i robi porownanie.
param([string[]]$Names = @('haund','sfinks'), [string]$SdDir = (Join-Path $PSScriptRoot 'out'))
Add-Type -AssemblyName System.Drawing
$P = 'C:\Users\Mario\Documents\Gorky17_postacie'
$dst = "$P\postacie_hd\SD_512"; New-Item -ItemType Directory -Force $dst, "$PSScriptRoot\porownanie" | Out-Null
if (-not (Test-Path "$dst\owicz.png")) { Copy-Item "$P\postacie_hd\US_512\*.png" $dst }   # baza: UltraSharp 512

function Get-Resized($img, $w, $h, $mode) {
  $b = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($b); $g.InterpolationMode = $mode; $g.PixelOffsetMode = 'HighQuality'
  $wa = New-Object System.Drawing.Imaging.ImageAttributes; $wa.SetWrapMode('TileFlipXY')
  $g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, $w, $h), 0, 0, $img.Width, $img.Height, 'Pixel', $wa); $g.Dispose(); $b
}
foreach ($n in $Names) {
  $sd = [System.Drawing.Image]::FromFile("$SdDir\$n.png"); $us = [System.Drawing.Image]::FromFile("$P\postacie_x4_us\$n.png"); $org = [System.Drawing.Image]::FromFile("$P\postacie\$n.png")
  $w = $us.Width; $h = $us.Height
  $a = Get-Resized $sd $w $h 'HighQualityBicubic'; $m = Get-Resized $org $w $h 'NearestNeighbor'; $u = Get-Resized $us $w $h 'HighQualityBicubic'
  $r = New-Object System.Drawing.Rectangle 0, 0, $w, $h; $pf = [System.Drawing.Imaging.PixelFormat]::Format24bppRgb
  $da = $a.LockBits($r, 'ReadWrite', $pf); $dm = $m.LockBits($r, 'ReadOnly', $pf); $du = $u.LockBits($r, 'ReadOnly', $pf)
  $len = $da.Stride * $h; $ba = New-Object byte[] $len; $bm = New-Object byte[] $len; $bu = New-Object byte[] $len
  [Runtime.InteropServices.Marshal]::Copy($da.Scan0, $ba, 0, $len); [Runtime.InteropServices.Marshal]::Copy($dm.Scan0, $bm, 0, $len); [Runtime.InteropServices.Marshal]::Copy($du.Scan0, $bu, 0, $len)
  for ($i = 0; $i -lt $len; $i += 3) { if (($bm[$i] + $bm[$i+1] + $bm[$i+2]) -lt 24) { $ba[$i] = $bu[$i]; $ba[$i+1] = $bu[$i+1]; $ba[$i+2] = $bu[$i+2] } }
  [Runtime.InteropServices.Marshal]::Copy($ba, 0, $da.Scan0, $len); $a.UnlockBits($da); $m.UnlockBits($dm); $u.UnlockBits($du)
  $s = 512 / [Math]::Max($org.Width, $org.Height); $tw = [int]($org.Width * $s); $th = [int]($org.Height * $s)
  $fin = Get-Resized $a $tw $th 'HighQualityBicubic'; $fin.Save("$dst\$n.png", [System.Drawing.Imaging.ImageFormat]::Png)
  # porownanie: UltraSharp | SD (srodkowy wycinek 512x512 z 1024)
  $c = New-Object System.Drawing.Bitmap 1032, 512; $g = [System.Drawing.Graphics]::FromImage($c); $g.Clear([System.Drawing.Color]::Magenta)
  $src = New-Object System.Drawing.Rectangle ([int]($w/4)), ([int]($h/4)), 512, 512
  $g.DrawImage($u, (New-Object System.Drawing.Rectangle 0, 0, 512, 512), $src, 'Pixel'); $g.DrawImage($a, (New-Object System.Drawing.Rectangle 520, 0, 512, 512), $src, 'Pixel'); $g.Dispose()
  $c.Save("$PSScriptRoot\porownanie\$n.png", [System.Drawing.Imaging.ImageFormat]::Png)
  foreach ($x in $sd, $us, $org, $a, $m, $u, $fin, $c) { $x.Dispose() }
  "$n -> $dst\$n.png (${tw}x${th})"
}
