Add-Type -AssemblyName System.Drawing
$m=[Drawing.Image]::FromFile("$PSScriptRoot\scena_truck.png");$r=New-Object Drawing.Bitmap 1920,1080;$g=[Drawing.Graphics]::FromImage($r);$g.TextRenderingHint='AntiAlias';$g.DrawImage($m,0,0,1920,1080);$f=New-Object Drawing.Font 'Segoe UI Semibold',24,([Drawing.FontStyle]::Regular),([Drawing.GraphicsUnit]::Pixel);$i=0
foreach($t in 'zwykle swiatlo planszy','strzal obok (z lewej)','ogien obok (z prawej)'){foreach($q in 0,1){$s=$(if($q){'PO: '}else{'PRZED: '})+$t;$g.DrawString($s,$f,[Drawing.Brushes]::Black,(640*$i+14),(540*$q+12));$g.DrawString($s,$f,[Drawing.Brushes]::White,(640*$i+12),(540*$q+10))};$i++}
$g.DrawLine((New-Object Drawing.Pen ([Drawing.Color]::Gray),2),0,540,1920,540);$g.Dispose();$r.Save("$PSScriptRoot\swiatlo_truck.png")
