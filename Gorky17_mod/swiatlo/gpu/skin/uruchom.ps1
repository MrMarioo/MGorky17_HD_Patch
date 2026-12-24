# uruchom.ps1 [-Img file.bmp] [-N poses] [-Opt "-w 0.7"] model[=msh path] ... : runs test.exe on models from raw_all with animations from _test_anim
[CmdletBinding(PositionalBinding=$false)]
param([string]$Img='', [int]$N=60, [string]$W='', [Parameter(ValueFromRemainingArguments=$true)][string[]]$Modele)
$k = (Resolve-Path "$PSScriptRoot\..\..\..\..\models").Path -replace '\\','/'
$a = @('-n', "$N"); if ($Img) { $a += @('-img', $Img) }; if ($W) { $a += @('-w', $W) }
foreach ($m in $Modele) { $a += @("$k/raw_all/gfx_3d/$m.msh", "$k/_test_anim/pliki/$m.bfr") }
Push-Location $PSScriptRoot; & .\test.exe @a; $r = $LASTEXITCODE; Pop-Location; "kod $r"
