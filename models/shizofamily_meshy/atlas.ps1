param($dir,$out)
# cells must match CELL in zloz.js; $dir\u_<part>.png are square source textures
Add-Type -AssemblyName System.Drawing
$b=New-Object Drawing.Bitmap 2048,2048,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality'
foreach($q in @(@('owad',0,0,1024),@('srodek',1024,0,1024),@('gora',0,1024,736),@('dol',736,1024,736),@('bron',1472,1024,576))){$w=New-Object Drawing.Imaging.ImageAttributes;$w.SetWrapMode('TileFlipXY');$i=[Drawing.Image]::FromFile("$dir\u_"+$q[0]+'.png');$g.DrawImage($i,(New-Object Drawing.Rectangle $q[1],$q[2],$q[3],1024),0,0,$i.Width,$i.Height,'Pixel',$w);$i.Dispose()}
$b.Save($out)
