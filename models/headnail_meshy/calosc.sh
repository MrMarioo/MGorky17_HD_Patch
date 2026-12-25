# bash calosc.sh SCRATCH : full rebuild from the Meshy file
set -e -o pipefail; T=../../tools; O=../orig/headnail.msh; SP=$1
bash $T/n.sh ../models/headnail_meshy/poza.js; bash $T/n.sh ../models/fang_meshy/lustro.js ../../assets/1_monsters/27_headnail.glb $SP/_c.glb; bash $T/n.sh ../models/headnail_meshy/gwozdz.js $SP/_c.glb $SP/_c0.glb
bash $T/n.sh glb_pose.js $SP/_c0.glb _poza.glb poza.json | tail -30
bash $T/n.sh meshy2msh.js _poza.glb $O _p.msh --tris 15000 --rot 0 --lockrot --asis --normcheck | grep -E "skala|odleg|zapisano|norm"
bash $T/n.sh seg_guard.js _p.msh $O _g.msh poza.json _poza.glb.seg.json 16
bash $T/n.sh ../models/headnail_meshy/tekstura.js _poza.glb poza.json _poza.glb.seg.json head_src.png head_tex.png plyty.json
bash koniec.sh $SP
