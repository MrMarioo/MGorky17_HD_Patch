#!/bin/bash
# bash pictures.sh SCRATCH : BEFORE/AFTER pictures, close-ups and the comparison of both textures; BEFORE = model packed for the game at the moment of the conversion (raw_all, or BEFORE=file.msh)
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "${1:?SCRATCH}")
export MODEL=nato
OUT=$(cygpath -m "$PWD")
OLD="${BEFORE:-../raw_all/gfx_3d/nato.msh} ../../textures/out_all/nato.png"
A="$OUT/_z_cap.msh $OUT/nato_tex.png"
B="$OUT/_z_cap.msh $OUT/nato_tex_B.png"
view() {
    (cd ../specnaz_meshy && bash ../../tools/n.sh ../models/specnaz_meshy/preview.js "$SP/$1.png" "${@:2}")
}
label() {
    powershell -NoProfile -ExecutionPolicy Bypass -File ../specnaz_meshy/labels.ps1 "$(cygpath -w "$SP/$1.png")" "$(cygpath -w "$OUT/$2.png")" "$3" "$4" "$5"
}
R="PRZED|PO"
F=1353@riffle,2036@riffle,1604@riffle,967@riffle,1026
C="postawa z karabinem|chód|strzał|kucnięcie|śmierć"
view p 0.35 0.1 $F 480 - $OLD $B
label p nato_przed_po 480 "$R" "$C"
view t 3.5 0.1 $F 480 - $OLD $B
label t nato_przed_po_tyl 480 "$R" "$C"

view z1 0.3 0.05 1353 600 15:0,16.35,-.7,2.9 $OLD $B
view z2 0.3 0.05 1235 600 15:0,16.35,-.7,2.9 $OLD $B
view z3 0.9 0.1 1353@riffle 600 25:-12.6,13.2,-1.2,3.4 $OLD $B
view z4 -0.5 0.1 1604@riffle 600 20:12.6,12.8,-1.2,3.4 $OLD $B
view z5 0.6 0.1 967@riffle 600 11:0,8.6,-1,4.6 $OLD $B
view z6 3.5 0.1 967@riffle 600 11:0,9.6,-1,5 $OLD $B
powershell -NoProfile -Command "Add-Type -A System.Drawing; \$o=New-Object Drawing.Bitmap 3600,1200; \$g=[Drawing.Graphics]::FromImage(\$o); 1..6|%{\$i=[Drawing.Image]::FromFile('$SP/z'+\$_+'.png'); \$g.DrawImage(\$i,(\$_-1)*600,0,600,1200); \$i.Dispose()}; \$o.Save('$SP/z.png')"
label z nato_zblizenia 600 "$R" "twarz z hełmem|obrót głowy|dłonie z karabinem, postawa|dłonie z karabinem, strzał|kamizelka, kucnięcie|plecy, kucnięcie"

view q1 -0.35 0.1 1353@riffle 1000 - $OLD $A $B
view q2 2.7 0.1 1353@riffle 1000 - $OLD $A $B
view q3 0.3 0.05 1353 700 15:0,16.35,-.7,2.8 $OLD $A $B
powershell -NoProfile -ExecutionPolicy Bypass -File ab.ps1 "$(cygpath -w "$SP")" "$(cygpath -w "$OUT/nato_A_i_B.png")"
