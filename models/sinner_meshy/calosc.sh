# bash calosc.sh SCRATCH : full rebuild (nasada.js anchors the arms, it has to stay after smooth_weights.js) from assets/1_monsters/37_sinner*.glb -> _z_cap.msh and sinner_tex.png, then koniec.sh; BEZTEX=1 keeps the textures, BEZOBR=1 skips koniec.sh; SCRATCH needs jpg2png.ps1
set -e -o pipefail
SP=$1; T=../../tools; A=../../assets/1_monsters/37_sinner; I=../models/sinner_meshy; PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
all() { local p=() a; for a in "$@"; do $F $a & p+=($!); done; for a in "${p[@]}"; do wait $a; done; }
run() { local log=$1; shift; bash $T/n.sh "$@" > $SP/$log.txt || { cat $SP/$log.txt; exit 1; }; }
tex() {
    run glb_$1 glb2obj.js ${A}$2.glb $SP/m_$1.obj $SP/m_$1.jpg
    $PS $SP/jpg2png.ps1 "$(cygpath -w $SP/m_$1.jpg)" "$(cygpath -w $SP/m_$1.png)" 2048 > /dev/null
    run ziarno_$1 ../models/jet_elmer_meshy/ziarno.js $SP/m_$1.png $SP/t_$1.png
}
texs() { tex cialo "" & local p=$!; tex tarcza _tarcza; wait $p; }
pose() {
    local g=${1%:*} n=${1#*:} t=36000
    [ $g = cialo ] && t=150000
    if [ $g = tarcza ]; then cp ${A}_tarcza.glb $SP/ps_tarcza.glb; else run poza_$g glb_pose.js $SP/sm_$g.glb $SP/ps_$g.glb poza_$g.json --tris $t; fi
    run mniej_$g glb_pose.js $SP/ps_$g.glb $SP/qs_$g.glb $SP/id.json --tris $n
}
echo '{"scale":1,"smooth":1,"segs":[{"name":"x","from":[[0,0,0],[0,1,0]],"to":[[0,0,0],[0,1,0]],"r":1,"bones":[0]}]}' > $SP/id.json
node poza.js
if [ -z "$BEZTEX" ]; then
    texs
    $PS atlas.ps1 "$(cygpath -w $SP/t_cialo.png)" "$(cygpath -w $SP/t_tarcza.png)" "$(cygpath -w $PWD/sinner_tex.png)"
fi
run uklad $I/uklad.js ${A}.glb $SP/m_cialo.png $SP/sm
F=pose; all cialo:12000 rekaL:1350 rekaP:1350 tarcza:1500
bash $T/n.sh $I/zloz.js $SP/qs_ $SP/ps_ $SP/qs_tarcza.glb _z.msh
run gladko_ogon smooth_weights.js _z.msh _w.msh ../_test_anim/pliki/sinner3.bfr 0,1,2,3,4,5 0.25 3 200
run gladko_rece smooth_weights.js _w.msh _w2.msh ../_test_anim/pliki/sinner3.bfr 7,8,12,13,14,16 0.3 0.7 30
bash $T/n.sh $I/nasada.js _w2.msh _w3.msh
bash $T/n.sh msh_infl_cap.js _w3.msh _z_cap.msh 60000
rm -f _z.msh _w.msh _w2.msh _w3.msh
[ -n "$BEZOBR" ] || bash koniec.sh $SP
