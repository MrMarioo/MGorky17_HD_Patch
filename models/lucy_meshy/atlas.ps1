param($body,$gun,$strip,$orig,$out)
# body 0..0.75 of the width at full height; right column: gun on top (1280 px), strip below (448x768) and a narrow piece of the original strip texture, darkened, for the closed holes
Add-Type -AssemblyName System.Drawing
$b=New-Object Drawing.Bitmap 2048,2048,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality'
foreach($q in @(@($body,0,0,1536,2048,1),@($gun,1536,0,512,1280,1),@($strip,1536,1280,448,768,1))){$w=New-Object Drawing.Imaging.ImageAttributes;$w.SetWrapMode('TileFlipXY');$i=[Drawing.Image]::FromFile($q[0]);$g.DrawImage($i,(New-Object Drawing.Rectangle $q[1],$q[2],$q[3],$q[4]),0,0,$i.Width,$i.Height,'Pixel',$w);$i.Dispose()}
$w=New-Object Drawing.Imaging.ImageAttributes;$m=New-Object Drawing.Imaging.ColorMatrix;$m.Matrix00=.55;$m.Matrix11=.42;$m.Matrix22=.34;$w.SetColorMatrix($m);$w.SetWrapMode('TileFlipXY')
$i=[Drawing.Image]::FromFile($orig);$k=$i.Width/1024;$g.DrawImage($i,(New-Object Drawing.Rectangle 1984,1280,64,768),[int](412*$k),[int](165*$k),[int](30*$k),[int](200*$k),'Pixel',$w);$b.Save($out)
