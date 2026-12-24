Add-Type -AssemblyName System.Drawing
$r=New-Object Drawing.Bitmap 1920,1890;$g=[Drawing.Graphics]::FromImage($r);$b="$PSScriptRoot\zrzuty\"
function P($n,$sx,$sy,$sw,$sh,$dx,$dy){$f=(Get-ChildItem "$b$n*")[0].FullName;$m=[Drawing.Image]::FromFile($f);$g.DrawImage($m,(New-Object Drawing.Rectangle $dx,$dy,$sw,$sh),(New-Object Drawing.Rectangle $sx,$sy,$sw,$sh),[Drawing.GraphicsUnit]::Pixel);$m.Dispose()}
P 'z0017' 320 1230 1920 210 0 0
P 'z0015' 460 1030 900 300 0 220
P 'z0016' 460 1030 900 300 960 220
$i=0;foreach($n in 'z0005','z0007','z0008','z0009','z0010','z0011'){$f=(Get-ChildItem "$b$n*")[0].FullName;$m=[Drawing.Image]::FromFile($f);$g.DrawImage($m,(New-Object Drawing.Rectangle (640*($i%3)),(530+480*[math]::Floor($i/3)),636,477),(New-Object Drawing.Rectangle 320,0,1920,1440),[Drawing.GraphicsUnit]::Pixel);$m.Dispose();$i++}
$g.Dispose();$r.Save("$PSScriptRoot\zbl.png")
