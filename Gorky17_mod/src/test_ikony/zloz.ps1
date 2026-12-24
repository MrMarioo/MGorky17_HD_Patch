param($a,$b,$o,$sx=1)
Add-Type -AssemblyName System.Drawing
$d=$PSScriptRoot; $i=[Drawing.Image]::FromFile("$d\$a"); $j=[Drawing.Image]::FromFile("$d\$b"); $w=$i.Width; $h=$i.Height; $k=[int]($h*0.95)
$r=New-Object Drawing.Bitmap $w,($k*2+60); $g=[Drawing.Graphics]::FromImage($r); $g.Clear([Drawing.Color]::Black); $f=New-Object Drawing.Font 'Arial',16,([Drawing.FontStyle]::Bold)
$g.DrawString('PRZED - ikona jak teraz w grze',$f,[Drawing.Brushes]::White,8,2); $g.DrawImage($i,(New-Object Drawing.Rectangle 0,30,$w,$k),(New-Object Drawing.Rectangle 0,0,$w,$k),[Drawing.GraphicsUnit]::Pixel)
$g.DrawString('PO - ostra ikona z latki',$f,[Drawing.Brushes]::LightGreen,8,($k+32)); $g.DrawImage($j,(New-Object Drawing.Rectangle 0,($k+60),$w,$k),(New-Object Drawing.Rectangle 0,0,$w,$k),[Drawing.GraphicsUnit]::Pixel)
$g.Dispose(); $r.Save("$d\$o"); $r.Dispose(); $i.Dispose(); $j.Dispose()
