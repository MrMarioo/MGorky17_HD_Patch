param($src,$sx,$sy,$out)
Add-Type -AssemblyName System.Drawing
$b=[System.Drawing.Bitmap]::FromFile($src); $o=New-Object byte[] (640*480*2); $i=0
for($y=0;$y -lt 480;$y++){for($x=0;$x -lt 640;$x++){$c=$b.GetPixel($x+[int]$sx,$y+[int]$sy); $v=(($c.R -shr 3) -shl 11) -bor (($c.G -shr 2) -shl 5) -bor ($c.B -shr 3); $o[$i]=$v -band 255; $o[$i+1]=$v -shr 8; $i+=2}}
[IO.File]::WriteAllBytes($out,$o)
