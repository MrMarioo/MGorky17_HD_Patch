param($dir,$out,$labels)
# joins DIR\z1.png .. zN.png into a grid of four columns with a caption above every cell
Add-Type -AssemblyName System.Drawing
$l=$labels.Split(',')
$first=[Drawing.Image]::FromFile("$dir\z1.png")
$c=$first.Width
$first.Dispose()
$r=New-Object Drawing.Bitmap ($c*4),(($c+50)*[int][Math]::Ceiling($l.Count/4))
$g=[Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50,50,50))
$g.TextRenderingHint='AntiAliasGridFit'
$f=New-Object Drawing.Font 'Segoe UI',28,'Regular',([Drawing.GraphicsUnit]::Pixel)
$s=New-Object Drawing.StringFormat
$s.Alignment='Center'
for($k=0;$k -lt $l.Count;$k++){
    $x=($k%4)*$c
    $y=[int][Math]::Floor($k/4)*($c+50)
    $i=[Drawing.Image]::FromFile("$dir\z$($k+1).png")
    $g.DrawImage($i,$x,$y+50,$c,$c)
    $i.Dispose()
    $g.DrawString($l[$k],$f,[Drawing.Brushes]::White,(New-Object Drawing.RectangleF $x,($y+6),$c,44),$s)
}
$r.Save($out)
