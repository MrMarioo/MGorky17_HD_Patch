Add-Type -AssemblyName System.Drawing
$t='Oddech','Chod','Cios lapa','Gryzienie','Smierc (poczatek)','Smierc (srodek)','Smierc (koniec, z tylu)'
$c=380;$r=New-Object Drawing.Bitmap (7*$c),(2*$c+90);$g=[Drawing.Graphics]::FromImage($r);$g.Clear([Drawing.Color]::FromArgb(24,24,24));$g.InterpolationMode='HighQualityBicubic';$f=New-Object Drawing.Font 'Segoe UI',20,([Drawing.FontStyle]::Bold),([Drawing.GraphicsUnit]::Pixel)
for($i=1;$i -le 7;$i++){$q=0;foreach($k in 'o','n'){$m=[Drawing.Image]::FromFile("$PSScriptRoot\kl\$k$i.png");$g.DrawImage($m,(New-Object Drawing.Rectangle (($i-1)*$c),(45+$q*($c+45)),$c,$c),(New-Object Drawing.Rectangle 0,0,600,600),[Drawing.GraphicsUnit]::Pixel);$m.Dispose();$g.DrawString($(if($q){'PO: '}else{'PRZED: '})+$t[$i-1],$f,[Drawing.Brushes]::White,(($i-1)*$c+8),(10+$q*($c+45)));$q++}}
$g.Dispose();$r.Save("$PSScriptRoot\rc28_przed_po.png")
