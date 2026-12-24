param($body,$scythe,$out)
Add-Type -AssemblyName System.Drawing
$b=New-Object Drawing.Bitmap 2048,2048,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality'
$i=[Drawing.Image]::FromFile($body);$g.DrawImage($i,(New-Object Drawing.Rectangle 0,0,1536,1536))
$k=[Drawing.Image]::FromFile($scythe);$g.DrawImage($k,(New-Object Drawing.Rectangle 1536,1536,512,512));$b.Save($out)
