param($in,$out)
Add-Type -AssemblyName System.Drawing
$i=[Drawing.Image]::FromFile($in)
$rows=4
$h=$i.Height/$rows
$c=$i.Width/3
$r=New-Object Drawing.Bitmap ($i.Width+330),($i.Height+70)
$g=[Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50,50,50))
$g.TextRenderingHint='AntiAliasGridFit'
$g.DrawImage($i,330,70,$i.Width,$i.Height)
$px=[Drawing.GraphicsUnit]::Pixel
$f=New-Object Drawing.Font 'Segoe UI',36,'Bold',$px
$f2=New-Object Drawing.Font 'Segoe UI',28,'Regular',$px
$names=@(@('PRZED','w grze teraz'),@('PO, wersja A','jak z Meshy'),@('PO, wersja B',"ciemniejsza (x0,58)"),@('PO, wersja C','barwa jak w grze'))
for($k=0;$k -lt $rows;$k++){
  $y=70+$h*($k+0.5)-40
  $b=if($k){[Drawing.Brushes]::LightGreen}else{[Drawing.Brushes]::White}
  $g.DrawString($names[$k][0],$f,$b,20,$y)
  $g.DrawString($names[$k][1],$f2,[Drawing.Brushes]::White,20,($y+50))
}
$s=New-Object Drawing.StringFormat
$s.Alignment='Center'
$k=0
foreach($t in @("prz$([char]0xF3)d","prz$([char]0xF3)d pod skosem","ty$([char]0x142) pod skosem")){
  $g.DrawString($t,$f2,[Drawing.Brushes]::White,(New-Object Drawing.RectangleF (330+$k*$c),16,$c,50),$s)
  $k++
}
$r.Save($out)
