Add-Type -AssemblyName System.Drawing
$r='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\bron'; $b=New-Object Drawing.Bitmap 2000,840; $g=[Drawing.Graphics]::FromImage($b); $g.InterpolationMode='HighQualityBicubic'
for($i=0;$i -lt 19;$i++){ $m=[Drawing.Image]::FromFile("$r\_z$([int][Math]::Floor($i/5)+1).png"); $g.DrawImage($m,(New-Object Drawing.Rectangle (($i%5)*400),([int][Math]::Floor($i/5)*210),396,186),(New-Object Drawing.Rectangle 0,(($i%5)*510+250),600,250),[Drawing.GraphicsUnit]::Pixel); $m.Dispose() }
$g.Dispose(); $b.Save("$r\_zpaczki.png"); $b.Dispose()
