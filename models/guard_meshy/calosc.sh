# bash calosc.sh SCRATCH : full rebuild from the Meshy files
set -e -o pipefail; T=../../tools; O=../orig/guard.msh; A=../../assets/1_monsters; SP=$1; I=../models/guard_meshy
echo '{"scale":1,"smooth":1,"segs":[{"name":"x","from":[[0,0,0],[0,1,0]],"to":[[0,0,0],[0,1,0]],"r":1,"bones":[18]}]}' > $SP/id.json
bash $T/n.sh $I/poza.js
bash $T/n.sh glb_pose.js $A/26_guard_miecz.glb _miecz.glb $SP/id.json --tris 1500 | tail -1 &
bash $T/n.sh glb_pose.js $A/26_guard.glb _poza.glb poza.json | grep -E "pret|przod|gora|bbox" & wait
bash $T/n.sh meshy2msh.js _poza.glb $O _p.msh --tris 15000 --rot 0 --lockrot --asis --normcheck | grep -E "skala|odleg|zapisano|norm"
bash $T/n.sh seg_guard.js _p.msh $O _g.msh poza.json _poza.glb.seg.json 16
[ -f guard_tex.png ] || powershell -NoProfile -ExecutionPolicy Bypass -File atlas.ps1 $SP/g_tex.png $SP/gm_tex.png guard_tex.png
bash koniec.sh $SP
