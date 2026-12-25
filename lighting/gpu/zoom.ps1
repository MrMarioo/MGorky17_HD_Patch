Add-Type -AssemblyName System.Drawing
$r=New-Object Drawing.Bitmap 1296,532;$g=[Drawing.Graphics]::FromImage($r);$g.Clear([Drawing.Color]::FromArgb(24,26,28));$g.InterpolationMode='NearestNeighbor';$g.TextRenderingHint='AntiAlias';$f=New-Object Drawing.Font 'Segoe UI Semibold',24,([Drawing.FontStyle]::Regular),([Drawing.GraphicsUnit]::Pixel)
$src=New-Object Drawing.Rectangle 0,0,640,480;$i=0
foreach($x in @(@('k1_stare.png','PRZED: obecna wersja w grze'),@('k2.png','PO: dalszy zasieg lamp, mocniejsze cienie'))){$m=[Drawing.Image]::FromFile("$PSScriptRoot\$($x[0])");$g.DrawImage($m,(New-Object Drawing.Rectangle (8+648*$i),48,640,480),$src,'Pixel');$m.Dispose();$g.DrawString($x[1],$f,[Drawing.Brushes]::White,(10+648*$i),8);$i++}
$g.Dispose();$r.Save("$PSScriptRoot\$($args[0])")
