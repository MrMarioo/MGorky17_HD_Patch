Add-Type -AssemblyName System.Drawing
$d='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\spiewajacy_meshy'
$rows=@(@('ORYGINAL',"$d\mutant_arkusz_ok.png"),@('NOWY',"$d\spoczynek2.png"),@('NOWY W RUCHU',"$d\ruch2.png"))
$b=New-Object Drawing.Bitmap 1800,1890,([Drawing.Imaging.PixelFormat]::Format24bppRgb);$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::Black)
$f=New-Object Drawing.Font 'Arial',18,([Drawing.FontStyle]::Bold);$y=0
foreach($r in $rows){$i=[Drawing.Image]::FromFile($r[1]);$g.DrawString($r[0],$f,[Drawing.Brushes]::White,10,$y);$g.DrawImage($i,(New-Object Drawing.Rectangle 0,($y+30),1800,600),(New-Object Drawing.Rectangle 0,0,1800,600),[Drawing.GraphicsUnit]::Pixel);$i.Dispose();$y+=630}
$g.Dispose();$b.Save("$d\mutant_plansza.png");$b.Dispose()
