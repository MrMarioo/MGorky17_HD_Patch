# bash build.sh SCRATCH : full rebuild from assets/1_monsters/38_sister*.glb -> _z_cap.msh and sister_tex.png, then finish.sh; SCRATCH needs jpg2png.ps1
set -e -o pipefail
SP=$1; T=../../tools; A=../../assets/1_monsters/38_sister; PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
rm -f _z.msh _z_cap.msh sister_tex.png $SP/ps_* $SP/t_*.png $SP/s_*
all() { local p=() a; for a in "$@"; do $F $a & p+=($!); done; for a in "${p[@]}"; do wait $a; done; }
step() { local n=$1; shift; "$@" > $SP/log_$n.txt 2>&1 || { cat $SP/log_$n.txt; exit 1; }; }
tex() {
    local n=${1%%:*} f=${1#*:}
    step obj_$n bash $T/n.sh glb2obj.js $A$f.glb $SP/s_$n.obj $SP/s_$n.jpg
    step png_$n $PS $SP/jpg2png.ps1 "$(cygpath -w $SP/s_$n.jpg)" "$(cygpath -w $SP/s_$n.png)" 2048
    step grain_$n bash $T/n.sh ../models/jet_elmer_meshy/ziarno.js $SP/s_$n.png $SP/t_$n.png
}
pose() {
    IFS='|' read -r n f spec tris <<< "$1"
    step pose_$n bash $T/n.sh glb_pose.js $A$f.glb $SP/ps_$n.glb $spec --tris $tris
}
echo '{"scale":1,"smooth":1,"segs":[{"name":"x","from":[[0,0,0],[0,1,0]],"to":[[0,0,0],[0,1,0]],"r":1,"bones":[0]}]}' > $SP/id.json
node pose.js
F=tex; all body: tanks:_butle leg:_noga weapon:_bron
F=pose; all 'body||pose_body.json|150000' 'tanks|_butle|pose_tanks.json|150000'
F=pose; all "leg|_noga|$SP/id.json|80000" "weapon|_bron|$SP/id.json|150000"
$PS atlas.ps1 "$(cygpath -w $SP)" "$(cygpath -w $SP/ps_atlas.png)"
bash finish.sh $SP
