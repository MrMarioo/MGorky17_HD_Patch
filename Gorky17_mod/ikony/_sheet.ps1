Add-Type -AssemblyName System.Drawing
$fs=Get-ChildItem "$PWD\png" -Filter 'icons__*_0.png'
$b=New-Object Drawing.Bitmap 1950,1540;$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::FromArgb(45,45,45));$f=New-Object Drawing.Font 'Arial',8;$i=0
foreach($x in $fs){$m=[Drawing.Image]::FromFile($x.FullName);$c=$i%15;$r=[int][Math]::Floor($i/15);$s=[Math]::Min(1.4,126.0/$m.Width);$g.DrawImage($m,[int]($c*130),[int]($r*165+14),[int]($m.Width*$s),[int]($m.Height*$s));$g.DrawString(($x.Name -replace 'icons__|_0.png',''),$f,[Drawing.Brushes]::Yellow,$c*130,$r*165);$m.Dispose();$i++}
$b.Save("$PWD\ikony_wszystkie.png")
$b=New-Object Drawing.Bitmap 1920,1500;$g=[Drawing.Graphics]::FromImage($b);$g.Clear([Drawing.Color]::FromArgb(45,45,45));$i=0
foreach($x in 'menu_0','inventory_0','raport_0','credits_0','game_box_0','sejf_0','herostats_0','save_0','giveman_0'){$m=[Drawing.Image]::FromFile("$PWD\png\$x.png");$g.DrawImage($m,($i%3)*640,[int][Math]::Floor($i/3)*500+15,$m.Width,$m.Height);$g.DrawString($x,$f,[Drawing.Brushes]::Yellow,($i%3)*640,[int][Math]::Floor($i/3)*500);$m.Dispose();$i++}
$b.Save("$PWD\ekrany.png")
