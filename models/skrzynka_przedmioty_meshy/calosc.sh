#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh, skrzynka_tex.png and skrzynka_tex_ciemna.png from the GLB
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
G=../../assets/3_obiekty/37_skrzynka_przedmioty.glb
N="bash ../../tools/n.sh"
D=../models/skrzynka_przedmioty_meshy
mkdir -p "$SP"
rm -f _z_cap.msh skrzynka_tex.png skrzynka_tex_ciemna.png "$SP"/{m.obj,m.jpg,m4.png,b0.png,b1.png,deski.json} "$SP"/w_*
$N glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m4.png")" 4096
$N $D/wypal.js $G "$SP/m4.png" "$SP"
$N $D/atlas.js "$SP" "$SP/b0.png"
$N ../models/jet_elmer_meshy/ziarno.js "$SP/b0.png" "$SP/b1.png"
$N $D/detale.js "$SP/b1.png" "$SP/w_front.png" skrzynka_tex.png
$N $D/zloz.js _z_cap.msh "$SP/deski.json"
powershell -NoProfile -ExecutionPolicy Bypass -File ciemniej.ps1 "$(cygpath -w "$PWD/skrzynka_tex.png")" "$(cygpath -w "$PWD/skrzynka_tex_ciemna.png")" "0.89 0.93 0.97"
md5sum _z_cap.msh skrzynka_tex.png skrzynka_tex_ciemna.png
