param($a,$b,$out)
Add-Type -AssemblyName System.Drawing
$A=[Drawing.Image]::FromFile($a); $B=[Drawing.Image]::FromFile($b)
$sa=$A.Width/960; $sb=$B.Width/960
$crops=@(@(320,20,300,200),@(640,120,300,200),@(250,300,300,200))
$o=New-Object Drawing.Bitmap 1216,(3*406+50); $g=[Drawing.Graphics]::FromImage($o); $g.Clear([Drawing.Color]::FromArgb(24,24,28)); $g.InterpolationMode='HighQualityBicubic'
$f=New-Object Drawing.Font 'Segoe UI',18; $br=[Drawing.Brushes]::White
$g.DrawString('ORYGINAL (powiekszenie x2)',$f,$br,10,6); $g.DrawString('GEMINI (powiekszenie x2)',$f,$br,618,6)
$i=0; foreach($c in $crops){ $y=44+$i*406
 $g.DrawImage($A,[Drawing.RectangleF]::new(8,$y,600,400),[Drawing.RectangleF]::new($c[0]*$sa,$c[1]*$sa,$c[2]*$sa,$c[3]*$sa),[Drawing.GraphicsUnit]::Pixel)
 $g.DrawImage($B,[Drawing.RectangleF]::new(616,$y,600,400),[Drawing.RectangleF]::new($c[0]*$sb,$c[1]*$sb,$c[2]*$sb,$c[3]*$sb),[Drawing.GraphicsUnit]::Pixel); $i++ }
$o.Save($out); $A.Dispose(); $B.Dispose()
