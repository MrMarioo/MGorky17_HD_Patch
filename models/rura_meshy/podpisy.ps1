# Adds captions: -cells "a;b;.." puts one above each cell of a grid, -cols "a;b" -rows "a|b;c|d" label the columns and rows of a comparison; ~XXXX in a caption is a hexadecimal character code
param($in,$out,$cols,$rows,$cells,[int]$wide=3)
Add-Type -AssemblyName System.Drawing
function Convert-Text($t){[regex]::Replace($t,'~([0-9A-F]{4})',{param($m)[string][char][Convert]::ToInt32($m.Groups[1].Value,16)})}
$i=[Drawing.Image]::FromFile($in)
$px=[Drawing.GraphicsUnit]::Pixel
$big=New-Object Drawing.Font 'Segoe UI',36,'Bold',$px
$small=New-Object Drawing.Font 'Segoe UI',26,'Regular',$px
$mid=New-Object Drawing.StringFormat
$mid.Alignment='Center'
$white=[Drawing.Brushes]::White
$green=[Drawing.Brushes]::LightGreen
if($cells){
  $l=$cells.Split(';')
  $c=[int]($i.Width/$l.Count)
  $n=[Math]::Ceiling($l.Count/$wide)
  $r=New-Object Drawing.Bitmap ($c*$wide),(($c+50)*$n)
}else{
  $l=$cols.Split(';')
  $c=[int]($i.Width/$l.Count)
  $q=$rows.Split(';')
  $r=New-Object Drawing.Bitmap ($i.Width+330),($i.Height+60)
}
$g=[Drawing.Graphics]::FromImage($r)
$g.Clear([Drawing.Color]::FromArgb(50,50,50))
$g.TextRenderingHint='AntiAliasGridFit'
if($cells){
  for($k=0;$k -lt $l.Count;$k++){
    $x=($k%$wide)*$c
    $y=[Math]::Floor($k/$wide)*($c+50)
    $g.DrawImage($i,(New-Object Drawing.Rectangle $x,($y+50),$c,$c),($k*$c),0,$c,$c,$px)
    $g.DrawString((Convert-Text $l[$k]),$small,$white,(New-Object Drawing.RectangleF $x,($y+8),$c,40),$mid)
  }
}else{
  $g.DrawImage($i,330,60,$i.Width,$i.Height)
  for($k=0;$k -lt $l.Count;$k++){
    $g.DrawString((Convert-Text $l[$k]),$small,$white,(New-Object Drawing.RectangleF (330+$k*$c),14,$c,40),$mid)
  }
  $h=$i.Height/$q.Count
  for($k=0;$k -lt $q.Count;$k++){
    $t=(Convert-Text $q[$k]).Split('|')
    $y=60+$h*($k+0.5)-60
    $b=if($k){$green}else{$white}
    $g.DrawString($t[0],$big,$b,20,$y)
    for($m=1;$m -lt $t.Count;$m++){$g.DrawString($t[$m],$small,$white,20,($y+16+34*$m))}
  }
}
$r.Save($out)
