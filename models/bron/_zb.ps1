Add-Type -AssemblyName System.Drawing
$r='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\bron'; $n='karabin','strzelba','Uzi','pistolet','rewolwer','strzalki','rakietnica','wyrzutnia','miotacz ognia','napalm','azot','jonowy','blaster','paralizator','siekiera','noz','kij','lom','mlot'
$b=New-Object Drawing.Bitmap 2400,2140; $g=[Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(24,24,24)); $g.InterpolationMode='HighQualityBicubic'; $f=New-Object Drawing.Font 'Arial',13,([Drawing.FontStyle]::Bold)
for($i=0;$i -lt 19;$i++){ $m=[Drawing.Image]::FromFile("$r\_k$([int][Math]::Floor($i/5)+1).png"); $x=($i%5)*480; $y=[int][Math]::Floor($i/5)*535; $s=($i%5)*510
 foreach($k in 0,1){ $yy=$y+$k*262; $g.DrawImage($m,(New-Object Drawing.Rectangle ($x+3),($yy+24),474,236),(New-Object Drawing.Rectangle 0,($s+$k*250),600,250),[Drawing.GraphicsUnit]::Pixel); $g.DrawString("$(if($k){'PO'}else{'PRZED'}) - $($n[$i])",$f,$(if($k){[Drawing.Brushes]::LightGreen}else{[Drawing.Brushes]::White}),($x+4),($yy+2)) }; $m.Dispose() }
$g.Dispose(); $b.Save("$r\bronie_przed_po.png"); $b.Dispose(); Start-Process "$r\bronie_przed_po.png"
