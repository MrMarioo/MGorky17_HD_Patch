# bash calosc.sh SCRATCH : figure (object 1) and armour (object 0) are posed and weighted separately, then joined
set -e -o pipefail; T=../../tools; O=../orig/fang.msh; A=../../assets/1_monsters; SP=$1; I=../models/fang_meshy
bash $T/n.sh $I/poza.js; bash $T/n.sh $I/lustro.js $A/25_fang.glb _c0.glb
czesc() { bash $T/n.sh glb_pose.js $1 _poza_$2.glb poza_$2.json | tail -2
 bash $T/n.sh meshy2msh.js _poza_$2.glb $O _p_$2.msh --main $3 --srcmain --tris $4 --rot 0 --lockrot --asis --normcheck | grep -E "skala|fity|odleg|zapisano"
 bash $T/n.sh seg_guard.js _p_$2.msh $O _g_$2.msh poza_$2.json _poza_$2.glb.seg.json 16; }
czesc _c0.glb c 1 15000 & p=$!; czesc $A/25_fang_pancerz.glb z 0 8000; wait $p
bash koniec.sh $SP
