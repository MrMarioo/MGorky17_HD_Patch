#!/bin/bash
# bash calosc.sh SCRATCH : builds Hutchens from the Meshy file; result: _z_cap.msh, hutchens_tex.png (A) and hutchens_tex_match.png (B)
set -e -o pipefail
cd "$(dirname "$0")"
S=$1
H=../models/hutchens_meshy
n() { bash ../../tools/n.sh "$@"; }
mkdir -p "$S"
n glb2obj.js ../../assets/1_monsters/43_hutchens.glb "$S/m.obj" "$S/m.jpg" > "$S/log.txt"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$S/m.jpg" "$S/m.png" 2048
n ../models/fang_meshy/lustro.js ../../assets/1_monsters/43_hutchens.glb "$S/mir.glb" >> "$S/log.txt"
n $H/pose.js "$S/pose.json"
n $H/repose.js "$S/mir.glb" "$S/ps.glb" "$S/pose.json" --tris 200000 >> "$S/log.txt"
n $H/assemble.js "$S/ps.glb" "$S/pose.json" "$S/m.png" _z.msh | tee -a "$S/log.txt"
n msh_infl_cap.js _z.msh _z_cap.msh 60000
n $H/texture.js "$S/ps.glb" _z_cap.msh "$S/m.png" hutchens_tex.png
n $H/texture.js "$S/ps.glb" _z_cap.msh "$S/m.png" hutchens_tex_match.png match
md5sum _z_cap.msh hutchens_tex.png hutchens_tex_match.png
