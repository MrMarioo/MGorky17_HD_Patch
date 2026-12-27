#!/bin/bash
# bash calosc.sh SCRATCH : the whole corpse from the file made by Meshy: _z_cap.msh, denat_tex.png (A), denat_tex_B.png (B)
set -e -o pipefail
export MSYS2_ARG_CONV_EXCL='*'
S=$(cygpath -m "${1:?podaj folder roboczy}")
cd "$(dirname "$0")"
mkdir -p "$S"
# cores 6 and 7 of this computer make mistakes
powershell -NoProfile -Command "(Get-Process -Id $(cat /proc/$$/winpid)).ProcessorAffinity = [IntPtr]4294967103"
GLB=../../assets/3_obiekty/44_zwloki.glb
BLENDER="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
PARTS=12
run() { local s=$1; shift; bash ../../tools/n.sh "../models/denat_meshy/$s" "$@"; }

rm -f "$S"/bake_*.bin "$S"/{base,posed,low}.mb "$S"/low.mb.seen "$S"/low.uv
run picture.js $GLB "$S/source.jpg"
powershell -NoProfile -File jpg2png.ps1 "$S/source.jpg" "$S/source.png" 4096
powershell -NoProfile -File jpg2png.ps1 "$S/source.jpg" "$S/small.png" 2048
run base.js $GLB "$S/base.mb" 160000
run pose.js "$S/base.mb" "$S/small.png" "$S/posed.mb"
run thin.js "$S/posed.mb" "$S/low.mb" 11950
"$BLENDER" -b --factory-startup --python atlas.py -- "$S/low.mb" "$S/low.uv" 2>&1 | grep kawalki
[ -s "$S/low.uv" ]
jobs=()
for ((k = 0; k < PARTS; k++)); do
    run bake.js $GLB "$S/source.png" "$S/base.mb" "$S/posed.mb" "$S/low.mb" "$S/low.uv" "$S/bake_$k.bin" $k $PARTS > "$S/bake_$k.log" 2>&1 &
    jobs+=($!)
done
for j in "${jobs[@]}"; do wait "$j"; done
run texture.js "$S" $PARTS "$S/low.mb" "$S/low.uv" denat_tex.png denat_tex_B.png
run assemble.js "$S/low.mb" "$S/low.uv" _z_cap.msh
md5sum _z_cap.msh denat_tex.png denat_tex_B.png
