# Instaluje mod Gorky 17 (winmm.dll loader + dgVoodoo2 + folder mod\). Nie nadpisuje zadnych oryginalnych plikow gry.
#   -Tekstury test    : tylko Owicz z zamienionymi kolorami (test podmiany)
#   -Tekstury hd      : Real-ESRGAN, rozmiar oryginalny
#   -Tekstury us256   : UltraSharp, rozmiar oryginalny (bezpieczny)
#   -Tekstury us512   : UltraSharp, 512x512 (wymaga, zeby silnik przyjmowal 512)
#   -Tekstury test512 : Owicz (niebieski), Hound, Sfinks w 512
param([string]$Game = "D:\Steam\steamapps\common\Gorky 17",
      [ValidateSet('test','hd','us256','us512','test512')][string]$Tekstury = 'us256')
if (Get-Process gorky17 -ErrorAction SilentlyContinue) { throw "Najpierw zamknij gre." }
$src = Join-Path $PSScriptRoot 'game'; $w = Join-Path $PSScriptRoot 'warianty'
foreach ($f in 'winmm.dll','DDraw.dll','D3DImm.dll') { Copy-Item (Join-Path $src $f) $Game -Force }
# ustawienia grafiki (ustawienia.ps1) zostaja - kopiujemy domyslne tylko przy pierwszej instalacji
if (-not (Test-Path (Join-Path $Game 'dgVoodoo.conf'))) { Copy-Item (Join-Path $src 'dgVoodoo.conf') $Game }
$dst = Join-Path $Game 'mod\dat\common'; New-Item -ItemType Directory -Force $dst | Out-Null
$file = @{ test = Join-Path $src 'mod\dat\common\other.dat'; hd = Join-Path $w 'other_hd_A.dat'; us256 = Join-Path $w 'other_us_256.dat'; us512 = Join-Path $w 'other_us_512.dat'; test512 = Join-Path $w 'other_test512.dat' }[$Tekstury]
Copy-Item $file (Join-Path $dst 'other.dat') -Force
"Zainstalowano (tekstury: $Tekstury) w $Game"
