# Batch: wszystkie tekstury postaci/potworow -> 2048.
# Etap 1: UltraSharp x4 (z gotowych 1024 w postacie_x4_us) -> 4096 -> 2048  => postacie_hd\US_2K
# Etap 2: Stable Diffusion + ControlNet Tile na 1024 -> przywrocenie pustych pol atlasu -> UltraSharp x4 -> 2048 => postacie_hd\SD_2K
# Wznawialny: pomija pliki, ktore juz istnieja. Log: batch_all.log
param([switch]$SkipStage1, [switch]$SkipStage2, [double]$Strength = 0.4, [string[]]$Only)
$ErrorActionPreference = 'Continue'
Add-Type -AssemblyName System.Drawing
$AI = $PSScriptRoot; $P = 'C:\Users\Mario\Documents\Gorky17_postacie'
$RE = "$AI\upscale\bin\realesrgan-ncnn-vulkan.exe"; $REM = "$AI\upscale\models"; $SD = "$AI\sd\sd-cli.exe"; $MD = "$AI\models"
$X4 = "$P\postacie_x4_us"; $ORG = "$P\postacie"; $US2 = "$P\postacie_hd\US_2K"; $SD2 = "$P\postacie_hd\SD_2K"; $SDO = "$AI\out_all"; $TMP = "$AI\tmp"
New-Item -ItemType Directory -Force $US2, $SD2, $SDO, $TMP | Out-Null
$LOG = "$AI\batch_all.log"
function Write-Log($s) { $l = "{0:HH:mm:ss} {1}" -f (Get-Date), $s; Add-Content -Path $LOG -Value $l -Encoding utf8; $l }

function Get-Resized($img, $w, $h, $mode) {
  $b = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($b); $g.InterpolationMode = $mode; $g.PixelOffsetMode = 'HighQuality'
  $wa = New-Object System.Drawing.Imaging.ImageAttributes; $wa.SetWrapMode('TileFlipXY')
  $g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, $w, $h), 0, 0, $img.Width, $img.Height, 'Pixel', $wa); $g.Dispose(); $b
}
# target size: x8 of the original, max side 2048
function Get-Target($name) {
  $o = [System.Drawing.Image]::FromFile("$ORG\$name.png"); $ow = $o.Width; $oh = $o.Height; $o.Dispose()
  $s = [Math]::Min(8, 2048 / [Math]::Max($ow, $oh)); @([int]($ow * $s), [int]($oh * $s))
}
# realesrgan x4 of $src, then downscale to target, save $dst
function Invoke-Upscale2K($src, $dst, $name) {
  $tmpf = "$TMP\$name.x4.png"
  & $RE -i $src -o $tmpf -m $REM -n ultrasharp-4x -s 4 2>&1 | Out-Null
  if (-not (Test-Path $tmpf)) { return $false }
  $t = Get-Target $name; $im = [System.Drawing.Image]::FromFile($tmpf)
  $r = Get-Resized $im $t[0] $t[1] 'HighQualityBicubic'; $im.Dispose(); $r.Save($dst, [System.Drawing.Imaging.ImageFormat]::Png); $r.Dispose()
  Remove-Item $tmpf -Force; return $true
}
# restore empty (near-black in original) atlas texels from the UltraSharp version (SD tends to paint into them)
function Repair-Empty($sdFile, $outFile, $name) {
  $sdI = [System.Drawing.Image]::FromFile($sdFile); $usI = [System.Drawing.Image]::FromFile("$X4\$name.png"); $orI = [System.Drawing.Image]::FromFile("$ORG\$name.png")
  $w = $usI.Width; $h = $usI.Height
  $ra = Get-Resized $sdI $w $h 'HighQualityBicubic'; $rm = Get-Resized $orI $w $h 'NearestNeighbor'; $ru = Get-Resized $usI $w $h 'HighQualityBicubic'
  $rect = New-Object System.Drawing.Rectangle 0, 0, $w, $h; $pf = [System.Drawing.Imaging.PixelFormat]::Format24bppRgb
  $da = $ra.LockBits($rect, 'ReadWrite', $pf); $dm = $rm.LockBits($rect, 'ReadOnly', $pf); $du = $ru.LockBits($rect, 'ReadOnly', $pf)
  $len = $da.Stride * $h; $ba = New-Object byte[] $len; $bm = New-Object byte[] $len; $bu = New-Object byte[] $len
  [Runtime.InteropServices.Marshal]::Copy($da.Scan0, $ba, 0, $len); [Runtime.InteropServices.Marshal]::Copy($dm.Scan0, $bm, 0, $len); [Runtime.InteropServices.Marshal]::Copy($du.Scan0, $bu, 0, $len)
  for ($i = 0; $i -lt $len; $i += 3) { if (($bm[$i] + $bm[$i+1] + $bm[$i+2]) -lt 24) { $ba[$i] = $bu[$i]; $ba[$i+1] = $bu[$i+1]; $ba[$i+2] = $bu[$i+2] } }
  [Runtime.InteropServices.Marshal]::Copy($ba, 0, $da.Scan0, $len); $ra.UnlockBits($da); $rm.UnlockBits($dm); $ru.UnlockBits($du)
  $ra.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)
  foreach ($x in $sdI, $usI, $orI, $ra, $rm, $ru) { $x.Dispose() }
}

$names = Get-ChildItem $X4 -Filter *.png | ForEach-Object { $_.BaseName } | Where-Object { $_ -ne 'sfinks' } | Sort-Object
if ($Only) { $names = $names | Where-Object { $Only -contains $_ } }
Write-Log "start: $($names.Count) tekstur"

if (-not $SkipStage1) {
  $k = 0
  foreach ($n in $names) {
    $k++; $dst = "$US2\$n.png"; if (Test-Path $dst) { continue }
    $t = Get-Date; $ok = Invoke-Upscale2K "$X4\$n.png" $dst $n
    Write-Log ("etap1 [{0}/{1}] {2}: {3} ({4:n0} s)" -f $k, $names.Count, $n, $(if ($ok) { 'OK' } else { 'BLAD' }), ((Get-Date) - $t).TotalSeconds)
  }
  Write-Log "etap1 koniec"
}

if (-not $SkipStage2) {
  $prompt = 'highly detailed game texture, realistic materials, sharp fine surface detail, biomechanical, worn and dirty, gritty post-apocalyptic, crisp, high quality'
  $neg = 'blurry, smooth, plastic, text, watermark, logo, letters, frame, border, cartoon, painting, lowres, jpeg artifacts'
  $k = 0
  foreach ($n in $names) {
    $k++; $dst = "$SD2\$n.png"; if (Test-Path $dst) { continue }
    $t = Get-Date; $src = "$X4\$n.png"; $sdOut = "$SDO\$n.png"
    if (-not (Test-Path $sdOut)) {
      $im = [System.Drawing.Image]::FromFile($src); $w = $im.Width; $h = $im.Height; $im.Dispose()
      & $SD -m "$MD\rv6.safetensors" --vae "$MD\vae.safetensors" --control-net "$MD\tile.safetensors" `
        --control-image $src --control-strength 0.9 -i $src --strength $Strength `
        -p $prompt -n $neg --cfg-scale 6 --steps 25 --sampling-method dpm++2m --scheduler karras -s 17 `
        -W $w -H $h --vae-tiling --backend vulkan0 -o $sdOut 2>&1 | Out-Null
    }
    if (-not (Test-Path $sdOut)) { Write-Log "etap2 [$k/$($names.Count)] ${n}: BLAD SD"; continue }
    $fixed = "$TMP\$n.sdfix.png"; Repair-Empty $sdOut $fixed $n
    $ok = Invoke-Upscale2K $fixed $dst $n; Remove-Item $fixed -Force -ErrorAction SilentlyContinue
    Write-Log ("etap2 [{0}/{1}] {2}: {3} ({4:n0} s)" -f $k, $names.Count, $n, $(if ($ok) { 'OK' } else { 'BLAD' }), ((Get-Date) - $t).TotalSeconds)
  }
  Write-Log "etap2 koniec"
}
Write-Log "gotowe"
