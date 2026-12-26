# powershell -File podpisy.ps1 in.png out.png : adds the row and column captions to the comparison made by widok.js
param($in,$out)
Add-Type -AssemblyName System.Drawing
$i=[Drawing.Image]::FromFile($in)
$h=$i.Height/3
$c=$i.Width/4
$r=New-Object Drawing.Bitmap ($i.Width+330),($i.Height+70)
$g=[Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50,50,50))
$g.TextRenderingHint='AntiAliasGridFit'
$g.DrawImage($i,330,70,$i.Width,$i.Height)
$px=[Drawing.GraphicsUnit]::Pixel
$f=New-Object Drawing.Font 'Segoe UI',36,'Bold',$px
$f2=New-Object Drawing.Font 'Segoe UI',28,'Regular',$px
$w=[Drawing.Brushes]::White
$n=[Drawing.Brushes]::LightGreen
$g.DrawString('PRZED',$f,$w,20,(70+$h/2-40))
$g.DrawString('PO, wersja A',$f,$n,20,(70+$h*1.5-40))
$g.DrawString('jak z Meshy',$f2,$w,20,(70+$h*1.5+10))
$g.DrawString('PO, wersja B',$f,$n,20,(70+$h*2.5-40))
$g.DrawString("ciemniejsza (x0,92),`nkolor jak w grze",$f2,$w,20,(70+$h*2.5+10))
$s=New-Object Drawing.StringFormat
$s.Alignment='Center'
$k=0
foreach($t in @("zamkni$([char]0x119)ta","w trakcie otwierania","otwarta","otwarta, od ty$([char]0x142)u")){$g.DrawString($t,$f2,$w,(New-Object Drawing.RectangleF (330+$k*$c),16,$c,50),$s);$k++}
$g.Dispose()
$i.Dispose()
$r.Save($out)
