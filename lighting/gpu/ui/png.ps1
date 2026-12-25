# powershell -File png.ps1 out.png a.raw b.raw - two frame dumps side by side
param($o,$a,$b) Add-Type -AssemblyName System.Drawing
$k=New-Object Drawing.Bitmap 1920,720; $g=[Drawing.Graphics]::FromImage($k); $i=0
foreach($f in $a,$b){ $d=[IO.File]::ReadAllBytes((Resolve-Path $f)); $w=[BitConverter]::ToInt32($d,0); $h=[BitConverter]::ToInt32($d,4)
 $m=New-Object Drawing.Bitmap $w,$h,([Drawing.Imaging.PixelFormat]::Format32bppRgb); $r=New-Object Drawing.Rectangle 0,0,$w,$h; $l=$m.LockBits($r,'WriteOnly',$m.PixelFormat); [Runtime.InteropServices.Marshal]::Copy($d,16,$l.Scan0,$w*$h*4); $m.UnlockBits($l)
 $g.DrawImage($m,$i*960,0,960,720); $i++ }
$k.Save((Join-Path $PSScriptRoot $o))
