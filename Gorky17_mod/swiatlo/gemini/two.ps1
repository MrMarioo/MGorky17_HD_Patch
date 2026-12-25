param($a,$b,$out,$x,$y,$w,$h)
Add-Type -AssemblyName System.Drawing
$A=[Drawing.Image]::FromFile($a); $B=[Drawing.Image]::FromFile($b); $x=[int]$x;$y=[int]$y;$w=[int]$w;$h=[int]$h
$o=New-Object Drawing.Bitmap ($w+16),($h*2+100); $g=[Drawing.Graphics]::FromImage($o); $g.Clear([Drawing.Color]::FromArgb(24,24,28))
$f=New-Object Drawing.Font 'Segoe UI',20; $br=[Drawing.Brushes]::White
$g.DrawString('PRZED: blysk teraz w grze',$f,$br,10,4); $g.DrawImage($A,[Drawing.Rectangle]::new(8,44,$w,$h),[Drawing.Rectangle]::new($x,$y,$w,$h),[Drawing.GraphicsUnit]::Pixel)
$g.DrawString('PO: blysk mocniejszy (x3,5), dalszy zasieg, dluzej gasnie',$f,$br,10,($h+52)); $g.DrawImage($B,[Drawing.Rectangle]::new(8,($h+92),$w,$h),[Drawing.Rectangle]::new($x,$y,$w,$h),[Drawing.GraphicsUnit]::Pixel)
$o.Save($out); $A.Dispose(); $B.Dispose()
