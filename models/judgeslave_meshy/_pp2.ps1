Add-Type -AssemblyName System.Drawing
$d='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\judgeslave_meshy';$b=New-Object Drawing.Bitmap 1800,2050;$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::FromArgb(24,24,24));$g.InterpolationMode='HighQualityBicubic';$f=New-Object Drawing.Font 'Arial',18,([Drawing.FontStyle]::Bold);$y=0
foreach($r in 'przed','po'){$g.FillRectangle([Drawing.Brushes]::Black,0,$y,1800,30);$g.DrawString($r.ToUpper()+'  (gora: rece rozsuniete, dol: szpony otwarte)',$f,[Drawing.Brushes]::White,10,$y);$c=0
foreach($k in 'A','B'){$m=[Drawing.Image]::FromFile("$d\z_$r$k.png");foreach($x in 0,600,1200){$g.DrawImage($m,(New-Object Drawing.Rectangle (($c%3)*600),($y+32+[int][Math]::Floor($c/3)*498),600,496),(New-Object Drawing.Rectangle ($x+0),70,600,496),[Drawing.GraphicsUnit]::Pixel);$c++};$m.Dispose()};$y+=1025}
$g.Dispose();$b.Save("$d\szpony_przed_po_2.png");$b.Dispose()
