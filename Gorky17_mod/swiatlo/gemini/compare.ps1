param($a,$b,$out)
Add-Type -AssemblyName System.Drawing
$A=[Drawing.Image]::FromFile($a); $B=[Drawing.Image]::FromFile($b); $W=960; $H=720
$o=New-Object Drawing.Bitmap ($W*2+24),($H+50); $g=[Drawing.Graphics]::FromImage($o); $g.Clear([Drawing.Color]::FromArgb(24,24,28)); $g.InterpolationMode='HighQualityBicubic'
$f=New-Object Drawing.Font 'Segoe UI',20; $br=[Drawing.Brushes]::White
$g.DrawString('ORYGINAL',$f,$br,10,6); $g.DrawImage($A,8,44,$W,$H)
$g.DrawString('GEMINI',$f,$br,($W+18),6); $g.DrawImage($B,($W+16),44,$W,$H)
$o.Save($out); $A.Dispose(); $B.Dispose()
