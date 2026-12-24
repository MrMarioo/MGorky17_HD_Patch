param([string]$Dir, [string]$Names, [string]$Out)
# puts several six-view sheets (name_oryginal6.png) on one labelled page, two per row
Add-Type -AssemblyName System.Drawing
$n = $Names.Split(','); $f = New-Object Drawing.Font 'Arial', 20, ([Drawing.FontStyle]::Bold); $rows = [math]::Ceiling($n.Count / 2)
$b = New-Object Drawing.Bitmap 1800, (600 * $rows); $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(24, 24, 24)); $g.InterpolationMode = 'HighQualityBicubic'
for ($i = 0; $i -lt $n.Count; $i++) { $im = [Drawing.Image]::FromFile("$Dir/$($n[$i])_oryginal6.png"); $px = 900 * ($i % 2); $py = 600 * [math]::Floor($i / 2); $g.DrawImage($im, $px, $py, 900, 600); $g.DrawString("$($i+1). $($n[$i])", $f, [Drawing.Brushes]::Yellow, $px + 10, $py + 8); $im.Dispose() }
$b.Save($Out)
