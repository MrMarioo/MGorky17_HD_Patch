Add-Type -AssemblyName System.Drawing
$m=[Drawing.Image]::FromFile("$PSScriptRoot\rc28_oryginal6.png");"$($m.Width)x$($m.Height)";$m.Dispose();$m=[Drawing.Image]::FromFile("$PSScriptRoot\rc-28w.png");"tekstura $($m.Width)x$($m.Height)"
