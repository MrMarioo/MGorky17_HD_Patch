# crop_region.ps1 in out x y w h [ow oh]
Add-Type -AssemblyName System.Drawing
$a=$args;$m=[Drawing.Image]::FromFile("$PSScriptRoot\$($a[0])");$w=[int]$a[4];$h=[int]$a[5];$ow=if($a[6]){[int]$a[6]}else{$w};$oh=if($a[7]){[int]$a[7]}else{$h}
$r=New-Object Drawing.Bitmap $ow,$oh,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($r);$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality';$g.DrawImage($m,(New-Object Drawing.Rectangle 0,0,$ow,$oh),(New-Object Drawing.Rectangle ([int]$a[2]),([int]$a[3]),$w,$h),[Drawing.GraphicsUnit]::Pixel);$g.Dispose();$m.Dispose();$r.Save("$PSScriptRoot\$($a[1])",[Drawing.Imaging.ImageFormat]::Png)
