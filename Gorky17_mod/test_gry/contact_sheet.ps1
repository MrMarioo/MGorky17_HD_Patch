param($n=4)
Add-Type -AssemblyName System.Drawing
$f=Get-ChildItem "$PSScriptRoot\zrzuty\*.jpg"|Sort-Object Name|Select-Object -Last $n; $r=New-Object Drawing.Bitmap 1920,(720*[math]::Ceiling($n/2)); $g=[Drawing.Graphics]::FromImage($r);$i=0
foreach($x in $f){$m=[Drawing.Image]::FromFile($x.FullName);$g.DrawImage($m,(New-Object Drawing.Rectangle (960*($i%2)),(720*[math]::Floor($i/2)),960,720),(New-Object Drawing.Rectangle 320,0,1920,1440),[Drawing.GraphicsUnit]::Pixel);$g.DrawString($x.Name,(New-Object Drawing.Font 'Arial',14),[Drawing.Brushes]::Yellow,(960*($i%2)),(720*[math]::Floor($i/2)));$m.Dispose();$i++}
$g.Dispose();$r.Save("$PSScriptRoot\maly.png")
