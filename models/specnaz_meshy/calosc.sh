#!/bin/bash
# bash calosc.sh SCRATCH [MODEL=specnaz] [GLB=../../assets/1_monsters/47_specnaz.glb] [OUT=../MODEL_meshy] [TEXTURE=MODEL] : builds _z_cap.msh, TEXTURE_tex.png (Meshy colours) and TEXTURE_tex_B.png (colours of the game texture); the same set serves nato and cpt
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "${1:?SCRATCH}")
M=${2:-specnaz}
G=${3:-}
if [ -z "$G" ]; then
    [ "$M" = specnaz ] || { echo "podaj plik GLB dla modelu $M"; exit 1; }
    G=../../assets/1_monsters/47_specnaz.glb
fi
OUT=${4:-../${M}_meshy}
X=${5:-$M}
O=../orig_all/$M.msh
MARKS=$OUT/marks_$M.json
N="bash ../../tools/n.sh"
D=../models/specnaz_meshy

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

mkdir -p "$SP" "$OUT"
rm -f "$OUT/_z_cap.msh" "$OUT/${X}_tex.png" "$OUT/${X}_tex_B.png" "$SP"/{m.obj,m.jpg,m.png,l.glb,a.msh,b.msh,c.msh}
wait_mem
$N glb2obj.js "$G" "$SP/m.obj" "$SP/m.jpg"
rm -f "$SP/m.obj"
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w "$SP/m.jpg")" "$(cygpath -w "$SP/m.png")" 2048
$N $D/layout.js "$G" $O "$SP/l.glb"
wait_mem
$N meshy2msh.js "$SP/l.glb" $O "$SP/a.msh" --tris 13900 --rot 0 --normcheck --asis | tail -2
$N $D/weights.js "$SP/a.msh" $O "$SP/b.msh"
$N $D/fix_uv.js "$SP/b.msh" "$SP/l.glb" "$SP/m.png" "$SP/c.msh"
$N msh_infl_cap.js "$SP/c.msh" "$OUT/_z_cap.msh" 60000
if [ -f "$MARKS" ]; then
    $N $D/texture.js "$MARKS" "$SP/l.glb" "$SP/m.png" "$OUT/_z_cap.msh" $O ../../textures/out_all/$X.png "$OUT/${X}_tex.png" "$OUT/${X}_tex_B.png"
else
    echo "brak $MARKS: sama tekstura z Meshy, bez wersji B"
    cp "$SP/m.png" "$OUT/${X}_tex.png"
fi
node -e 'const o=require("../../tools/anim_lib.js").load(process.argv[1]),n=o.reduce((t,x)=>t+x.faces.length,0);console.log("trojkatow",n);process.exit(n>15000?1:0)' "$OUT/_z_cap.msh"
md5sum "$OUT/_z_cap.msh" "$OUT/${X}"_tex*.png
