Add-Type -AssemblyName System.Drawing
$d=$PSScriptRoot; $m=[Drawing.Image]::FromFile("$d\_g4.png"); $r=New-Object Drawing.Bitmap $m; $m.Dispose(); $g=[Drawing.Graphics]::FromImage($r); $f=New-Object Drawing.Font 'Arial',22,([Drawing.FontStyle]::Bold)
$g.DrawString('PRZED - tak jak teraz w grze',$f,[Drawing.Brushes]::White,8,6); $g.DrawString('PO - poprawka',$f,[Drawing.Brushes]::LightGreen,8,526)
$g.Dispose(); $r.Save("$d\..\garcia_smierc_przed_po.png"); $r.Dispose(); Start-Process (Resolve-Path "$d\..\garcia_smierc_przed_po.png")
