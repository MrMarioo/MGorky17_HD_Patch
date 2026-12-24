param([string]$Dir, [string]$Names, [string]$Out)
Add-Type -AssemblyName System.Drawing
$n = $Names.Split(' '); $f = New-Object Drawing.Font 'Arial', 14; $b = New-Object Drawing.Bitmap 1500, (260 * [math]::Ceiling($n.Count / 3)); $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(60, 60, 60)); $k = 0
foreach ($m in $n) { $px = 500 * ($k % 3); $py = 260 * [math]::Floor($k / 3); $im = [Drawing.Image]::FromFile("$Dir/${m}_0.png"); $g.DrawImage($im, $px + 5, $py + 28, $im.Width, $im.Height); $g.DrawString($m, $f, [Drawing.Brushes]::Yellow, $px + 5, $py + 3); $im.Dispose(); $k++ }
$b.Save($Out)
