Add-Type -AssemblyName System.Drawing
$d='C:\Users\Mario\Documents\gorky17_main_mod_folder\icons';$l='PORTRETY','BRON','PRZEDMIOTY';$h=780,1380,1150;$im=@('portrety','bron','przedmioty'|ForEach-Object{[Drawing.Image]::FromFile("$d\plansza_$_.png")})
$H=0;foreach($m in $im){$H+=$m.Height+44};$b=New-Object Drawing.Bitmap 1980,$H,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::FromArgb(42,42,42));$f=New-Object Drawing.Font 'Arial',18,([Drawing.FontStyle]::Bold);$y=0
for($i=0;$i -lt 3;$i++){$g.FillRectangle([Drawing.Brushes]::Black,0,$y,1980,40);$g.DrawString("$($l[$i]): w kazdym rzedzie gora = PRZED, dol = PO",$f,[Drawing.Brushes]::Yellow,10,$y+5);$g.DrawImage($im[$i],0,$y+42,$im[$i].Width,$im[$i].Height);$y+=$im[$i].Height+44;$im[$i].Dispose()}
$g.Dispose();$b.Save("$d\PRZED_PO_ikony.png");$b.Dispose()
