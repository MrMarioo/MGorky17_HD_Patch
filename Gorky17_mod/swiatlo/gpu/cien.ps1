Add-Type -AssemblyName System.Drawing
$r=New-Object Drawing.Bitmap 1296,532;$g=[Drawing.Graphics]::FromImage($r);$g.Clear([Drawing.Color]::FromArgb(24,26,28));$g.TextRenderingHint='AntiAlias';$f=New-Object Drawing.Font 'Segoe UI Semibold',24,([Drawing.FontStyle]::Regular),([Drawing.GraphicsUnit]::Pixel);$p=New-Object Drawing.Pen ([Drawing.Color]::FromArgb(255,80,200,255)),2
$i=0;foreach($x in @(@('cien_bez.png','bez postaci'),@('cien_z2.png','3 probne postacie (niebieskie), cien z trojkatow'))){$m=[Drawing.Image]::FromFile("$PSScriptRoot\$($x[0])");$g.DrawImage($m,(8+648*$i),48,640,480);$m.Dispose();$g.DrawString($x[1],$f,[Drawing.Brushes]::White,(10+648*$i),8);
$i++}
$g.Dispose();$r.Save("$PSScriptRoot\$($args[0])")
