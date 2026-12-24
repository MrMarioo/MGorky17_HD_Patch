Add-Type -AssemblyName System.Drawing
$d=$PSScriptRoot;$m=[Drawing.Image]::FromFile("$d\hound_c.png");$r=New-Object Drawing.Bitmap $m;$m.Dispose();$g=[Drawing.Graphics]::FromImage($r);$f=New-Object Drawing.Font 'Arial',18,([Drawing.FontStyle]::Bold)
$g.DrawString('ORYGINAL: chod, chod, smierc',$f,[Drawing.Brushes]::White,8,4);$g.DrawString('NASZ HOUND',$f,[Drawing.Brushes]::White,8,524);$p=New-Object Drawing.Pen ([Drawing.Color]::Red),3;$g.DrawEllipse($p,635,690,170,125);$g.DrawEllipse($p,110,680,110,90);$g.Dispose();$r.Save("$d\hound_blad.png");Start-Process "$d\hound_blad.png"
