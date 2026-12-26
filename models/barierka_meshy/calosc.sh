#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh and the three textures (A as from Meshy, B darker, C coloured like the original) from the GLB
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
G=../../assets/3_obiekty/38_barierka.glb
N="bash ../../tools/n.sh"
D=../models/barierka_meshy
mkdir -p "$SP"
rm -f _z_cap.msh barierka_tex.png barierka_tex_ciemna.png barierka_tex_C.png "$SP"/{m.obj,m.jpg,m4.png,shape.json}
$N glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m4.png")" 4096
$N $D/wypal.js $G "$SP/m4.png" barierka_tex.png "$SP/shape.json"
$N $D/zloz.js "$SP/shape.json" _z_cap.msh
powershell -NoProfile -ExecutionPolicy Bypass -File ciemniej.ps1 "$(cygpath -w "$PWD/barierka_tex.png")" "$(cygpath -w "$PWD/barierka_tex_ciemna.png")" 0.58
$N $D/barwa.js barierka_tex.png barierka_tex_C.png .85 .8
md5sum _z_cap.msh barierka_tex.png barierka_tex_ciemna.png barierka_tex_C.png
