Add-Type -AssemblyName System.Drawing
$d=$PSScriptRoot;$m=[Drawing.Image]::FromFile("$d\hr_ruch.png");$r=New-Object Drawing.Bitmap $m;$m.Dispose();$g=[Drawing.Graphics]::FromImage($r);$f=New-Object Drawing.Font 'Arial',20,([Drawing.FontStyle]::Bold)
$g.DrawString('PRZED - podwojna prawa reka',$f,[Drawing.Brushes]::White,8,4);$g.DrawString('PO - jedna reka',$f,[Drawing.Brushes]::LightGreen,8,524);$g.Dispose();$r.Save("$d\..\hound_meshy\hound_reka_przed_po.png")
