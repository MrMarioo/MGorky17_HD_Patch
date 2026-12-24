# Pakuje wyniki batcha do archiwum gry.
# -Set SD_2K|US_2K : zrodlo tekstur; postacie/potwory 2048, reszta (bron, przedmioty, menu) tez 2048
# -Meshes          : dolacz wygladzone modele z Gorky17_mod\modele\raw_all
# -Install         : skopiuj do gry (tylko gdy gra nie dziala)
param([string]$Set = 'SD_2K', [switch]$Meshes, [switch]$Install, [int]$CharMax = 2048, [int]$OtherMax = 2048)
Add-Type -AssemblyName System.Drawing
$P = 'C:\Users\Mario\Documents\Gorky17_postacie'; $M = 'C:\Users\Mario\Documents\Gorky17_mod'
$src = "$P\postacie_hd\$Set"; $dst = "$P\postacie_hd\FINAL_$Set"; New-Item -ItemType Directory -Force $dst | Out-Null
$chars = 'cripple fang garcia grandma guard harvester headnail hornet hound incubus jet_elmer kozov lilith madsingingmutant medusa mess2 paingod puppet revered_insect shizofamily shoggoth sinner3 sister smokerider smokepilot smokestrzelec specnaz squeaker stinger thiefa thiefb wnuczek owicz sulivan trantin hutchens lamar lucy mac_fadden nato slavsky girl cpt @#judge2 @#judgebslave @#cutter_pill fatman sfinks'.Split(' ')
$charTex = @{}
foreach ($l in Get-Content "$P\modele_tekstury.txt") { if ($l -match '^([^:]+):\s*(.*)$' -and $chars -contains $Matches[1].Trim()) { foreach ($t in $Matches[2].Split(',')) { $x = $t.Trim() -replace '\.3df$', ''; if ($x) { $charTex[$x] = 1 } } } }
$n = 0
foreach ($f in Get-ChildItem $src -Filter *.png) {
  $o = "$dst\$($f.Name)"; if ((Test-Path $o) -and (Get-Item $o).LastWriteTime -ge $f.LastWriteTime) { continue }
  $max = if ($charTex.ContainsKey($f.BaseName)) { $CharMax } else { $OtherMax }
  $im = [System.Drawing.Image]::FromFile($f.FullName); $s = [Math]::Min(1.0, $max / [Math]::Max($im.Width, $im.Height))
  if ($s -ge 1) { $im.Dispose(); Copy-Item $f.FullName $o -Force }
  else { $w = [int]($im.Width * $s); $h = [int]($im.Height * $s); $b = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb); $g = [System.Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.DrawImage($im, 0, 0, $w, $h); $g.Dispose(); $im.Dispose(); $b.Save($o, [System.Drawing.Imaging.ImageFormat]::Png); $b.Dispose() }
  $n++
}
Copy-Item "$M\wzor\sfinks_2k.png" "$dst\sfinks.png" -Force
Get-ChildItem "$M\tekstury_nowe" -Filter *.png | ForEach-Object { Copy-Item $_.FullName "$dst\$($_.Name)" -Force; "nowa tekstura: $($_.Name)" }
"przygotowano $n tekstur w $dst (postacie: $($charTex.Count) tekstur po $CharMax)"
$out = "$M\warianty\other_$Set$(if ($Meshes) { '_modele' }).dat"
$args2 = @("$M\tools\g17tex.js", 'build', 'D:\Steam\steamapps\common\Gorky 17\dat\common\other.dat', $dst, $out, '--max', '2048')
if ($Meshes) { $args2 += @('--raw', "$M\modele\raw_all") } else { $args2 += @('--raw', "$M\modele\raw") }
$t = Get-Date; & node @args2 | Select-String 'SKIP|zapisano'; "pakowanie: {0:n0} s" -f ((Get-Date) - $t).TotalSeconds
if ($Install) {
  if (Get-Process gorky17 -ErrorAction SilentlyContinue) { 'GRA DZIALA - nie instaluje' }
  else { Copy-Item $out 'D:\Steam\steamapps\common\Gorky 17\mod\dat\common\other.dat' -Force; "zainstalowano $out" }
}
