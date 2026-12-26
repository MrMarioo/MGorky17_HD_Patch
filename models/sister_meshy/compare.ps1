param($a,$b,$o,$labels)
Add-Type -AssemblyName System.Drawing
$r=New-Object Drawing.Bitmap 3240,1130;$g=[Drawing.Graphics]::FromImage($r);$g.Clear([Drawing.Color]::FromArgb(50,50,50));$g.TextRenderingHint='AntiAliasGridFit'
$px=[Drawing.GraphicsUnit]::Pixel
$i=0;foreach($p in $a,$b){$m=[Drawing.Image]::FromFile($p);$g.DrawImage($m,(120+$i*1560),80,1560,1040);$m.Dispose();$i++}
$f=New-Object Drawing.Font 'Segoe UI',40,'Bold',$px;$f2=New-Object Drawing.Font 'Segoe UI',34,'Regular',$px
$g.DrawString('PRZED',$f,[Drawing.Brushes]::White,2,310);$g.DrawString('PO',$f,[Drawing.Brushes]::LightGreen,25,830)
$c=New-Object Drawing.StringFormat;$c.Alignment='Center'
$i=0;foreach($t in $labels.Split(',')){$g.DrawString($t,$f2,[Drawing.Brushes]::White,(New-Object Drawing.RectangleF (120+$i*520),20,520,50),$c);$i++}
$r.Save($o)
