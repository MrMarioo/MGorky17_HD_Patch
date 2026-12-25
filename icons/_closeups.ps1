Add-Type -AssemblyName System.Drawing
$b=New-Object Drawing.Bitmap 1500,640;$g=[Drawing.Graphics]::FromImage($b);$i=0
foreach($n in 'b15_siekiera','b16_bagnet','b17_kij','b18_lom','b19_mlot'){$m=[Drawing.Image]::FromFile("C:\Users\Mario\Documents\gorky17_main_mod_folder\assets\2_ikony\wzor_$n.png");$g.DrawImage($m,(($i%3)*500),([int][Math]::Floor($i/3)*320),500,312);$m.Dispose();$i++}
$g.Dispose();$b.Save('C:\Users\Mario\Documents\gorky17_main_mod_folder\icons\_zb.png');$b.Dispose()
