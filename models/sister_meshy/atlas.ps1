param($dir,$out)
# cells must match CELL in assemble.js; $dir\t_<part>.png are the square source textures
Add-Type -AssemblyName System.Drawing
$b = New-Object Drawing.Bitmap 2048, 2048, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g = [Drawing.Graphics]::FromImage($b)
$g.InterpolationMode = 'HighQualityBicubic'
$g.PixelOffsetMode = 'HighQuality'
$cells = @(
    @('body', 0, 0, 1280, 1280),
    @('tanks', 1280, 0, 768, 1024),
    @('weapon', 0, 1280, 960, 768),
    @('leg', 960, 1280, 512, 768)
)
foreach ($q in $cells) {
    $w = New-Object Drawing.Imaging.ImageAttributes
    $w.SetWrapMode('TileFlipXY')
    $i = [Drawing.Image]::FromFile("$dir\t_" + $q[0] + '.png')
    $g.DrawImage($i, (New-Object Drawing.Rectangle $q[1], $q[2], $q[3], $q[4]), 0, 0, $i.Width, $i.Height, 'Pixel', $w)
    $i.Dispose()
}
$b.Save($out)
