# Usage: labels.ps1 IN.png OUT.png : adds a caption above each of the three rows made by before_after.js
param([string]$In, [string]$Out)
Add-Type -AssemblyName System.Drawing
$src = [Drawing.Bitmap]::FromFile($In)
$row = $src.Height / 3
$bar = 46
$pic = New-Object Drawing.Bitmap $src.Width, ($src.Height + 3 * $bar)
$g = [Drawing.Graphics]::FromImage($pic)
$g.Clear([Drawing.Color]::FromArgb(18, 18, 18))
$g.TextRenderingHint = 'AntiAliasGridFit'
$font = New-Object Drawing.Font 'Segoe UI', 24, ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
$text = @(
    "PRZED: oryginalny kursor gry",
    "TERAZ W GRZE: wersja 3x powi$([char]0x119)kszona przez AI",
    "PO: nowa wersja 4x (jeszcze niewgrana)"
)
for ($i = 0; $i -lt 3; $i++) {
    $y = $i * ($row + $bar)
    $g.DrawString($text[$i], $font, [Drawing.Brushes]::White, 12, $y + 7)
    $to = New-Object Drawing.Rectangle 0, ($y + $bar), $src.Width, $row
    $from = New-Object Drawing.Rectangle 0, ($i * $row), $src.Width, $row
    $g.DrawImage($src, $to, $from, 'Pixel')
}
$pic.Save($Out)
$g.Dispose()
$pic.Dispose()
$src.Dispose()
