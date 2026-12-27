param($a,$o,$s)
Add-Type -AssemblyName System.Drawing
$i=[Drawing.Image]::FromFile($a);"$($i.Width)x$($i.Height)";$b=New-Object Drawing.Bitmap $s,$s,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality';$w=New-Object Drawing.Imaging.ImageAttributes;$w.SetWrapMode('TileFlipXY');$g.DrawImage($i,(New-Object Drawing.Rectangle 0,0,$s,$s),0,0,$i.Width,$i.Height,'Pixel',$w);$b.Save($o)
