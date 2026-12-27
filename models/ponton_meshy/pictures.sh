#!/bin/bash
# bash pictures.sh SCRATCH ab|near : ponton_przed_po_AB.png or ponton_zblizenia.png
set -e -o pipefail
cd "$(dirname "$0")"
export MSYS2_ARG_CONV_EXCL='*'
# logical processors 6 and 7 of this computer calculate wrongly, 4294967103 = FFFFFF3F
powershell -NoProfile -Command "(Get-Process -Id $(cat /proc/$$/winpid)).ProcessorAffinity = [IntPtr]4294967103"
SP=$(cygpath -m "$1")
N="bash ../../tools/n.sh"
D=../models/ponton_meshy
FILES=(../orig_all/ponton.msh _z_cap.msh _z_cap.msh)
TEXTURES=(../../textures/out_all/ponton.png ponton_tex.png ponton_tex_B.png)
ROWS="@('PRZED|w grze teraz', 'PO, wersja A|kolory z Meshy', 'PO, wersja B|barwa jak w grze')"
captions() {
    powershell -NoProfile -Command "\$l = [char]0x142; \$o = [char]0xF3; & '$(cygpath -w "$PWD/captions.ps1")' '$(cygpath -w "$SP/$1")' '$(cygpath -w "$PWD/$2")' $ROWS $3"
}
cells=
if [ "$2" = ab ]; then
    $N $D/crew.js _z_cap.msh "$SP"
    T=../../textures/new
    for i in 0 1 2; do
        crew="${FILES[$i]}+$SP/crew_owicz.json+$SP/crew_sulivan.json+$SP/crew_trantin.json,${TEXTURES[$i]}+$T/owicz.png+$T/sullivan.png+$T/trantin.png"
        one="${FILES[$i]},${TEXTURES[$i]}"
        cells+="|$one,.5,.72,12.5,0,-3.5,-4.8|$one,3.7,.72,12.5,0,-3.5,-4.8|$one,1.5708,.12,11,0,-3.5,-4.8|$crew,.5,.72,12.5,0,-1,-4.8"
    done
    $N $D/view.js "$SP/ab.png" 640 540 "${cells:1}" 4
    captions ab.png ponton_przed_po_AB.png "@('od rufy', 'od dziobu', 'z boku', 'z bohaterami (poza z gry)')"
    exit
fi
for i in 0 1 2; do
    one="${FILES[$i]},${TEXTURES[$i]}"
    cells+="|$one,.75,.4,46,0,-2.4,18.5|$one,.6,.85,30,1.5,-4,-1|$one,1.2,.45,38,11,-4,-5|$one,3.5,.5,30,0,-4,-26"
done
$N $D/view.js "$SP/near.png" 640 560 "${cells:1}" 4
captions near.png ponton_zblizenia.png "@('silnik', \"\${l}awki i pod\${l}oga\", 'burta z pasem', \"dzi\${o}b\")"
