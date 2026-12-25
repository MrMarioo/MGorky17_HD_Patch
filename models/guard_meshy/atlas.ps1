param($body,$sword,$out)
# body 0..0.875 of the width at full height, sword in the right column
Add-Type -AssemblyName System.Drawing
$b=New-Object Drawing.Bitmap 2048,2048,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality'
$w=New-Object Drawing.Imaging.ImageAttributes;$w.SetWrapMode('TileFlipXY')
$i=[Drawing.Image]::FromFile($body);$g.DrawImage($i,(New-Object Drawing.Rectangle 0,0,1792,2048),0,0,$i.Width,$i.Height,'Pixel',$w)
$k=[Drawing.Image]::FromFile($sword);$g.DrawImage($k,(New-Object Drawing.Rectangle 1792,0,256,2048),0,0,$k.Width,$k.Height,'Pixel',$w);$b.Save($out)
