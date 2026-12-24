Add-Type -AssemblyName System.Drawing
$m=[Drawing.Image]::FromFile("$PSScriptRoot\$($args[0])");$r=New-Object Drawing.Bitmap 1920,1080;$g=[Drawing.Graphics]::FromImage($r);$g.InterpolationMode='HighQualityBicubic';$g.DrawImage($m,0,0,1920,1080);$g.Dispose();$r.Save("$PSScriptRoot\$($args[1])")
