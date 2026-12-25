param($in,$out,$labels)
Add-Type -AssemblyName System.Drawing
$i=[Drawing.Image]::FromFile($in)
$l=$labels.Split(',')
$c=$i.Width/$l.Count
$r=New-Object Drawing.Bitmap ($i.Width+150),($i.Height+70)
$g=[Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50,50,50))
$g.TextRenderingHint='AntiAliasGridFit'
$g.DrawImage($i,150,70,$i.Width,$i.Height)
$px=[Drawing.GraphicsUnit]::Pixel
$f=New-Object Drawing.Font 'Segoe UI',36,'Bold',$px
$f2=New-Object Drawing.Font 'Segoe UI',32,'Regular',$px
$g.DrawString('PRZED',$f,[Drawing.Brushes]::White,8,(70+$i.Height/4-20))
$g.DrawString('PO',$f,[Drawing.Brushes]::LightGreen,40,(70+$i.Height*3/4-20))
$s=New-Object Drawing.StringFormat
$s.Alignment='Center'
for($k=0;$k -lt $l.Count;$k++){$g.DrawString($l[$k],$f2,[Drawing.Brushes]::White,(New-Object Drawing.RectangleF (150+$k*$c),14,$c,50),$s)}
$r.Save($out)
