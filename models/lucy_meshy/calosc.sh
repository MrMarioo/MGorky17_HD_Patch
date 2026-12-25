# bash calosc.sh SCRATCH : full rebuild from the three Meshy files
set -e -o pipefail; T=../../tools; A=../../assets/1_monsters; SP=$1; I=../models/lucy_meshy; export NODE_OPTIONS=--max-old-space-size=6000
echo '{"scale":1,"smooth":1,"segs":[{"name":"x","from":[[0,0,0],[0,1,0]],"to":[[0,0,0],[0,1,0]],"r":1,"bones":[28]}]}' > $SP/id.json
bash $T/n.sh $I/poza.js; bash $T/n.sh $I/samo_cialo.js ../orig/lucy.msh cialo_oryg.msh; bash $T/n.sh ../models/fang_meshy/lustro.js $A/31_lucy.glb $SP/_lm.glb
bash $T/n.sh glb_pose.js $SP/_lm.glb _poza.glb poza.json | tail -1 & p=$!; bash $T/n.sh glb_pose.js $A/31_lucy_bron.glb _bron.glb $SP/id.json --tris 4000 | tail -1 & q=$!; bash $T/n.sh glb_pose.js $A/31_lucy_listwa.glb _listwa.glb $SP/id.json --tris 700 | tail -1 & r=$!; wait $p; wait $q; wait $r
bash $T/n.sh meshy2msh.js _poza.glb cialo_oryg.msh _p.msh --tris 15000 --rot 0 --lockrot --asis --normcheck | grep -E "skala|odleg|zapisano|norm"
bash $T/n.sh seg_guard.js _p.msh cialo_oryg.msh _g.msh poza.json _poza.glb.seg.json 16
if [ -z "$BEZTEX" ]; then for k in "" _bron _listwa; do bash $T/n.sh glb2obj.js $A/31_lucy$k.glb $SP/_l$k.obj $SP/_l$k.jpg > /dev/null; powershell -NoProfile -ExecutionPolicy Bypass -File $SP/jpg2png.ps1 $SP/_l$k.jpg $SP/_l$k.png 2048 > /dev/null; bash $T/n.sh ../models/jet_elmer_meshy/ziarno.js $SP/_l$k.png $SP/_s$k.png; done
powershell -NoProfile -ExecutionPolicy Bypass -File atlas.ps1 $SP/_s.png $SP/_s_bron.png $SP/_s_listwa.png "$(cygpath -w $PWD/../../textures/out_all/lucy.png)" "$(cygpath -w $PWD/luc_tex.png)"; fi
bash koniec.sh $SP
