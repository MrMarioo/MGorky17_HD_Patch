param($dir,$names,$out,$mode)
Add-Type -AssemblyName System.Drawing
$m=$names.Split(',')|%{[Drawing.Image]::FromFile("$dir\$_.png")}
$down=$mode -eq 'down'
$w=if($down){$m[0].Width}else{($m|Measure-Object Width -Sum).Sum}
$h=if($down){($m|Measure-Object Height -Sum).Sum}else{$m[0].Height}
$r=New-Object Drawing.Bitmap ([int]$w),([int]$h)
$g=[Drawing.Graphics]::FromImage($r)
$x=0;$y=0
foreach($i in $m){$g.DrawImage($i,$x,$y,$i.Width,$i.Height);if($down){$y+=$i.Height}else{$x+=$i.Width}}
$r.Save($out)
