Add-Type -AssemblyName System.Drawing
$r=New-Object Drawing.Bitmap 1928,768;$g=[Drawing.Graphics]::FromImage($r);$g.Clear([Drawing.Color]::FromArgb(24,26,28));$g.TextRenderingHint='AntiAlias';$f=New-Object Drawing.Font 'Segoe UI Semibold',28,([Drawing.FontStyle]::Regular),([Drawing.GraphicsUnit]::Pixel);$i=0
foreach($x in @(@('tlo_truck\o.png','PRZED (z gry)'),@('truck_lampy3.png','PO: nowe swiatla'))){$m=[Drawing.Image]::FromFile("$PSScriptRoot\$($x[0])");$g.DrawImage($m,(968*$i),48,960,720);$g.DrawString($x[1],$f,[Drawing.Brushes]::White,(968*$i+12),5);$m.Dispose();$i++}
$g.Dispose();$r.Save("$PSScriptRoot\$($args[0])")
