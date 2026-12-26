#!/bin/bash
# bash pictures.sh SCRATCH : slavsky_przed_po.png, slavsky_przed_po_tyl.png and slavsky_zblizenia.png from _z_cap.msh and both textures
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
PS="powershell -NoProfile -ExecutionPolicy Bypass -File captions.ps1"
A="kolory z Meshy"
B="kolory jak w oryginale"
mkdir -p "$SP"
rows() { # name yaw pitch frames cell [box]
    ONLY=o node preview.js "$SP/$1_o.png" $2 $3 "$4" $5 $6
    ONLY=n NEWTEX=slavsky_tex.png node preview.js "$SP/$1_a.png" $2 $3 "$4" $5 $6
    ONLY=n NEWTEX=slavsky_tex_B.png node preview.js "$SP/$1_b.png" $2 $3 "$4" $5 $6
}
F="3360,1775,2750@riffle@two_hands,3800@pistolet@one_hand,2080@riffle@two_hands,520"
L="spoczynek,chód,strzał z karabinu,strzał z pistoletu,kucnięcie z karabinem,kucnięcie"
rows p 0.5 0.1 "$F" 520
rows t 3.6 0.1 "$F" 520
$PS "$SP/p_o.png|PRZED;$SP/p_a.png|PO A|$A;$SP/p_b.png|PO B|$B" "$L" 520 "$PWD/slavsky_przed_po.png"
$PS "$SP/t_o.png|PRZED;$SP/t_a.png|PO A|$A;$SP/t_b.png|PO B|$B" "$L" 520 "$PWD/slavsky_przed_po_tyl.png"
join() { # out files...
    powershell -NoProfile -Command "Add-Type -A System.Drawing; \$f='$2;$3;$4;$5'.Split(';'); \$b=New-Object Drawing.Bitmap 3000,600; \$g=[Drawing.Graphics]::FromImage(\$b); \$x=0; foreach(\$n in \$f){\$m=[Drawing.Image]::FromFile(\$n); \$g.DrawImage(\$m,\$x,0,\$m.Width,\$m.Height); \$x+=\$m.Width; \$m.Dispose()}; \$b.Save('$1')"
}
rows f 0.35 0.05 "3360" 600 "15:0,24.6,-1,2.6"
rows k 0.6 0.2 "2750@riffle@two_hands" 600 "21:12.9,21.3,-1.7,3.4"
rows g -0.6 0.15 "3800@pistolet@one_hand,4860@uzi@one_hand" 600 "26:-12.9,21.3,-1.7,2.8"
rows b 3.5 0.15 "3360" 600 "12:0,19.5,-1,5.2"
for r in o a b; do join "$SP/z_$r.png" "$SP/f_$r.png" "$SP/k_$r.png" "$SP/g_$r.png" "$SP/b_$r.png"; done
$PS "$SP/z_o.png|PRZED;$SP/z_a.png|PO A|$A;$SP/z_b.png|PO B|$B" "twarz,karabin,pistolet,uzi,plecy" 600 "$PWD/slavsky_zblizenia.png"
