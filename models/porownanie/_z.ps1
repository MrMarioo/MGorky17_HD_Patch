Add-Type -AssemblyName System.Drawing
$r='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\porownanie'; $n='Sullivan','Owicz','Trantigne','Wasilij','Garcia','Judge','Judge Slave','Cutter Pill','Sfinks','Spiewajacy mutant','Hound','Hornet','Squeaker','Stinger','Incubus'
$b=New-Object Drawing.Bitmap 2600,2550; $g=[Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(20,20,20)); $f=New-Object Drawing.Font 'Arial',14,([Drawing.FontStyle]::Bold)
for($i=0;$i -lt 15;$i++){ $m=[Drawing.Image]::FromFile("$r\_$('abc'[[int][Math]::Floor($i/5)]).png"); $x=($i%5)*520; $y=[int][Math]::Floor($i/5)*850
 foreach($k in 0,1){ $yy=$y+$k*422; $g.DrawImage($m,(New-Object Drawing.Rectangle ($x+2),$yy,516,418),(New-Object Drawing.Rectangle ($x+2),($k*400),516,400),[Drawing.GraphicsUnit]::Pixel); $g.DrawString("$(if($k){'PO'}else{'PRZED'}) - $($n[$i])",$f,$(if($k){[Drawing.Brushes]::LightGreen}else{[Drawing.Brushes]::White}),($x+6),($yy+4)) }; $m.Dispose() }
$g.Dispose(); $b.Save("$r\postacie_przed_po.png"); $b.Dispose()
