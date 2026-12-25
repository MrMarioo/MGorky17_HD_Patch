# powershell -File ciemniej.ps1 in.png out.png 0.6 : multiplies the texture brightness
param($in,$out,$factor)
Add-Type -AssemblyName System.Drawing
$f=[single]::Parse($factor,[Globalization.CultureInfo]::InvariantCulture)
$m=[Drawing.Image]::FromFile($in)
$b=New-Object Drawing.Bitmap $m.Width,$m.Height,([Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g=[Drawing.Graphics]::FromImage($b)
$c=New-Object Drawing.Imaging.ColorMatrix
$c.Matrix00=$f
$c.Matrix11=$f
$c.Matrix22=$f
$t=New-Object Drawing.Imaging.ImageAttributes
$t.SetColorMatrix($c)
$g.DrawImage($m,(New-Object Drawing.Rectangle 0,0,$m.Width,$m.Height),0,0,$m.Width,$m.Height,[Drawing.GraphicsUnit]::Pixel,$t)
$g.Dispose()
$m.Dispose()
$b.Save($out)
