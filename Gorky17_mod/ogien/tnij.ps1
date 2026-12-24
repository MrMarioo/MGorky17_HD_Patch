# tnij.ps1 <folder_wynikow> <liczba_klatek> <wyj_512> : wynik_1.jpeg, wynik_2.jpeg... po 6 klatek (3x2) -> klatkaNN.png 512x512
param($D, [int]$Ile, $O, [int]$Wys = 1)
Add-Type -A System.Drawing; New-Item -ItemType Directory -Force $O | Out-Null
for ($n = 0; $n -lt $Ile; $n++) { $w = [math]::Floor($n / 6) + 1; $k = $n % 6; $m = [Drawing.Image]::FromFile("$D\wynik_$w.jpeg"); $cw = [int]($m.Width / 3)
  $r = New-Object Drawing.Bitmap 512, (512 * $Wys); $g = [Drawing.Graphics]::FromImage($r); $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
  $g.DrawImage($m, [Drawing.Rectangle]::new(0, 0, 512, 512 * $Wys), [Drawing.Rectangle]::new(($k % 3) * $cw, [int]([math]::Floor($k / 3) * $cw * $Wys), $cw, $cw * $Wys), [Drawing.GraphicsUnit]::Pixel)
  $g.Dispose(); $m.Dispose(); $r.Save(("$O\klatka{0:D2}.png" -f ($n + 1)), [Drawing.Imaging.ImageFormat]::Png) }
