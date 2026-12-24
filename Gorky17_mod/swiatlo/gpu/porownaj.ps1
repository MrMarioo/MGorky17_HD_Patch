Add-Type -AssemblyName System.Drawing
$r=New-Object Drawing.Bitmap 1296,1000;$g=[Drawing.Graphics]::FromImage($r);$g.Clear([Drawing.Color]::FromArgb(24,26,28));$g.TextRenderingHint='AntiAlias';$f=New-Object Drawing.Font 'Segoe UI Semibold',26,([Drawing.FontStyle]::Regular),([Drawing.GraphicsUnit]::Pixel)
$m=[Drawing.Image]::FromFile("$PSScriptRoot\przed_160_0.png");$g.DrawImage($m,8,44,640,480);$m.Dispose();$m=[Drawing.Image]::FromFile("$PSScriptRoot\po_160_0.png");$g.DrawImage($m,656,44,640,480);$m.Dispose()
$g.DrawString('PRZED (z gry)',$f,[Drawing.Brushes]::White,10,6);$g.DrawString('PO: swiatlo liczone na karcie',$f,[Drawing.Brushes]::White,658,6)
$m=[Drawing.Image]::FromFile("$PSScriptRoot\po_0_240.png");$g.DrawImage($m,8,524,640,480);$m.Dispose();$m=[Drawing.Image]::FromFile("$PSScriptRoot\po_320_120.png");$g.DrawImage($m,656,524,640,480);$m.Dispose()
$g.Dispose();$r.Save("$PSScriptRoot\$($args[0])")
