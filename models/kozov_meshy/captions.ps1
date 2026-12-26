param($in,$out,$labels)
Add-Type -AssemblyName System.Drawing
$i=[Drawing.Image]::FromFile($in)
$l=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($labels)).Split('|')
$h=$i.Height/3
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
$g.DrawString("jasno$([char]0x15B)$([char]0x107) z Meshy",$f2,[Drawing.Brushes]::White,20,(70+$h*1.5+10))
$g.DrawString('PO, wersja B',$f,[Drawing.Brushes]::LightGreen,20,(70+$h*2.5-40))
$g.DrawString("barwy jak w grze",$f2,[Drawing.Brushes]::White,20,(70+$h*2.5+10))
$s=New-Object Drawing.StringFormat
$s.Alignment='Center'
$w=$i.Width/$l.Count
for($k=0;$k -lt $l.Count;$k++){$g.DrawString($l[$k],$f2,[Drawing.Brushes]::White,(New-Object Drawing.RectangleF (290+$k*$w),16,$w,50),$s)}
$r.Save($out)
