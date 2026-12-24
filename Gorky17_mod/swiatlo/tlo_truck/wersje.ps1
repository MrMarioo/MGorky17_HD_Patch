Add-Type -AssemblyName System.Drawing
$l=@(@('w_o.png','PRZED (z gry)'),@('w_us.png','A: samo wyostrzenie'),@('w_sd.png','B: detale AI, mocno'),@('w_o.png','PRZED (z gry)'),@('C.png','C: detale AI, delikatnie + ziarno'),@('D.png','D: B zmieszane z oryginalem + ziarno'))
$r=New-Object Drawing.Bitmap 2304,1640;$g=[Drawing.Graphics]::FromImage($r);$g.Clear([Drawing.Color]::FromArgb(24,26,28));$g.TextRenderingHint='AntiAlias';$f=New-Object Drawing.Font 'Segoe UI Semibold',28,([Drawing.FontStyle]::Regular),([Drawing.GraphicsUnit]::Pixel)
for($i=0;$i -lt 6;$i++){$m=[Drawing.Image]::FromFile("$PSScriptRoot\$($l[$i][0])");$x=768*($i%3);$y=820*[math]::Floor($i/3);$g.DrawImage($m,$x,($y+52),764,764);$g.DrawString($l[$i][1],$f,[Drawing.Brushes]::White,($x+12),($y+6));$m.Dispose()}
$g.Dispose();$r.Save("$PSScriptRoot\truck_wszystkie_wersje.png")
