param($a,$b,$out)
Add-Type -AssemblyName System.Drawing
$im=@([Drawing.Image]::FromFile($a),[Drawing.Image]::FromFile($b)); $f=New-Object Drawing.Font 'Arial',11
foreach($v in 0,1,2){ $b=New-Object Drawing.Bitmap 1640,1720; $g=[Drawing.Graphics]::FromImage($b); $g.InterpolationMode='HighQualityBicubic'
 foreach($k in 0,1){ $ox=$k*820; $g.DrawImage($im[$k],(New-Object Drawing.Rectangle $ox,0,819,1720),(New-Object Drawing.Rectangle ($v*512),400,512,1075),[Drawing.GraphicsUnit]::Pixel)
  $s=1.6; for($x=0;$x -lt 512;$x+=50){$g.DrawLine([Drawing.Pens]::Lime,[single]($ox+$x*$s),0,[single]($ox+$x*$s),1000);$g.DrawString("$($v*512+$x)",$f,[Drawing.Brushes]::Yellow,[single]($ox+$x*$s),0)}
  for($y=400;$y -lt 1024;$y+=50){$q=($y-400)*$s;$g.DrawLine([Drawing.Pens]::Lime,$ox,[single]$q,($ox+819),[single]$q);$g.DrawString("$y",$f,[Drawing.Brushes]::Yellow,$ox,[single]$q)} }
 $c=$b.Clone((New-Object Drawing.Rectangle 0,0,1640,1000),$b.PixelFormat); $c.Save("$out$v.png"); $g.Dispose(); $b.Dispose(); $c.Dispose() }
