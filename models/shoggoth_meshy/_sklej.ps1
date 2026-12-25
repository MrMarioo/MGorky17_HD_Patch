Add-Type -AssemblyName System.Drawing
$d='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\shoggoth_meshy'
$a=[Drawing.Image]::FromFile("$d\_przed.png");$b=[Drawing.Image]::FromFile("$d\_po.png")
$o=New-Object Drawing.Bitmap $a.Width,($a.Height+$b.Height+120);$g=[Drawing.Graphics]::FromImage($o);$g.Clear([Drawing.Color]::FromArgb(24,24,24))
$f=New-Object Drawing.Font 'Arial',36,([Drawing.FontStyle]::Bold);$w=[Drawing.Brushes]::White
$g.DrawString('PRZED (oryginal)',$f,$w,20,5);$g.DrawImage($a,0,60,$a.Width,$a.Height)
$g.DrawString('PO (nowy, bez lap na pysku)',$f,$w,20,$a.Height+65);$g.DrawImage($b,0,$a.Height+120,$b.Width,$b.Height)
$o.Save("$d\shoggoth_przed_po.png");$g.Dispose();$o.Dispose();$a.Dispose();$b.Dispose()
