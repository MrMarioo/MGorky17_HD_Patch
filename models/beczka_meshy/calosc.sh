#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh, beczka_tex.png and beczka_tex_ciemna.png from the GLB
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
G=../../assets/3_obiekty/34_beczka.glb
N="bash ../../tools/n.sh"
D=../models/beczka_meshy
mkdir -p "$SP"
rm -f _z_cap.msh beczka_tex.png beczka_tex_ciemna.png "$SP"/{m.obj,m.jpg,m4.png,b0.png,b1.png,shape.json}
$N glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m4.png")" 4096
$N $D/wypal.js $G "$SP/m4.png" "$SP/b0.png" "$SP/shape.json"
$N $D/latki.js "$SP/b0.png" "$SP/b1.png"
$N ../models/jet_elmer_meshy/ziarno.js "$SP/b1.png" beczka_tex.png
$N $D/zloz.js "$SP/shape.json" _z_cap.msh
powershell -NoProfile -ExecutionPolicy Bypass -File ciemniej.ps1 "$(cygpath -w "$PWD/beczka_tex.png")" "$(cygpath -w "$PWD/beczka_tex_ciemna.png")" 0.6
md5sum _z_cap.msh beczka_tex.png beczka_tex_ciemna.png
