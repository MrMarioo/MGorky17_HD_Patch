param($body,$spikes,$eye,$out)
# body 0..0.75 of the width at full height; right column: spikes on top (512x1280), eye below (512x512)
Add-Type -AssemblyName System.Drawing
$b=New-Object Drawing.Bitmap 2048,2048,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::FromArgb(150,140,112));$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality'
foreach($q in @(@($body,0,0,1536,2048),@($spikes,1536,0,512,1280),@($eye,1536,1280,512,512))){$w=New-Object Drawing.Imaging.ImageAttributes;$w.SetWrapMode('TileFlipXY');$i=[Drawing.Image]::FromFile($q[0]);$g.DrawImage($i,(New-Object Drawing.Rectangle $q[1],$q[2],$q[3],$q[4]),0,0,$i.Width,$i.Height,'Pixel',$w);$i.Dispose()}
$b.Save($out)
