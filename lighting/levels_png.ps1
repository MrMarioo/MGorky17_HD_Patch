# Converts the background of every unpacked battle in levels\ to o.png
Add-Type -AssemblyName System.Drawing
Get-ChildItem "$PSScriptRoot\levels" -Directory | ForEach-Object {
    $out = "$($_.FullName)\o.png"
    if (-not (Test-Path -LiteralPath $out)) {
        $m = [Drawing.Image]::FromFile("$($_.FullName)\$($_.Name).jpg")
        $b = New-Object Drawing.Bitmap $m.Width, $m.Height, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
        $g = [Drawing.Graphics]::FromImage($b); $g.DrawImage($m, 0, 0, $m.Width, $m.Height); $g.Dispose(); $m.Dispose()
        $b.Save($out); "$($_.Name) $($b.Width)x$($b.Height)"; $b.Dispose()
    }
}
