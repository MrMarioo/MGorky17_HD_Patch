#!/bin/bash
# bash calosc.sh SCRATCH : builds _z_cap.msh, wanna_tex.png (A) and wanna_tex_B.png (B) from the GLB and gora_src.png
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
G=../../assets/3_obiekty/42_wanna.glb
D=../models/wanna_meshy
# logical processors 6 and 7 of this computer calculate wrongly, 4294967103 = FFFFFF3F
powershell -NoProfile -Command "(Get-Process -Id $(cat /proc/$$/winpid)).ProcessorAffinity = [IntPtr]4294967103"
# node sometimes also stops with a made-up script error, so every step gets three tries
run() {
    for i in 1 2 3; do
        bash ../../tools/n.sh "$@" && return 0
        echo "powtorka $i: $1" >&2
    done
    return 1
}
test -f gora_src.png
mkdir -p "$SP"
rm -f _z_cap.msh wanna_tex.png wanna_tex_B.png "$SP"/{m.obj,m.jpg,m4.png,top.png} "$SP"/s_{front,right,back,left}.png "$SP"/w_{front,right,back,left,bolts}.png
run glb2obj.js $G "$SP/m.obj" "$SP/m.jpg"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m4.png")" 4096
run $D/bake.js $G "$SP/m4.png" "$SP"
run $D/walls.js "$SP"
run $D/top.js gora_src.png "$SP/top.png"
run $D/atlas.js "$SP" wanna_tex.png
run $D/colors.js wanna_tex.png ../../textures/out_all/wanna.png wanna_tex_B.png
run $D/assemble.js wanna_tex.png _z_cap.msh
md5sum _z_cap.msh wanna_tex.png wanna_tex_B.png
