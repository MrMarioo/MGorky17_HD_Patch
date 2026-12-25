param($body,$block,$out)
Add-Type -AssemblyName System.Drawing
$b=New-Object Drawing.Bitmap 2048,2048,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality';$w=New-Object Drawing.Imaging.ImageAttributes;$w.SetWrapMode('TileFlipXY')
foreach($q in @(@($body,0,1440),@($block,1440,608))){$i=[Drawing.Image]::FromFile($q[0]);$g.DrawImage($i,(New-Object Drawing.Rectangle $q[1],0,$q[2],2048),0,0,$i.Width,$i.Height,'Pixel',$w);$i.Dispose()}
$b.Save($out)
