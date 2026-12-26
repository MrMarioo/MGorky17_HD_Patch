#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh, kozow_tex.png (Meshy colours) and kozow_tex_B.png (colours of the original) from the GLB
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "${1:?scratch folder}")
O=../orig_all/kozov.msh
N="bash ../../tools/n.sh"
D=../models/kozov_meshy
mkdir -p "$SP"
rm -f _z_cap.msh kozow_tex.png kozow_tex_B.png "$SP"/{m.obj,m.jpg,m.png,cut.obj,l.obj,hands.json,body.glb,parts.json,simplify.txt,a.msh,labels.json,b.msh,b1.msh,c.msh}
$N glb2obj.js ../../assets/1_monsters/45_kozov.glb "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m.png")" 2048
$N $D/cut.js "$SP/m.obj" "$SP/cut.obj" | tail -3
$N $D/layout.js "$SP/cut.obj" "$SP/l.obj" "$SP/hands.json"
$N $D/simplify.js "$SP/l.obj" "$SP/m.png" "$SP/body.glb" "$SP/parts.json" 4700 1050 12000 1650 1200 | tee "$SP/simplify.txt"
T=$(sed -n 's/^trojkaty ciala //p' "$SP/simplify.txt")
$N meshy2msh.js "$SP/body.glb" $O "$SP/a.msh" --tris "$T" --rot 0 --normcheck --asis --main 6 --srcmain | tail -2
$N $D/weights.js "$SP/a.msh" "$SP/b.msh" "$SP/hands.json" "$SP/m.png" "$SP/labels.json"
$N smooth_weights.js "$SP/b.msh" "$SP/b1.msh" ../_test_anim/pliki/kozov.bfr 2,7,0,1,6 0.5 1.8 40 | tail -1
$N $D/assemble.js "$SP/b1.msh" $O "$SP/parts.json" "$SP/labels.json" "$SP/c.msh"
$N msh_infl_cap.js "$SP/c.msh" _z_cap.msh 60000
$N $D/texture.js _z_cap.msh "$SP/m.png" kozow_tex.png kozow_tex_B.png
md5sum _z_cap.msh kozow_tex.png kozow_tex_B.png
