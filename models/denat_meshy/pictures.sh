#!/bin/bash
# bash pictures.sh SCRATCH ab|near : denat_przed_po_AB.png or denat_zblizenia.png
set -e -o pipefail
S=$(cygpath -m "${1:?podaj folder roboczy}")
cd "$(dirname "$0")"
export MSYS2_ARG_CONV_EXCL='*'
# cores 6 and 7 of this computer make mistakes
powershell -NoProfile -Command "(Get-Process -Id $(cat /proc/$$/winpid)).ProcessorAffinity = [IntPtr]4294967103"
view() { bash ../../tools/n.sh ../models/denat_meshy/view.js "$@"; }
O="../orig_all/denat.msh,../../textures/out_all/trup_wyzarty.png"
A="_z_cap.msh,denat_tex.png"
B="_z_cap.msh,denat_tex_B.png"
ROWS="@('PRZED|w grze teraz', 'PO, wersja A|kolory z Meshy', 'PO, wersja B|barwa jak w grze')"
captions() {
    powershell -NoProfile -Command "\$e = [char]0x119; \$o = [char]0xF3; \$l = [char]0x142; \$z = [char]0x17C; & '$(cygpath -w "$PWD/captions.ps1")' '$(cygpath -w "$S/$1")' '$(cygpath -w "$PWD/$2")' $ROWS $3"
}
row() {
    local m=$1 all=
    shift
    for v in "$@"; do all="$all|$m,$v"; done
    echo "${all:1}"
}
export FLOOR=1
if [ "$2" = ab ]; then
    set -- 0,.8,18.5,1,2.5,-1 0,1.53,16.5,1,2.5,-.3 -.95,.5,18.5,.5,2.5,0 2.5,.65,18.5,.5,2.5,0
    view "$S/ab.png" 700 720 "$(row "$O" "$@")|$(row "$A" "$@")|$(row "$B" "$@")" 4
    captions ab.png denat_przed_po_AB.png "@(\"z g\${o}ry, od strony but\${o}w (tak widzi gracz)\", \"z g\${o}ry\", 'z boku', \"od strony g\${l}owy\")"
else
    set -- -.35,1.25,72,-.2,3,-17 -.15,.9,48,-.2,5,-7 0,1.2,72,-14,1,-2.5 0,1.2,72,16,1,-7.6 -.35,.45,46,-1,2.5,16.5 -1.5708,.07,13.6,0,8,-.5
    view "$S/near.png" 560 560 "$(row "$O" "$@")|$(row "$A" "$@")|$(row "$B" "$@")" 6
    captions near.png denat_zblizenia.png "@('twarz', \"pier\$([char]0x15B)\", \"prawa d\${l}o\$([char]0x144)\", \"lewa d\${l}o\$([char]0x144)\", 'buty', 'bok przy ziemi')"
fi
