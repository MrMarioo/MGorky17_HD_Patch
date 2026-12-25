# bash calosc.sh SCRATCH : full rebuild from the Meshy file
set -e -o pipefail; T=../../tools; O=../orig_all/invisible.msh; SP=$1; I=../models/invisible_meshy
bash $T/n.sh $I/poza.js; bash $T/n.sh $I/palce.js ../../assets/1_monsters/28_invisible.glb $SP/_i0.glb
bash $T/n.sh glb_pose.js $SP/_i0.glb _poza.glb poza.json | tail -20
bash $T/n.sh meshy2msh.js _poza.glb $O _p.msh --tris 15000 --rot 0 --lockrot --asis --normcheck | grep -E "skala|odleg|zapisano|norm"
bash $T/n.sh seg_guard.js _p.msh $O _g.msh poza.json _poza.glb.seg.json 16
bash $T/n.sh $I/tekstura.js inv_src.png inv_tex.png
bash koniec.sh $SP
