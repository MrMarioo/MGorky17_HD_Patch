param($out,$rows,$cols,[string]$files)
# joins the pictures side by side; rows and cols are captions separated by |, a caption line after ~ is smaller
Add-Type -AssemblyName System.Drawing
$m=@($files -split ',' | ForEach-Object {[Drawing.Image]::FromFile($_)})
$w=($m | Measure-Object Width -Sum).Sum
$h=$m[0].Height
$r=New-Object Drawing.Bitmap ([int]$w+330),([int]$h+70)
$g=[Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50,50,50))
$g.TextRenderingHint='AntiAliasGridFit'
$x=330
foreach($i in $m){$g.DrawImage($i,$x,70,$i.Width,$i.Height);$x+=$i.Width;$i.Dispose()}
$px=[Drawing.GraphicsUnit]::Pixel
$f=New-Object Drawing.Font 'Segoe UI',36,'Bold',$px
$f2=New-Object Drawing.Font 'Segoe UI',26,'Regular',$px
$l=$rows -split '\|'
for($k=0;$k -lt $l.Count;$k++){
    $t=$l[$k] -split '~'
    $y=70+$h/$l.Count*($k+.5)
    $c=[Drawing.Brushes]::LightGreen
    if($k -eq 0){$c=[Drawing.Brushes]::White}
    $g.DrawString($t[0],$f,$c,16,($y-46))
    if($t.Count -gt 1){$g.DrawString($t[1],$f2,[Drawing.Brushes]::White,(New-Object Drawing.RectangleF 18,($y+4),306,120))}
}
$s=New-Object Drawing.StringFormat
$s.Alignment='Center'
$n=$cols -split '\|'
$c=$w/$n.Count
for($k=0;$k -lt $n.Count;$k++){$g.DrawString($n[$k],$f2,[Drawing.Brushes]::White,(New-Object Drawing.RectangleF (330+$k*$c),18,$c,50),$s)}
$r.Save($out)
