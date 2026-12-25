# bash calosc.sh SCRATCH : full rebuild from assets/1_monsters/39_smoke_*.glb -> _z_{smokerider,smokepilot,smokestrzelec}_cap.msh and tex_*.png; BEZTEX=1 keeps the textures; SCRATCH needs jpg2png.ps1
set -e -o pipefail
SP=$1; T=../../tools; A=../../assets/1_monsters/39_smoke; I=../models/smokerider_meshy; PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
all() { local p=() a; for a in "$@"; do $F $a & p+=($!); done; for a in "${p[@]}"; do wait $a; done; }
tex() {
    bash $T/n.sh glb2obj.js ${A}_$1.glb $SP/m_$1.obj $SP/m_$1.jpg > /dev/null
    $PS $SP/jpg2png.ps1 "$(cygpath -w $SP/m_$1.jpg)" "$(cygpath -w $SP/m_$1.png)" 2048 > /dev/null
    bash $T/n.sh ../models/jet_elmer_meshy/ziarno.js $SP/m_$1.png $SP/t_$1.png > /dev/null
}
pose() {
    local g=${1%:*} n=${1#*:} s=$SP/sm_${1%:*}.glb t=150000
    case $g in pilot | strzelec) s=${A}_$g.glb ;; reka*) t=38000 ;; esac
    if [ $g = karabin ]; then cp ${A}_karabin.glb $SP/ps_karabin.glb; else bash $T/n.sh glb_pose.js $s $SP/ps_$g.glb poza_$g.json --tris $t > /dev/null; fi
    bash $T/n.sh glb_pose.js $SP/ps_$g.glb $SP/qs_$g.glb $SP/id.json --tris $n > /dev/null
}
echo '{"scale":1,"smooth":1,"segs":[{"name":"x","from":[[0,0,0],[0,1,0]],"to":[[0,0,0],[0,1,0]],"r":1,"bones":[0]}]}' > $SP/id.json
node poza.js
if [ -z "$BEZTEX" ]; then
    F=tex; all wierzchowiec pilot strzelec karabin
    cp $SP/t_wierzchowiec.png tex_sriders2.png
    for k in pilot:smoke_rider_pilots_2 strzelec:smoke_rider_pilots; do $PS atlas.ps1 "$(cygpath -w $SP/t_${k%:*}.png)" "$(cygpath -w $SP/t_karabin.png)" "$(cygpath -w $PWD/tex_${k#*:}.png)"; done
    bash $T/n.sh $I/uklad.js ${A}_wierzchowiec.glb $SP/m_wierzchowiec.png $SP/sm > $SP/uklad.txt || { cat $SP/uklad.txt; exit 1; }
fi
F=pose; all cialo:11500 rekaL:900 rekaP:900 pilot:4400 strzelec:4400 karabin:1450
bash $T/n.sh $I/zloz.js $SP/qs_ $SP/ps_ $SP/qs_karabin.glb $SP/m_karabin.png
for n in smokerider smokepilot smokestrzelec; do bash $T/n.sh msh_infl_cap.js _z_$n.msh _z_${n}_cap.msh 60000; done
