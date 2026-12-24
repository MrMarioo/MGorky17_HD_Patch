Add-Type -AssemblyName System.Drawing
$f=Get-ChildItem "$PSScriptRoot\$($args[0])\*.jpg"|Sort-Object Name;$r=New-Object Drawing.Bitmap 1920,(540*[math]::Ceiling($f.Count/2));$g=[Drawing.Graphics]::FromImage($r);$g.InterpolationMode='HighQualityBicubic';$i=0
foreach($x in $f){$m=[Drawing.Image]::FromFile($x.FullName);$g.DrawImage($m,(960*($i%2)),(540*[math]::Floor($i/2)),958,538);$m.Dispose();$i++}
$g.Dispose();$r.Save("$PSScriptRoot\_przeglad2.png")
