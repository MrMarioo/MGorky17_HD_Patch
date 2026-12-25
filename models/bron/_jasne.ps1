Add-Type -AssemblyName System.Drawing
$r='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\bron'
function Get-Jasne($f){$m=[Drawing.Image]::FromFile($f);$b=New-Object Drawing.Bitmap $m.Width,$m.Height;$g=[Drawing.Graphics]::FromImage($b);$a=New-Object Drawing.Imaging.ImageAttributes;$a.SetGamma(0.5);$g.DrawImage($m,(New-Object Drawing.Rectangle 0,0,$m.Width,$m.Height),0,0,$m.Width,$m.Height,[Drawing.GraphicsUnit]::Pixel,$a);$g.Dispose();$m.Dispose();$b}
$h=Get-Jasne "$r\mlot\hammer_oryginal6.png";$h.Save('C:\Users\Mario\Documents\gorky17_main_mod_folder\assets\2_ikony\wzor_b19_mlot_model.png');$h.Dispose()
$b=New-Object Drawing.Bitmap 1800,1200;$g=[Drawing.Graphics]::FromImage($b);$i=0;foreach($n in 'axe','bagnet','bejsbol','crowbar'){$m=Get-Jasne "$r\reczne\${n}_oryginal6.png";$g.DrawImage($m,(($i%2)*900),([int][Math]::Floor($i/2)*600),900,600);$m.Dispose();$i++};$g.Dispose();$b.Save("$r\reczne\_4.png");$b.Dispose()
