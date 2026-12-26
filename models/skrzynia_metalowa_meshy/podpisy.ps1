param($in,$out)
Add-Type -AssemblyName System.Drawing
$i=[Drawing.Image]::FromFile($in)
$h=$i.Height/3
$c=$i.Width/4
$r=New-Object Drawing.Bitmap ($i.Width+290),($i.Height+70)
$g=[Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50,50,50))
$g.TextRenderingHint='AntiAliasGridFit'
$g.DrawImage($i,290,70,$i.Width,$i.Height)
$px=[Drawing.GraphicsUnit]::Pixel
$f=New-Object Drawing.Font 'Segoe UI',36,'Bold',$px
$f2=New-Object Drawing.Font 'Segoe UI',28,'Regular',$px
$g.DrawString('PRZED',$f,[Drawing.Brushes]::White,20,(70+$h/2-40))
$g.DrawString('PO, wersja A',$f,[Drawing.Brushes]::LightGreen,20,(70+$h*1.5-40))
$g.DrawString('jak z Meshy',$f2,[Drawing.Brushes]::White,20,(70+$h*1.5+10))
$g.DrawString('PO, wersja B',$f,[Drawing.Brushes]::LightGreen,20,(70+$h*2.5-40))
$g.DrawString("ciemniejsza (x0,74)",$f2,[Drawing.Brushes]::White,20,(70+$h*2.5+10))
$s=New-Object Drawing.StringFormat
$s.Alignment='Center'
$k=0
foreach($t in @("prz$([char]0xF3)d","z g$([char]0xF3)ry pod skosem","wieko z g$([char]0xF3)ry","ty$([char]0x142) pod skosem")){$g.DrawString($t,$f2,[Drawing.Brushes]::White,(New-Object Drawing.RectangleF (290+$k*$c),16,$c,50),$s);$k++}
$r.Save($out)
