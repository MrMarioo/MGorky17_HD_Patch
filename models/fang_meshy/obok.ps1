param($a,$b,$out,$s)
Add-Type -AssemblyName System.Drawing
$r=New-Object Drawing.Bitmap (2*$s),$s,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($r);$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality'
$n=0;foreach($f in $a,$b){$i=[Drawing.Image]::FromFile($f);$g.DrawImage($i,(New-Object Drawing.Rectangle ($n*$s),0,$s,$s));$n++};$r.Save($out)
