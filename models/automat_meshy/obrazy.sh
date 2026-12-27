#!/bin/bash
# bash obrazy.sh SCRATCH : draws automat_przed_po_AB.png and automat_zblizenia.png from the finished model
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
N="bash ../../tools/n.sh ../models/automat_meshy/widok.js"
M=_z_cap.msh
caption() {
    powershell -NoProfile -ExecutionPolicy Bypass -File podpisy.ps1 "$(cygpath -w "$1")" "$(cygpath -w "$PWD/$2")" "$(cygpath -w "$PWD/$3")"
}
$N "$SP/p1.png" 500 620 "-1.05,.6;-1.5708,.6;-2.1,.6;1.05,.6" ../orig_all/automat.msh ../../textures/out_all/automat.png $M automat_tex.png $M automat_tex_B.png
caption "$SP/p1.png" automat_przed_po_AB.png podpisy_przed_po.json
$N "$SP/p2.png" 480 760 "-1.5708,.12,1.11;0,.02,1.11;3.1416,.02,1.11;1.5708,.02,1.11;-1.25,.35,4.2,-9,7.6,-5;-1.85,.35,3,-9,7.6,3.6" $M automat_tex.png $M automat_tex_B.png
caption "$SP/p2.png" automat_zblizenia.png podpisy_zblizenia.json
