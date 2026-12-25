Add-Type -AssemblyName System.Drawing
$r='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\bron'; $n='karabin','strzelba','Uzi','pistolet','rewolwer','strzalki','rakietnica','wyrzutnia','miotacz ognia','napalm','azot','jonowy','blaster','paralizator','siekiera','noz','kij','lom','mlot'
$b=New-Object Drawing.Bitmap 2000,2560; $g=[Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(24,24,24)); $g.InterpolationMode='HighQualityBicubic'; $f=New-Object Drawing.Font 'Arial',12,([Drawing.FontStyle]::Bold)
$t='ORYGINAL','PRZED','PO'; $src='k','k','p'; $off=0,250,250; $br=[Drawing.Brushes]::Gray,[Drawing.Brushes]::White,[Drawing.Brushes]::LightGreen
for($i=0;$i -lt 19;$i++){ $x=($i%5)*400; $y=[int][Math]::Floor($i/5)*640; $s=($i%5)*510
 foreach($k in 0,1,2){ $m=[Drawing.Image]::FromFile("$r\_$($src[$k])$([int][Math]::Floor($i/5)+1).png"); $yy=$y+$k*208; $g.DrawImage($m,(New-Object Drawing.Rectangle ($x+3),($yy+22),394,184),(New-Object Drawing.Rectangle 0,($s+$off[$k]),600,250),[Drawing.GraphicsUnit]::Pixel); $g.DrawString("$($t[$k]) - $($n[$i])",$f,$br[$k],($x+4),($yy+2)); $m.Dispose() } }
$g.Dispose(); $b.Save("$r\bronie_przyciemnione.png"); $b.Dispose(); Start-Process "$r\bronie_przyciemnione.png"
