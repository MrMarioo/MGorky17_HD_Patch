param($n,$tytul)
Add-Type -AssemblyName System.Drawing
$r='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\twarze'; $b=New-Object Drawing.Bitmap 2304,1480; $g=[Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(24,24,24)); $g.InterpolationMode='HighQualityBicubic'; $f=New-Object Drawing.Font 'Arial',22,([Drawing.FontStyle]::Bold); $i=0
foreach($q in @(@("${n}_glowa","${n}_przed2","PRZED"),@("${n}_po","${n}_po2","PO"))){ $y=$i*740; foreach($k in 0,1){ $m=[Drawing.Image]::FromFile("$r\$($q[$k]).png"); $g.DrawImage($m,(New-Object Drawing.Rectangle ($k*1152),($y+40),1152,700),(New-Object Drawing.Rectangle 0,91,1536,933),[Drawing.GraphicsUnit]::Pixel); $m.Dispose() }; $g.DrawString("$($q[2]) - $tytul",$f,[Drawing.Brushes]::White,8,($y+2)); $i++ }
$g.Dispose(); $b.Save("$r\${n}_przed_po_v2.png"); $b.Dispose()
