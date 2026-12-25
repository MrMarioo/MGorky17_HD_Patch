Add-Type -AssemblyName System.Drawing
$d='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\spiewajacy_meshy'
$b=New-Object Drawing.Bitmap 1800,2520,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::Black)
$f=New-Object Drawing.Font 'Arial',18,([Drawing.FontStyle]::Bold);$y=0
foreach($r in @(@('PRZED - w ruchu','z_m1.png'),@('PO - w ruchu','z_m2.png'),@('PRZED - spoczynek','z_r1.png'),@('PO - spoczynek','z_r2.png'))){$i=[Drawing.Image]::FromFile("$d\$($r[1])");$g.DrawString($r[0],$f,[Drawing.Brushes]::White,10,$y);$g.DrawImage($i,(New-Object Drawing.Rectangle 0,($y+30),1800,600),(New-Object Drawing.Rectangle 0,0,1800,600),[Drawing.GraphicsUnit]::Pixel);$i.Dispose();$y+=630}
$g.Dispose();$b.Save("$d\mutant_reka_przed_po.png");$b.Dispose()
