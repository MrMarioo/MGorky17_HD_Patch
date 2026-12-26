param($dir,$names,$out)
Add-Type -AssemblyName System.Drawing
$m=$names.Split(',')|%{[Drawing.Image]::FromFile("$dir\$_.png")}
$w=($m|Measure-Object Width -Sum).Sum
$r=New-Object Drawing.Bitmap ([int]$w),($m[0].Height)
$g=[Drawing.Graphics]::FromImage($r)
$x=0
foreach($i in $m){$g.DrawImage($i,$x,0,$i.Width,$i.Height);$x+=$i.Width}
$r.Save($out)
