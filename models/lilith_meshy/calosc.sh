# bash calosc.sh SCRATCH : full rebuild from the Meshy file
set -e -o pipefail; T=../../tools; O=../orig/lilith.msh; SP=$1; I=../models/lilith_meshy
bash $T/n.sh $I/poza.js; bash $T/n.sh $I/szpon.js ../../assets/1_monsters/30_lilith.glb $SP/_l0.glb
bash $T/n.sh glb_pose.js $SP/_l0.glb _poza.glb poza.json | tail -2
bash $T/n.sh meshy2msh.js _poza.glb $O _p.msh --tris 15000 --rot 0 --lockrot --asis --normcheck | grep -E "skala|odleg|zapisano|norm"
bash $T/n.sh seg_guard.js _p.msh $O _g.msh poza.json _poza.glb.seg.json 16
if [ -z "$BEZTEX" ]; then bash $T/n.sh glb2obj.js ../../assets/1_monsters/30_lilith.glb $SP/li.obj $SP/li_tex.jpg > /dev/null; powershell -NoProfile -ExecutionPolicy Bypass -File $SP/jpg2png.ps1 $SP/li_tex.jpg $SP/li_tex.png 2048; bash $T/n.sh ../models/jet_elmer_meshy/ziarno.js $SP/li_tex.png lil_tex.png; fi
bash koniec.sh $SP
