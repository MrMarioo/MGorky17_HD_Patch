param($out)
Add-Type -AssemblyName System.Drawing
$a=[Drawing.Image]::FromFile("$PWD\k2o.png"); $b=[Drawing.Image]::FromFile("$PWD\k3.png"); $c=[Drawing.Image]::FromFile("$PWD\k1o.png")
$r=New-Object Drawing.Rectangle 200,110,260,200; $W=780; $H=600
$o=New-Object Drawing.Bitmap ($W+16),($H*2+100); $g=[Drawing.Graphics]::FromImage($o); $g.Clear([Drawing.Color]::FromArgb(24,24,28)); $g.InterpolationMode='NearestNeighbor'
$f=New-Object Drawing.Font 'Segoe UI',20; $br=[Drawing.Brushes]::White
$g.DrawString('PRZED: obecna wersja (niebieski kontur = postacie)',$f,$br,10,4); $g.DrawImage($a,([Drawing.Rectangle]::new(8,44,$W,$H)),$r,'Pixel')
$g.DrawString('PO: grubsze i mocniejsze cienie',$f,$br,10,($H+52)); $g.DrawImage($b,([Drawing.Rectangle]::new(8,($H+92),$W,$H)),$r,'Pixel')
$o.Save($out); $a.Dispose(); $b.Dispose(); $c.Dispose()
