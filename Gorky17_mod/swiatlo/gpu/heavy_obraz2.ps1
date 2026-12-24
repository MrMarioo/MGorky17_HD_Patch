# cala plansza heavy przed (test_stary.exe) i po (test.exe), cienie postaci z klatki gry
Set-Location C:\Users\Mario\Documents\Gorky17_mod\swiatlo\gpu
Remove-Item mz_*.raw, mz_*.png -ErrorAction SilentlyContinue
Add-Type -A System.Drawing; $r=New-Object Drawing.Bitmap 960,1500; $g=[Drawing.Graphics]::FromImage($r); $g.Clear([Drawing.Color]::FromArgb(30,30,30)); $f=New-Object Drawing.Font 'Arial',18,([Drawing.FontStyle]::Bold); $y=30
foreach($w in @(@('.\test.exe','hv_gora.g17l','s'),@('.\test.exe','01__port_heavy.g17l','n'))){ foreach($t in @(@(0,0),@(320,0),@(0,240),@(320,240))){ $n="mz_$($w[2])_$($t[0])_$($t[1])"; (& $w[0] $w[1] "hv_$($t[0])_$($t[1]).raw" $t[0] $t[1] "$n.raw" klatka_hv3.bin | Select-String "klatka:|zly|WYL") -join ' '; if(!(Test-Path "$n.raw")){"BRAK $n"; exit 1}; node okno.js --png "$n.raw" "$n.png"; $m=[Drawing.Image]::FromFile("$pwd\$n.png"); $g.DrawImage($m,$t[0],($y+$t[1]),640,480); $m.Dispose() }; $y+=750 }
$g.DrawString('PRZED: jak teraz w grze (cienie postaci z klatki, bez postaci)',$f,[Drawing.Brushes]::White,6,2); $g.DrawString('PO: bez swiatla z gory',$f,[Drawing.Brushes]::White,6,752); $g.Dispose(); $r.Save("$pwd\$($args[0])")
