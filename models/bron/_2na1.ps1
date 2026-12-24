Add-Type -AssemblyName System.Drawing
$r='C:\Users\Mario\Documents\Gorky17_mod'
foreach($n in 'alienblasrealtext','flamerealtxt','laserrealtxt','liquidrealtxt','pumprealtxt','Revcosrealtxt','rifflerealtxt','rlrealtex','uzirealtex'){
 $m=[Drawing.Image]::FromFile("$r\modele\bron\nowe\$n.png"); $b=New-Object Drawing.Bitmap 2048,1024,([Drawing.Imaging.PixelFormat]::Format24bppRgb); $g=[Drawing.Graphics]::FromImage($b); $g.InterpolationMode='HighQualityBicubic'; $g.PixelOffsetMode='HighQuality'
 $a=New-Object Drawing.Imaging.ImageAttributes; $a.SetWrapMode('TileFlipXY'); $g.DrawImage($m,(New-Object Drawing.Rectangle 0,0,2048,1024),0,0,$m.Width,$m.Height,[Drawing.GraphicsUnit]::Pixel,$a); $g.Dispose(); $m.Dispose(); $b.Save("$r\tekstury_nowe\$n.png"); $b.Dispose() }
