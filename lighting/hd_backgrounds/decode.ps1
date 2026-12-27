# decode.ps1 - src\*.jpg -> src_png\*.png, lossless
Add-Type -AssemblyName System.Drawing
Get-ChildItem "$PSScriptRoot\src\*.jpg" | ForEach-Object {
  $i = [Drawing.Image]::FromFile($_.FullName)
  $i.Save("$PSScriptRoot\src_png\" + $_.BaseName + '.png', [Drawing.Imaging.ImageFormat]::Png)
  $i.Dispose()
}
