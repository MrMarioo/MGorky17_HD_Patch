Add-Type -AssemblyName System.Drawing
$r='C:\Users\Mario\Documents\gorky17_main_mod_folder\models\bron'
foreach($l in Get-Content "$r\ciemne14.txt"){ $a=$l.Trim() -split '\s+'; $f=[single]::Parse($a[2],[Globalization.CultureInfo]::InvariantCulture)
 $m=[Drawing.Image]::FromFile("$r\glb\$($a[0]).png"); $b=New-Object Drawing.Bitmap $m.Width,$m.Height,([Drawing.Imaging.PixelFormat]::Format24bppRgb); $g=[Drawing.Graphics]::FromImage($b)
 $c=New-Object Drawing.Imaging.ColorMatrix; $c.Matrix00=$f; $c.Matrix11=$f; $c.Matrix22=$f; $t=New-Object Drawing.Imaging.ImageAttributes; $t.SetColorMatrix($c)
 $g.DrawImage($m,(New-Object Drawing.Rectangle 0,0,$m.Width,$m.Height),0,0,$m.Width,$m.Height,[Drawing.GraphicsUnit]::Pixel,$t); $g.Dispose(); $m.Dispose(); $b.Save("$r\nowe\$($a[1]).png"); "$($a[1]) $($b.Width)x$($b.Height)"; $b.Dispose() }
