Add-Type -AssemblyName System.Drawing
$d='C:\Users\Mario\Documents\gorky17_main_mod_folder\icons';$b=New-Object Drawing.Bitmap 2160,1280;$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::Black);$f=New-Object Drawing.Font 'Arial',20,([Drawing.FontStyle]::Bold);$y=0
foreach($k in @(@('PRZED (teraz w grze)','_przed.png'),@('PO','_po.png'))){$g.DrawString($k[0],$f,[Drawing.Brushes]::White,8,($y+3));$m=[Drawing.Image]::FromFile("$d\$($k[1])");$g.DrawImage($m,0,($y+40),2160,600);$m.Dispose();$y+=640}
$g.Dispose();$b.Save("$d\roz_PRZED_PO.png");$b.Dispose()
