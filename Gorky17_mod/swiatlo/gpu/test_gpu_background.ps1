# Usage: test_gpu_background.ps1 in.jpg out.raw   (whole level background -> RGB565)
param($src, $out)
Add-Type -AssemblyName System.Drawing
$b = [Drawing.Bitmap]::FromFile($src); $d = $b.LockBits((New-Object Drawing.Rectangle 0, 0, $b.Width, $b.Height), 'ReadOnly', 'Format16bppRgb565'); $o = New-Object byte[] ($b.Width * $b.Height * 2)
for ($y = 0; $y -lt $b.Height; $y++) { [Runtime.InteropServices.Marshal]::Copy([IntPtr]($d.Scan0.ToInt64() + $y * $d.Stride), $o, $y * $b.Width * 2, $b.Width * 2) }
[IO.File]::WriteAllBytes($out, $o); "$out $($b.Width)x$($b.Height)"
