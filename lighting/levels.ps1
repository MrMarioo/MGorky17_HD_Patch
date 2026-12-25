Add-Type -AssemblyName System.Drawing
$d="$PSScriptRoot\plansze_portu";$px=[Drawing.GraphicsUnit]::Pixel;$f=New-Object Drawing.Font 'Segoe UI Semibold',22,([Drawing.FontStyle]::Regular),$px
$jpg=[Drawing.Imaging.ImageCodecInfo]::GetImageEncoders()|?{$_.MimeType -eq 'image/jpeg'};$ep=New-Object Drawing.Imaging.EncoderParameters 1;$ep.Param[0]=New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality),([long]92)
function New-Plansza($pl,$kol,$out){$cw=[int](2560/$kol);$ch=[int]($cw*.72);$wr=[math]::Ceiling($pl.Count/$kol);$r=New-Object Drawing.Bitmap 2560,($wr*$ch);$g=[Drawing.Graphics]::FromImage($r);$g.Clear([Drawing.Color]::FromArgb(24,26,28));$g.InterpolationMode='HighQualityBicubic';$g.TextRenderingHint='AntiAlias';$i=0
 foreach($x in $pl){$m=[Drawing.Image]::FromFile($x.FullName);$s=[math]::Min(($cw-16)/$m.Width,($ch-48)/$m.Height);$w=[int]($m.Width*$s);$h=[int]($m.Height*$s);$x0=$cw*($i%$kol);$y0=$ch*[math]::Floor($i/$kol);$g.DrawString("$($x.BaseName)  ($($m.Width)x$($m.Height))",$f,[Drawing.Brushes]::White,($x0+8),($y0+6));$g.DrawImage($m,[int]($x0+($cw-$w)/2),[int]($y0+40+($ch-48-$h)/2),$w,$h);"$($x.BaseName) $($m.Width)x$($m.Height)";$m.Dispose();$i++}
 $g.Dispose();$r.Save("$PSScriptRoot\$out",$jpg,$ep);$r.Dispose()}
$a=Get-ChildItem "$d\01_port*"|Sort-Object Name;$b=Get-ChildItem "$d\01__port*"|Sort-Object Name
New-Plansza $a 3 'port_mapa_i_wnetrza.jpg';New-Plansza $b 3 'port_walki.jpg'
