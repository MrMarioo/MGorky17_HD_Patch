Add-Type -AssemblyName System.Drawing
$d=$PSScriptRoot;$r=New-Object Drawing.Bitmap 1800,600;$g=[Drawing.Graphics]::FromImage($r);$x=0;foreach($n in 'wnuczek','grandma','revered_insect'){$m=[Drawing.Image]::FromFile("$d\$n.png");$g.DrawImage($m,$x,0,600,600);$m.Dispose();$x+=600};$g.Dispose();$r.Save("$d\trzy.png")
