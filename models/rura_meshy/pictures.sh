#!/bin/bash
# bash pictures.sh SCRATCH : rura_przed_po_AB.png and rura_zblizenia.png from the finished model and textures
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
N="bash ../../tools/n.sh ../models/rura_meshy/widok.js"
PS="powershell -NoProfile -ExecutionPolicy Bypass -File podpisy.ps1"
OLD="../orig_all/rura.msh ../../textures/out_all/duza_rura.png"
$N "$SP/ab.png" 760 ".5,.7,1.14;3.7,.7,1.14;-1.2,.12,1.14" $OLD _z_cap.msh rura_tex.png _z_cap.msh rura_tex_B.png
$PS -in "$(cygpath -w "$SP/ab.png")" -out "$(cygpath -w "$PWD/rura_przed_po_AB.png")" -cols "z g~00F3ry, prz~00F3d;z g~00F3ry, ty~0142;z boku, strona z papierem" -rows "PRZED|w grze teraz;PO, wersja A|kolory z Meshy;PO, wersja B|jasno~015B~0107 i barwa|jak w grze"
$N "$SP/z1.png" 700 ".5,.55,3,2.2,2.2,8.5;2.05,.45,3,4,3.5,2.8;0,1.5707,1.25" _z_cap.msh rura_tex_B.png
$N "$SP/z2.png" 700 "-1.777,.75,2.4,-2.1,0,-5.1;-1.6,.12,3,-4.9,-1.6,5.1;-2.95,.12,3,-3,-1.5,-9.9" _z_cap.msh rura_tex_B.png
$N "$SP/z3.png" 700 "3.67,.45,3,-2.5,3.2,.9;1.365,.35,2.6,2.7,-1,-4.1" _z_cap.msh rura_tex_B.png
bash ../../tools/n.sh ../models/rura_meshy/join.js "$SP/z.png" "$SP/z1.png" "$SP/z2.png" "$SP/z3.png"
$PS -in "$(cygpath -w "$SP/z.png")" -out "$(cygpath -w "$PWD/rura_zblizenia.png")" -cells "wersja B: najg~0142~0119bsze wyszczerbienie;drugie wyszczerbienie wy~017Cszej rury;prosto z g~00F3ry: wida~0107 na wylot;wn~0119trze ni~017Cszej rury;papier na wy~017Cszej rurze;papier na ni~017Cszej rurze;szew wy~017Cszej rury (~015Brodek kadru);szew ni~017Cszej rury (~015Brodek kadru)" -wide 4
