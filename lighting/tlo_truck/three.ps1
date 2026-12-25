Add-Type -AssemblyName System.Drawing
$r=New-Object Drawing.Bitmap 2304,768;$g=[Drawing.Graphics]::FromImage($r);$i=0;foreach($f in $args){$m=[Drawing.Image]::FromFile("$PSScriptRoot\$f");$g.DrawImage($m,(768*$i),0,768,768);$m.Dispose();$i++};$g.Dispose();$r.Save("$PSScriptRoot\trzy.png")
