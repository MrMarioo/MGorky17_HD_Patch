Add-Type -AssemblyName System.Drawing
$m=[Drawing.Image]::FromFile($args[0]);$x=[int]$args[2];$y=[int]$args[3];$w=[int]$args[4];$h=[int]$args[5]
$r=New-Object Drawing.Bitmap $w,$h;$g=[Drawing.Graphics]::FromImage($r);$g.DrawImage($m,(New-Object Drawing.Rectangle 0,0,$w,$h),(New-Object Drawing.Rectangle $x,$y,$w,$h),'Pixel');$g.Dispose();$m.Dispose();$r.Save($args[1])
