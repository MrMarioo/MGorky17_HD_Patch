# Usuwa mod: gra wraca do stanu oryginalnego.
param([string]$Game = "D:\Steam\steamapps\common\Gorky 17")
foreach ($f in 'winmm.dll','DDraw.dll','D3DImm.dll','dgVoodoo.conf','g17mod.log') { Remove-Item (Join-Path $Game $f) -ErrorAction SilentlyContinue }
Remove-Item (Join-Path $Game 'mod') -Recurse -ErrorAction SilentlyContinue
"Mod usuniety z $Game"
