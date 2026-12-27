#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh, rura_tex.png (colours from Meshy) and rura_tex_B.png (brightness and colour as in the game now) from the GLB
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
G=../../assets/3_obiekty/39_rura.glb
N="bash ../../tools/n.sh"
D=../models/rura_meshy
mkdir -p "$SP"
rm -f _z_cap.msh rura_tex.png rura_tex_B.png "$SP"/{m.obj,m.jpg,m4.png,wall.png,wall_ok.png,disc.png,disc_ok.png,rim.png,rim_ok.png,clean.png,plain.png,scrap.png}
$N glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m4.png")" 4096
$N $D/wypal.js $G "$SP/m4.png" "$SP"
$N $D/czysc.js "$SP"
$N $D/tekstura.js "$SP" rura_tex.png
$N $D/zloz.js _z_cap.msh
$N $D/barwa.js "$SP" rura_tex.png rura_tex_B.png .85 .55
md5sum _z_cap.msh rura_tex.png rura_tex_B.png
