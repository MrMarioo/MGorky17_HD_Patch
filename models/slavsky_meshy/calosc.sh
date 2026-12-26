#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh, slavsky_tex.png (Meshy colours) and slavsky_tex_B.png (colours of the original) from the GLB
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
G=../../assets/1_monsters/42_slavsky.glb
O=../orig_all/slavsky.msh
A=../_test_anim/pliki/slavsky.bfr
N="bash ../../tools/n.sh"
D=../models/slavsky_meshy
mkdir -p "$SP"
rm -f _z_cap.msh slavsky_tex.png slavsky_tex_B.png "$SP"/{m.obj,m.jpg,m.png,l.glb,hands.json,a.msh,b.msh,b1.msh}
$N glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m.png")" 2048
$N $D/layout.js $G "$SP/l.glb" "$SP/hands.json"
$N meshy2msh.js "$SP/l.glb" $O "$SP/a.msh" --tris 25000 --rot 0 --normcheck --asis | tail -3
$N $D/weights.js "$SP/a.msh" "$SP/b.msh" "$SP/hands.json" "$SP/m.png"
$N smooth_weights.js "$SP/b.msh" "$SP/b1.msh" $A 13,14,15,16 0.6 0.9 40
$N msh_infl_cap.js "$SP/b1.msh" _z_cap.msh 60000
$N $D/texture.js _z_cap.msh "$SP/m.png" slavsky_tex.png slavsky_tex_B.png
md5sum _z_cap.msh slavsky_tex.png slavsky_tex_B.png
