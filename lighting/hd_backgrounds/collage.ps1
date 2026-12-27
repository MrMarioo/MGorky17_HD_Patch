# collage.ps1 -List list.txt -Out out.png [-Size 480]; list lines: before.raw|after.raw|x|y|label (screenshots 1920x1440 from test_g DUZY=1)
param([string]$List, [string]$Out, [int]$Size = 480)
Add-Type -AssemblyName System.Drawing
function Read-Shot($path) {
    $raw = [IO.File]::ReadAllBytes($path)
    $img = New-Object Drawing.Bitmap 1920, 1440, ([Drawing.Imaging.PixelFormat]::Format32bppRgb)
    $d = $img.LockBits((New-Object Drawing.Rectangle 0, 0, 1920, 1440), 'WriteOnly', $img.PixelFormat)
    [Runtime.InteropServices.Marshal]::Copy($raw, 0, $d.Scan0, 1920 * 1440 * 4)
    $img.UnlockBits($d)
    $img
}
$rows = @(Get-Content $List -Encoding UTF8 | Where-Object { $_ })
$left = 110; $top = 36; $gap = 8
$canvas = New-Object Drawing.Bitmap ($left + $rows.Count * ($Size + $gap)), ($top + 2 * ($Size + $gap))
$g = [Drawing.Graphics]::FromImage($canvas)
$g.Clear([Drawing.Color]::FromArgb(40, 40, 40))
$g.InterpolationMode = 'NearestNeighbor'
$g.TextRenderingHint = 'AntiAlias'
$bold = New-Object Drawing.Font 'Segoe UI', 18, ([Drawing.FontStyle]::Bold)
$font = New-Object Drawing.Font 'Segoe UI', 14
$g.DrawString('PRZED', $bold, [Drawing.Brushes]::White, 8, ($top + 10))
$g.DrawString('PO', $bold, [Drawing.Brushes]::LightGreen, 8, ($top + $Size + $gap + 10))
for ($k = 0; $k -lt $rows.Count; $k++) {
    $f = $rows[$k] -split '\|'
    $x = $left + $k * ($Size + $gap)
    $src = New-Object Drawing.Rectangle ([int]$f[2]), ([int]$f[3]), $Size, $Size
    $g.DrawString($f[4], $font, [Drawing.Brushes]::White, $x, 4)
    for ($r = 0; $r -lt 2; $r++) {
        $img = Read-Shot $f[$r]
        $dst = New-Object Drawing.Rectangle $x, ($top + $r * ($Size + $gap)), $Size, $Size
        $g.DrawImage($img, $dst, $src, 'Pixel')
        $img.Dispose()
    }
}
$canvas.Save($Out, [Drawing.Imaging.ImageFormat]::Png)
