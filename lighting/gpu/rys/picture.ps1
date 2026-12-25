# picture.ps1 out.png wersje(1,3) "scene;title;x,y,w,h;Ax,Ay;Bx,By;zx,zy,zw,zh" ... : one column per scene, one row per version, A enlarged on the right of each cell
param([string]$O,[string]$Wer,[string[]]$Sc)
Add-Type -AssemblyName System.Drawing
$nap = @{ '1' = [string]::Concat('TERAZ (pr', [char]0xF3, 'ba poza gr', [char]0x105, ')'); '2' = [string]::Concat('ETAP B (tylko przednie tr', [char]0xF3, 'jk', [char]0x105, 'ty)'); '3' = [string]::Concat('NOWE, etap F (pr', [char]0xF3, 'ba poza gr', [char]0x105, ')') }; $kol = @{ '1' = '#ff9a86'; '2' = '#ffd77a'; '3' = '#8fe39b' }
$ver = $Wer.Split(','); $H = 560; $ZW = 360; $m = 14; $top = 46; $defs = foreach ($s in $Sc) { $p = $s.Split(';'); [pscustomobject]@{ n=$p[0]; t=$p[1]; r=[int[]]$p[2].Split(','); a=[int[]]$p[3].Split(','); b=[int[]]$p[4].Split(','); z=[int[]]$p[5].Split(',') } }
$defs = @($defs); $cw = foreach ($d in $defs) { [int]($d.r[2] * $H / $d.r[3]) + 4 + $ZW }; $cw = @($cw); $W = $m; foreach ($c in $cw) { $W += $c + $m }
$b = New-Object Drawing.Bitmap $W, ($top + $ver.Count * ($H + 40 + $m)); $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.ColorTranslator]::FromHtml('#141518')); $g.InterpolationMode = 'HighQualityBicubic'; $g.TextRenderingHint = 'AntiAlias'
$f1 = New-Object Drawing.Font 'Segoe UI', 19, 'Bold', 'Pixel'; $f2 = New-Object Drawing.Font 'Segoe UI', 24, 'Bold', 'Pixel'; $wh = [Drawing.Brushes]::White; $bl = [Drawing.Brushes]::Black; $x = $m
for ($c = 0; $c -lt $defs.Count; $c++) { $d = $defs[$c]; $k = $H / $d.r[3]; $g.DrawString($d.t, $f2, $wh, $x, 8)
  for ($v = 0; $v -lt $ver.Count; $v++) { $y = $top + $v * ($H + 40 + $m); $br = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml($kol[$ver[$v]])); $g.DrawString($nap[$ver[$v]], $f2, $br, $x, $y); $y += 36; $q = [Drawing.Image]::FromFile((Resolve-Path "wynik\$($d.n)_$($ver[$v]).png")); $sw = [int]($d.r[2] * $k)
    $g.DrawImage($q, (New-Object Drawing.Rectangle $x, $y, $sw, $H), (New-Object Drawing.Rectangle $d.r[0], $d.r[1], $d.r[2], $d.r[3]), 'Pixel'); $g.DrawImage($q, (New-Object Drawing.Rectangle ($x + $sw + 4), $y, $ZW, $H), (New-Object Drawing.Rectangle $d.z[0], $d.z[1], $d.z[2], $d.z[3]), 'Pixel'); $q.Dispose()
    foreach ($l in @(@('A', $d.a), @('B', $d.b))) { $px = $x + ($l[1][0] - $d.r[0]) * $k - 12; $py = $y + ($l[1][1] - $d.r[1]) * $k - 36; $g.DrawString($l[0], $f2, $bl, $px + 2, $py + 2); $g.DrawString($l[0], $f2, $wh, $px, $py) } ; $g.DrawString([string]::Concat('A powi', [char]0x119, 'kszony'), $f1, $bl, $x + $sw + 13, $y + 9); $g.DrawString([string]::Concat('A powi', [char]0x119, 'kszony'), $f1, $wh, $x + $sw + 12, $y + 8) }
  $x += $cw[$c] + $m }
$g.Dispose(); $b.Save($O); $b.Dispose()
