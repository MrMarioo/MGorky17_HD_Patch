param($body,$disc,$out)
# body in 0..0.75 of the width, toothed disc in the right column
Add-Type -AssemblyName System.Drawing
$b=New-Object Drawing.Bitmap 2048,2048,([Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g=[Drawing.Graphics]::FromImage($b)
$g.InterpolationMode='HighQualityBicubic'
$g.PixelOffsetMode='HighQuality'
foreach($q in @(@($body,0,1536),@($disc,1536,512))){
    $w=New-Object Drawing.Imaging.ImageAttributes
    $w.SetWrapMode('TileFlipXY')
    $i=[Drawing.Image]::FromFile($q[0])
    $g.DrawImage($i,(New-Object Drawing.Rectangle $q[1],0,$q[2],2048),0,0,$i.Width,$i.Height,'Pixel',$w)
    $i.Dispose()
}
$b.Save($out)
