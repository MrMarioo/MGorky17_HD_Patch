Add-Type -AssemblyName System.Drawing
foreach($n in 'm0','m1'){$m=[Drawing.Image]::FromFile("$PSScriptRoot\$n.bmp");"$n $($m.Width)x$($m.Height)";$m.Save("$PSScriptRoot\$n.png",[Drawing.Imaging.ImageFormat]::Png);$m.Dispose()}
