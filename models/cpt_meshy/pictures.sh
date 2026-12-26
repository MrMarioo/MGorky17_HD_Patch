#!/bin/bash
# bash pictures.sh SCRATCH : BEFORE/AFTER pictures of the captain; BEFORE = model packed for the game at the moment of the conversion (raw_all, or BEFORE=file.msh)
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "${1:?SCRATCH}")
export MODEL=cpt
OLD="${BEFORE:-../raw_all/gfx_3d/cpt.msh} ../../textures/out_all/cpt.png"
A="_z_cap.msh cpt_tex.png"
B="_z_cap.msh cpt_tex_B.png"
view() {
    bash ../../tools/n.sh ../models/specnaz_meshy/preview.js "$SP/$1.png" "${@:2}"
}
label() {
    powershell -NoProfile -ExecutionPolicy Bypass -File ../specnaz_meshy/labels.ps1 "$(cygpath -w "$SP/$1.png")" "$(cygpath -w "$PWD/$2.png")" "$3" "$4" "$5"
}
R="PRZED|PO"
W=alienblaster
F=1353@$W,2036@$W,1604@$W,967@$W,1026
C="postawa z bronią|chód|strzał|kucnięcie|śmierć"
view p 0.35 0.1 $F 480 - $OLD $B &
view t 3.5 0.1 $F 480 - $OLD $B &
wait
label p cpt_przed_po 480 "$R" "$C"
label t cpt_przed_po_tyl 480 "$R" "$C"

# face, hands, lower edge of the jacket when walking and crouching, braces on the back
view z1 0.2 0.05 1353 600 15:0,16.4,-1,2.4 $OLD $B &
view z2 0.9 0.1 1353@$W 600 25:-12.6,13.2,-1.2,3.4 $OLD $B &
view z3 0.5 0.05 3507 600 11:0,4.5,-1,4.6 $OLD $B &
wait
view z4 0.9 0.05 310 600 11:0,4.5,-1,4.6 $OLD $B &
view z5 3.4 0.1 2394 600 12:0,11.5,-1,5 $OLD $B &
wait
powershell -NoProfile -Command "Add-Type -A System.Drawing; \$o=New-Object Drawing.Bitmap 3000,1200; \$g=[Drawing.Graphics]::FromImage(\$o); 1..5|%{\$i=[Drawing.Image]::FromFile('$SP/z'+\$_+'.png'); \$g.DrawImage(\$i,(\$_-1)*600,0,600,1200); \$i.Dispose()}; \$o.Save('$SP/z.png')"
label z cpt_zblizenia 600 "$R" "twarz|dłonie z bronią|brzeg bluzy, chód|brzeg bluzy, kucnięcie|plecy, uniesiona ręka"

view q1 0.6 0.1 1353 1000 - $OLD $A $B &
view q2 3.7 0.1 1353 1000 - $OLD $A $B &
view q3 0.3 0.05 1353 700 15:0,16.2,-1,2.6 $OLD $A $B &
wait
powershell -NoProfile -ExecutionPolicy Bypass -File variants.ps1 "$(cygpath -w "$SP")" "$(cygpath -w "$PWD/cpt_A_i_B.png")"
