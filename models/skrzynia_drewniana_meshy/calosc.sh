#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh, skrzynia_tex.png and skrzynia_tex_ciemna.png from the GLB
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
G=../../assets/3_obiekty/35_skrzynia_drewniana.glb
N="bash ../../tools/n.sh"
D=../models/skrzynia_drewniana_meshy
mkdir -p "$SP"
rm -f _z_cap.msh skrzynia_tex.png skrzynia_tex_ciemna.png "$SP"/{m.obj,m.jpg,m4.png,b0.png,b1.png} "$SP"/w_*.png
$N glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m4.png")" 4096
$N $D/wypal.js $G "$SP/m4.png" "$SP"
$N $D/atlas.js "$SP" "$SP/b0.png"
$N ../models/jet_elmer_meshy/ziarno.js "$SP/b0.png" "$SP/b1.png"
$N $D/detale.js "$SP/b1.png" "$SP/w_back.png" skrzynia_tex.png
$N $D/zloz.js _z_cap.msh
powershell -NoProfile -ExecutionPolicy Bypass -File ciemniej.ps1 "$(cygpath -w "$PWD/skrzynia_tex.png")" "$(cygpath -w "$PWD/skrzynia_tex_ciemna.png")" 0.7
md5sum _z_cap.msh skrzynia_tex.png skrzynia_tex_ciemna.png
