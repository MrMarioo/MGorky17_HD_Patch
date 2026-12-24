Add-Type -AssemblyName System.Drawing
$d=$PSScriptRoot;$m=[Drawing.Image]::FromFile("$d\hz_a.png");$r=New-Object Drawing.Bitmap $m;$m.Dispose();$g=[Drawing.Graphics]::FromImage($r);$f=New-Object Drawing.Font 'Arial',20,([Drawing.FontStyle]::Bold)
$g.DrawString('PRZED - rozmazany zad i kolec',$f,[Drawing.Brushes]::White,8,4);$g.DrawString('PO - gladka skora',$f,[Drawing.Brushes]::LightGreen,8,524);$g.Dispose();$r.Save("$d\..\hound_meshy\hound_zad_przed_po.png")
