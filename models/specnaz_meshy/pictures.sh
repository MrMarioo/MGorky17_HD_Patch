#!/bin/bash
# bash pictures.sh SCRATCH [MODEL=specnaz] [OUT=../MODEL_meshy] [TEXTURE=MODEL] : BEFORE/AFTER pictures; BEFORE = model packed for the game at the moment of the conversion (raw_all, or BEFORE=file.msh)
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "${1:?SCRATCH}")
export MODEL=${2:-specnaz}
OUT=${3:-../${MODEL}_meshy}
X=${4:-$MODEL}
OLD="${BEFORE:-../raw_all/gfx_3d/$MODEL.msh} ../../textures/out_all/$X.png"
A="$OUT/_z_cap.msh $OUT/${X}_tex.png"
B="$OUT/_z_cap.msh $OUT/${X}_tex_B.png"
[ -f "$OUT/${X}_tex_B.png" ] || B=$A
view() {
    bash ../../tools/n.sh ../models/specnaz_meshy/preview.js "$SP/$1.png" "${@:2}"
}
label() {
    powershell -NoProfile -ExecutionPolicy Bypass -File labels.ps1 "$(cygpath -w "$SP/$1.png")" "$(cygpath -w "$(realpath "$OUT")/$2.png")" "$3" "$4" "$5"
}
R="PRZED|PO"
F=1353@riffle,2036@riffle,1604@riffle,967@riffle,1026
C="postawa z karabinem|chód|strzał|kucnięcie|śmierć"
view p 0.35 0.1 $F 480 - $OLD $B
label p ${MODEL}_przed_po 480 "$R" "$C"
view t 3.5 0.1 $F 480 - $OLD $B
label t ${MODEL}_przed_po_tyl 480 "$R" "$C"

# close-ups: head straight and turned, hands with the rifle, vest
view z1 0.2 0.05 1353 600 15:0,16.2,-1,2.6 $OLD $B
view z2 0.2 0.05 1235 600 15:0,16.2,-1,2.6 $OLD $B
view z3 0.9 0.1 1353@riffle 600 25:-12.6,13.2,-1.2,3.4 $OLD $B
view z4 -0.5 0.1 1604@riffle 600 20:12.6,12.8,-1.2,3.4 $OLD $B
view z5 0.2 0 2100 600 13:0,10,-1,4.6 $OLD $B
powershell -NoProfile -Command "Add-Type -A System.Drawing; \$o=New-Object Drawing.Bitmap 3000,1200; \$g=[Drawing.Graphics]::FromImage(\$o); 1..5|%{\$i=[Drawing.Image]::FromFile('$SP/z'+\$_+'.png'); \$g.DrawImage(\$i,(\$_-1)*600,0,600,1200); \$i.Dispose()}; \$o.Save('$SP/z.png')"
label z ${MODEL}_zblizenia 600 "$R" "kominiarka|obrót głowy|dłonie z karabinem, postawa|dłonie z karabinem, strzał|kamizelka"

if [ "$A" != "$B" ]; then
    view ab 0.35 0.1 1353@riffle,1604@riffle,2036@riffle 620 - $OLD $A $B
    label ab ${MODEL}_przed_po_AB 620 "PRZED|A: jak z Meshy|B: barwy z gry" "postawa z karabinem|strzał|chód"
fi
