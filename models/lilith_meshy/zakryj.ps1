# reference texture for the sheet: torso front and pelvis painted over with grown chitin plates
param($in,$out)
Add-Type -AssemblyName System.Drawing
$s=[Drawing.Image]::FromFile($in);$b=New-Object Drawing.Bitmap $s.Width,$s.Height,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.DrawImage($s,0,0,$s.Width,$s.Height);$g.SmoothingMode='AntiAlias'
function Plates($x,$y,$w,$h,$n){$k=$h/$n;for($i=0;$i -lt $n;$i++){$r=New-Object Drawing.RectangleF $x,($y+$i*$k),$w,($k+1);$l=New-Object Drawing.Drawing2D.LinearGradientBrush $r,([Drawing.Color]::FromArgb(150,150,122)),([Drawing.Color]::FromArgb(52,78,62)),90;$g.FillRectangle($l,$r);$p=New-Object Drawing.Pen ([Drawing.Color]::FromArgb(24,28,22)),4;$g.DrawLine($p,$x,$y+($i+1)*$k,$x+$w,$y+($i+1)*$k)}
$p=New-Object Drawing.Pen ([Drawing.Color]::FromArgb(176,168,138)),7;$g.DrawLine($p,$x+$w/2,$y,$x+$w/2,$y+$h)}
Plates 236 92 256 118 4
Plates 316 300 110 108 4
$b.Save($out)
