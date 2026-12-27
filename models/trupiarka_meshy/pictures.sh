#!/bin/bash
# bash pictures.sh SCRATCH ab|near : trupiarka_przed_po_AB.png or trupiarka_zblizenia.png
set -e -o pipefail
cd "$(dirname "$0")"
export MSYS2_ARG_CONV_EXCL='*'
# logical processors 6 and 7 of this computer calculate wrongly, 4294967103 = FFFFFF3F
powershell -NoProfile -Command "(Get-Process -Id $(cat /proc/$$/winpid)).ProcessorAffinity = [IntPtr]4294967103"
SP=$(cygpath -m "$1")
V="bash ../../tools/n.sh ../models/trupiarka_meshy/view.js"
O="../orig_all/trupiarka.msh,../../textures/out_all/trupiarka.png"
A="_z_cap.msh,trupiarka_tex.png"
B="_z_cap.msh,trupiarka_tex_B.png"
captions() {
    powershell -NoProfile -Command "\$l = [char]0x142; \$o = [char]0xF3; & '$(cygpath -w "$PWD/captions.ps1")' '$(cygpath -w "$SP/$1")' '$(cygpath -w "$PWD/$2")' $3 $4"
}
if [ "$2" = ab ]; then
    one=.5,.72,15.5,.7,5.4,0
    two=3.7,.72,15.5,.7,5.4,0
    $V "$SP/ab.png" 860 600 "$O,$one|$O,$two|$A,$one|$A,$two|$B,$one|$B,$two" 2
    captions ab.png trupiarka_przed_po_AB.png "@('PRZED|w grze teraz', 'PO, wersja A|kolory z Meshy', 'PO, wersja B|barwa jak w grze')" "@(\"prz\${o}d\", \"ty\${l}\")"
    exit
fi
near() {
    echo "$1,0,.15,18,.7,7.3,0|$1,1.5708,.15,26,.7,7.3,0|$1,.75,.4,42,14.5,10.5,7|$1,0,1.45,18,.7,16,0"
}
$V "$SP/near.png" 720 560 "$(near "$O")|$(near "$A")|$(near "$B")" 4
captions near.png trupiarka_zblizenia.png "@('PRZED|w grze teraz', 'PO, wersja A|kolory z Meshy', 'PO, wersja B|barwa jak w grze')" "@(\"prz\${o}d\", \"kr\${o}tki bok\", \"naro\$([char]0x17C)nik z nog\$([char]0x105)\", 'wierzch')"
