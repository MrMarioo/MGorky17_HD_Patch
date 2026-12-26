#!/bin/bash
# bash calosc.sh SCRATCH [GLB=../../assets/1_monsters/49_cpt.glb] : builds _z_cap.msh, cpt_tex.png (Meshy colours) and cpt_tex_B.png (colours of the game texture); layout, UV repair and preview come from ../specnaz_meshy
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "${1:?SCRATCH}")
G=${2:-../../assets/1_monsters/49_cpt.glb}
O=../orig_all/cpt.msh
N=run
C=../models/cpt_meshy
Q=../models/specnaz_meshy

# node crashes at random, sometimes as an impossible script error; n.sh gives up after eight crashes in a row, so a failed step is started again
run() {
    local r
    for _ in 1 2 3 4; do
        r=0
        bash ../../tools/n.sh "$@" || r=$?
        [ $r -eq 0 ] && return 0
        echo "krok od nowa, kod $r" >&2
    done
    return $r
}

# other conversions may be running: a heavy step starts only with 8 GB of free memory
wait_mem() {
    for _ in $(seq 90); do
        free=$(powershell -NoProfile -Command "[int]((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1MB)" | tr -d '\r')
        [ "$free" -ge 8 ] && return 0
        echo "wolne ${free} GB, czekam"
        sleep 10
    done
    return 1
}

mkdir -p "$SP"
rm -f _z_cap.msh cpt_tex.png cpt_tex_B.png "$SP"/{m.obj,m.jpg,m.png,l.glb,l2.glb,a.msh,b.msh,g.msh,f.msh,c.msh}
wait_mem
$N glb2obj.js "$G" "$SP/m.obj" "$SP/m.jpg"
rm -f "$SP/m.obj"
powershell -NoProfile -ExecutionPolicy Bypass -File ../specnaz_meshy/jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m.png")" 2048
$N $Q/layout.js "$G" $O "$SP/l.glb"
$N $C/pouches.js "$SP/l.glb" "$SP/l2.glb"
wait_mem
$N meshy2msh.js "$SP/l2.glb" $O "$SP/a.msh" --tris 13100 --rot 0 --normcheck --asis | tail -2
$N $C/weights.js "$SP/a.msh" $O "$SP/b.msh"
$N $C/gear.js "$SP/b.msh" "$SP/l2.glb" "$SP/g.msh"
$N $C/face.js "$SP/g.msh" "$SP/l2.glb" "$SP/f.msh"
$N $Q/fix_uv.js "$SP/f.msh" "$SP/l2.glb" "$SP/m.png" "$SP/c.msh"
$N msh_infl_cap.js "$SP/c.msh" _z_cap.msh 60000
$N $C/texture.js marks_cpt.json "$SP/l2.glb" "$SP/m.png" _z_cap.msh $O ../../textures/out_all/cpt.png cpt_tex.png cpt_tex_B.png
node -e 'const o=require("../../tools/anim_lib.js").load(process.argv[1]),n=o.reduce((t,x)=>t+x.faces.length,0);console.log("trojkatow",n);process.exit(n>15000?1:0)' _z_cap.msh
md5sum _z_cap.msh cpt_tex.png cpt_tex_B.png
