#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh, trupiarka_tex.png (A) and trupiarka_tex_B.png (B) from the GLB
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
G=../../assets/3_obiekty/41_trupiarka.glb
N="bash ../../tools/n.sh"
D=../models/trupiarka_meshy
# logical processors 6 and 7 of this computer calculate wrongly, 4294967103 = FFFFFF3F
powershell -NoProfile -Command "(Get-Process -Id $(cat /proc/$$/winpid)).ProcessorAffinity = [IntPtr]4294967103"
mkdir -p "$SP"
rm -f _z_cap.msh trupiarka_tex.png trupiarka_tex_B.png "$SP"/{m.obj,m.jpg,m4.png,bake.png,smooth.png}
$N glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m4.png")" 4096
$N $D/bake.js $G "$SP/m4.png" "$SP/bake.png"
$N $D/smooth.js "$SP/bake.png" "$SP/smooth.png"
$N $D/finish.js $G "$SP/smooth.png" trupiarka_tex.png trupiarka_tex_B.png
$N $D/assemble.js $G _z_cap.msh
md5sum _z_cap.msh trupiarka_tex.png trupiarka_tex_B.png
