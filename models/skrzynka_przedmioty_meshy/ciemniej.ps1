# powershell -File ciemniej.ps1 in.png out.png "0.9 0.9 0.9" : multiplies red, green and blue of the texture
param($in,$out,$factor)
Add-Type -AssemblyName System.Drawing
$f=@($factor.Split(' ')|%{[single]::Parse($_,[Globalization.CultureInfo]::InvariantCulture)})
$m=[Drawing.Image]::FromFile($in)
$b=New-Object Drawing.Bitmap $m.Width,$m.Height,([Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g=[Drawing.Graphics]::FromImage($b)
$c=New-Object Drawing.Imaging.ColorMatrix
$c.Matrix00=$f[0]
$c.Matrix11=$f[1]
$c.Matrix22=$f[2]
$t=New-Object Drawing.Imaging.ImageAttributes
$t.SetColorMatrix($c)
$g.DrawImage($m,(New-Object Drawing.Rectangle 0,0,$m.Width,$m.Height),0,0,$m.Width,$m.Height,[Drawing.GraphicsUnit]::Pixel,$t)
$g.Dispose()
$m.Dispose()
$b.Save($out)
