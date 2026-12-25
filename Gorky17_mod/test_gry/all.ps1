Add-Type -AssemblyName System.Drawing
$f=@(Get-ChildItem "$PSScriptRoot\proba1\*.jpg"|Sort-Object Name)+@(Get-ChildItem "$PSScriptRoot\zrzuty\*.jpg"|Sort-Object Name|Select-Object -First 7)
$c=4;$w=480;$h=360;$r=New-Object Drawing.Bitmap ($c*$w),($h*[math]::Ceiling($f.Count/$c));$g=[Drawing.Graphics]::FromImage($r);$i=0
foreach($x in $f){$m=[Drawing.Image]::FromFile($x.FullName);$X0=$w*($i%$c);$Y0=$h*[math]::Floor($i/$c);$g.DrawImage($m,(New-Object Drawing.Rectangle $X0,$Y0,$w,$h),(New-Object Drawing.Rectangle 320,0,1920,1440),[Drawing.GraphicsUnit]::Pixel);$g.DrawString($x.Directory.Name+' '+$x.Name,(New-Object Drawing.Font 'Arial',11),[Drawing.Brushes]::Yellow,$X0,$Y0);$m.Dispose();$i++}
$g.Dispose();$r.Save("$PSScriptRoot\wsz.png")
