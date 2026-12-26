#!/bin/bash
# bash pictures.sh SCRATCH : before/after pictures with captions (top: the game now, then textures A and B)
set -e -o pipefail
cd "$(dirname "$0")"
S=$1
R="PRZED (w grze teraz);PO, wersja A (kolory z Meshy);PO, wersja B (nogi, dłonie i buty ciemniejsze)"
shot() { # name yaw pitch frames cell captions [box]
    ALTTEX=hutchens_tex_match.png bash ../../tools/n.sh ../models/hutchens_meshy/preview.js "$S/$1.png" "$2" "$3" "$4" "$5" $7
    powershell -NoProfile -ExecutionPolicy Bypass -File captions.ps1 "$S/$1.png" "$S/$1_c.png" "$5" "$R" "$6"
}
P="0,2770,1895@pistolet@one_hand,400"
C="spoczynek;chód;strzał z pistoletu;kucnięcie"
shot front 0.45 0.12 "$P" 640 "$C"
shot back 3.6 0.12 "$P" 640 "$C"
cp "$S/front_c.png" hutchens_przed_po.png
cp "$S/back_c.png" hutchens_przed_po_tyl.png
shot z1 0.35 0.05 "0" 640 "twarz i włosy" 24:-0.1,23.4,-0.6,3.2
shot z2 3.3 0.15 "0" 640 "plecy" 7:0,20,-0.6,4.6
shot z3 -1.6 0.15 "1895@pistolet@one_hand" 640 "dłoń z pistoletem" 20:-3.5,12.3,-0.9,2.2
shot z4 0.6 0.15 "2740@axe@default" 640 "dłoń z siekierą" 20:-3.5,12.3,-0.9,2.6
powershell -NoProfile -Command "Add-Type -AssemblyName System.Drawing; \$n='z1','z2','z3','z4'; \$l=\$n | %{[Drawing.Image]::FromFile('$S/'+\$_+'_c.png')}; \$b=New-Object Drawing.Bitmap (640*4),\$l[0].Height; \$g=[Drawing.Graphics]::FromImage(\$b); 0..3 | %{\$g.DrawImage(\$l[\$_],(New-Object Drawing.Rectangle (\$_*640),0,640,\$l[0].Height))}; \$b.Save('$S/zoom.png')"
cp "$S/zoom.png" hutchens_zblizenia.png
