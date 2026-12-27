#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh, automat_tex.png (A) and automat_tex_B.png (B) from the GLB
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
G=../../assets/3_obiekty/40_automat.glb
O=../orig_all/automat.msh
N="bash ../../tools/n.sh"
D=../models/automat_meshy
# logical processors 6 and 7 of this computer calculate wrongly, 4294967103 = FFFFFF3F
powershell -NoProfile -Command "(Get-Process -Id $(cat /proc/$$/winpid)).ProcessorAffinity = [IntPtr]4294967103"
mkdir -p "$SP"
rm -f _z_cap.msh automat_tex.png automat_tex_B.png "$SP"/{m.obj,m.jpg,m4.png} "$SP"/v_{front,slope,right,left,back,top}.png
$N glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m4.png")" 4096
$N $D/wypal.js $G "$SP/m4.png" "$SP"
$N $D/tekstura.js "$SP" automat_tex.png
$N $D/zloz.js $O _z_cap.msh
$N $D/barwa.js automat_tex.png ../../textures/out_all/automat.png $O _z_cap.msh automat_tex_B.png
md5sum _z_cap.msh automat_tex.png automat_tex_B.png
