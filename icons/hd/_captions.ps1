Add-Type -AssemblyName System.Drawing
$m=[Drawing.Image]::FromFile("$PSScriptRoot\_b.png");$r=New-Object Drawing.Bitmap $m;$m.Dispose();$g=[Drawing.Graphics]::FromImage($r);$f=New-Object Drawing.Font 'Arial',18,([Drawing.FontStyle]::Bold)
$g.DrawString('PRZED - tak jest teraz w grze',$f,[Drawing.Brushes]::White,8,4);$g.DrawString('PO - ostre ikony',$f,[Drawing.Brushes]::LightGreen,8,4+$r.Height/2);$g.Dispose();$r.Save("$PSScriptRoot\ikony_ostre_przed_po.png")
