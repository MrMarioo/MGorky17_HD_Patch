# lit.ps1 -Before a.raw -After b.raw -Out c.png [-Crop "x,y,w,h"] - BEFORE above AFTER from 1920x1440 BGRA dumps of test_g.exe (DUZY=1)
param([string]$Before, [string]$After, [string]$Out, [string]$Crop = "0,0,1920,1440", [int]$Zoom = 1)
Add-Type -AssemblyName System.Drawing
$labelWidth = 120
$c = $Crop.Split(',') | ForEach-Object { [int]$_ }
function Read-Dump([string]$path) {
    $bytes = [IO.File]::ReadAllBytes((Resolve-Path $path))
    $bmp = New-Object Drawing.Bitmap 1920, 1440, ([Drawing.Imaging.PixelFormat]::Format32bppRgb)
    $rect = New-Object Drawing.Rectangle 0, 0, 1920, 1440
    $data = $bmp.LockBits($rect, 'WriteOnly', $bmp.PixelFormat)
    [Runtime.InteropServices.Marshal]::Copy($bytes, 0, $data.Scan0, 1920 * 1440 * 4)
    $bmp.UnlockBits($data)
    return $bmp
}
$w = $c[2] * $Zoom
$h = $c[3] * $Zoom
$sheet = New-Object Drawing.Bitmap ($labelWidth + $w), ($h * 2 + 10)
$g = [Drawing.Graphics]::FromImage($sheet)
$g.Clear([Drawing.Color]::FromArgb(40, 40, 40))
$g.InterpolationMode = 'NearestNeighbor'
$g.PixelOffsetMode = 'Half'
$font = New-Object Drawing.Font 'Segoe UI', 22, ([Drawing.FontStyle]::Bold)
$y = 0
foreach ($row in @(@('PRZED', $Before), @('PO', $After))) {
    $bmp = Read-Dump $row[1]
    $target = New-Object Drawing.Rectangle $labelWidth, $y, $w, $h
    $source = New-Object Drawing.Rectangle $c[0], $c[1], $c[2], $c[3]
    $g.DrawImage($bmp, $target, $source, [Drawing.GraphicsUnit]::Pixel)
    $g.DrawString($row[0], $font, [Drawing.Brushes]::White, 4, ($y + 10))
    $bmp.Dispose()
    $y += $h + 10
}
$sheet.Save($Out, [Drawing.Imaging.ImageFormat]::Png)
