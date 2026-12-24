param($body,$wheel,$gun,$out)
Add-Type -AssemblyName System.Drawing
$b=New-Object Drawing.Bitmap 2048,2048,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality'
$i=[Drawing.Image]::FromFile($body);$g.DrawImage($i,(New-Object Drawing.Rectangle 0,0,1536,1536))
$k=[Drawing.Image]::FromFile($wheel);$g.DrawImage($k,(New-Object Drawing.Rectangle 1536,1536,512,512))
# revolver recoloured to the grey-yellow bone of the body, with grime taken from the wheel rim
$m=New-Object Drawing.Imaging.ColorMatrix;$t=.62,.53,.33;$o=.10,.08,.045;$l=.3,.59,.11
for($c=0;$c -lt 3;$c++){for($r=0;$r -lt 3;$r++){$m.Item($r,$c)=[float]($l[$r]*$t[$c])};$m.Item(4,$c)=[float]$o[$c]}
$a=New-Object Drawing.Imaging.ImageAttributes;$a.SetColorMatrix($m)
$r=[Drawing.Image]::FromFile($gun);$d=New-Object Drawing.Rectangle 1536,1024,512,512;$g.DrawImage($r,$d,0,0,$r.Width,$r.Height,'Pixel',$a)
$m2=New-Object Drawing.Imaging.ColorMatrix;$m2.Matrix33=.28;$a2=New-Object Drawing.Imaging.ImageAttributes;$a2.SetColorMatrix($m2)
$g.DrawImage($i,$d,0,0,[int]($i.Width/2),[int]($i.Height/2),'Pixel',$a2);$b.Save($out)
