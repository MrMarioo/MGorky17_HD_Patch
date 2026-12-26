#!/bin/bash
# bash calosc.sh SCRATCH [OUT=.] : builds _z_cap.msh, nato_tex.png (Meshy colours) and nato_tex_B.png (colours of the game) with the scripts of ../specnaz_meshy and the local ones for the helmet and the belt kit
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "${1:?SCRATCH}")
OUT=${2:-.}
G=../../assets/1_monsters/48_nato.glb
O=../orig_all/nato.msh
N="bash ../../tools/n.sh"
D=../models/specnaz_meshy
H=../models/nato_meshy

mkdir -p "$SP" "$OUT"
rm -f "$OUT"/{_z_cap.msh,nato_tex.png,nato_tex_B.png} "$SP"/{m.obj,m.jpg,m.png,l.glb,a.msh,b.msh,c.msh,d.msh}
$N glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
rm -f "$SP/m.obj"
powershell -NoProfile -ExecutionPolicy Bypass -File ../specnaz_meshy/jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m.png")" 2048
$N $D/layout.js $G $O "$SP/l.glb"
$N meshy2msh.js "$SP/l.glb" $O "$SP/a.msh" --tris 13900 --rot 0 --normcheck --asis | tail -2
$N $D/weights.js "$SP/a.msh" $O "$SP/b.msh"
$N $D/fix_uv.js "$SP/b.msh" "$SP/l.glb" "$SP/m.png" "$SP/c.msh"
$N $H/kit_weights.js "$SP/c.msh" "$SP/d.msh"
$N msh_infl_cap.js "$SP/d.msh" "$OUT/_z_cap.msh" 60000
$N $H/texture.js "$SP/l.glb" "$SP/m.png" "$OUT/_z_cap.msh" "$OUT/nato_tex.png" "$OUT/nato_tex_B.png"
node -e 'const o=require("../../tools/anim_lib.js").load(process.argv[1]),n=o.reduce((t,x)=>t+x.faces.length,0);console.log("trojkatow",n);process.exit(n>15000?1:0)' "$OUT/_z_cap.msh"
md5sum "$OUT"/{_z_cap.msh,nato_tex.png,nato_tex_B.png}
