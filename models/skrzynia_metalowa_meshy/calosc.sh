#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh, _z_md_crate1.msh, skrzynia_tex.png and skrzynia_tex_ciemna.png from the GLB
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
G=../../assets/3_obiekty/36_skrzynia_metalowa.glb
N="bash ../../tools/n.sh"
D=../models/skrzynia_metalowa_meshy
mkdir -p "$SP"
rm -f _z_cap.msh _z_md_crate1.msh skrzynia_tex.png skrzynia_tex_ciemna.png skrzynia_tex_C.png "$SP"/{m.obj,m.jpg,m4.png,b0.png,b1.png,shape.json}
$N glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m4.png")" 4096
$N $D/wypal.js $G "$SP/m4.png" "$SP/b0.png" "$SP/shape.json"
$N $D/wieko.js "$SP/b0.png" "$SP/shape.json" "$SP/b1.png"
$N ../models/jet_elmer_meshy/ziarno.js "$SP/b1.png" skrzynia_tex.png
powershell -NoProfile -ExecutionPolicy Bypass -File ciemniej.ps1 "$(cygpath -w "$PWD/skrzynia_tex.png")" "$(cygpath -w "$PWD/skrzynia_tex_ciemna.png")" 0.74
$N $D/zloz.js "$SP/shape.json" ../orig_all/skrzynia_metalowa.msh _z_cap.msh
$N $D/zloz.js "$SP/shape.json" ../orig_all/md_crate1.msh _z_md_crate1.msh
$N $D/barwa.js skrzynia_tex.png ../../textures/out_all/skrzynia.png _z_cap.msh skrzynia_tex_C.png .85 .8
md5sum _z_cap.msh _z_md_crate1.msh skrzynia_tex.png skrzynia_tex_ciemna.png skrzynia_tex_C.png
