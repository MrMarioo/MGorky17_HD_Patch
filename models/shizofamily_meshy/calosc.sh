# bash calosc.sh SCRATCH : assets/1_monsters/36_shizofamily_*.glb -> _z_cap.msh, shizo_tex.png and the renders of koniec.sh; SCRATCH needs jpg2png.ps1 and fin.ps1
set -e -o pipefail; SP=$1; T=../../tools; A=../../assets/1_monsters/36_shizofamily; I=../models/shizofamily_meshy; PS="powershell -NoProfile -ExecutionPolicy Bypass -File"
echo '{"scale":1,"smooth":1,"segs":[{"name":"x","from":[[0,0,0],[0,1,0]],"to":[[0,0,0],[0,1,0]],"r":1,"bones":[0]}]}' > $SP/id.json; node poza.js
all(){ local p=(); for a in "$@"; do $F $a & p+=($!); done; for a in "${p[@]}"; do wait $a; done; }
tex(){ bash $T/n.sh glb2obj.js ${A}_$1.glb $SP/s_$1.obj $SP/s_$1.jpg > /dev/null; $PS $SP/jpg2png.ps1 "$(cygpath -w $SP/s_$1.jpg)" "$(cygpath -w $SP/s_$1.png)" 2048; bash $T/n.sh ../models/jet_elmer_meshy/ziarno.js $SP/s_$1.png $SP/t_$1.png > /dev/null; }
pose(){ local g=${1%:*} n=${1#*:} s=$SP/p_${1%:*}.glb; if [ $g = bron ]; then s=${A}_bron.glb; else bash $T/n.sh glb_pose.js ${A}_$g.glb $s poza_$g.json --tris 150000 > /dev/null; fi; bash $T/n.sh glb_pose.js $s $SP/q_$g.glb $SP/id.json --tris $n | tail -1; }
F=tex all owad gora srodek dol bron; F=pose all owad:10000 gora:4000 srodek:4400 dol:3800 bron:2600
bash $T/n.sh $I/tekstura.js ${A}_owad.glb $SP; $PS atlas.ps1 "$(cygpath -w $SP)" "$(cygpath -w $PWD/shizo_tex.png)"
bash koniec.sh $SP
