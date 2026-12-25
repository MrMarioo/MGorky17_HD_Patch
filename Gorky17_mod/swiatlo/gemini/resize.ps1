param($a,$out,$w,$h)
Add-Type -AssemblyName System.Drawing
$A=[Drawing.Image]::FromFile($a); $o=New-Object Drawing.Bitmap ([int]$w),([int]$h); $g=[Drawing.Graphics]::FromImage($o); $g.InterpolationMode='HighQualityBicubic'; $g.DrawImage($A,0,0,[int]$w,[int]$h); $o.Save($out,[Drawing.Imaging.ImageFormat]::Png); $A.Dispose()
