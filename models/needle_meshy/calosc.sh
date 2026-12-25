# bash calosc.sh SCRATCH : full rebuild from the Meshy file (BEZTEX=1 keeps the texture)
set -e -o pipefail; T=../../tools; A=../../assets/1_monsters/33_needle.glb; O=../orig/needle.msh; SP=$1; I=../models/needle_meshy; export NODE_OPTIONS=--max-old-space-size=6000
if [ -z "$BEZTEX" ]; then bash $T/n.sh glb2obj.js $A $SP/_nd.obj $SP/_nd.jpg > /dev/null; powershell -NoProfile -ExecutionPolicy Bypass -File $SP/jpg2png.ps1 $SP/_nd.jpg "$(cygpath -w $PWD/needle_src.png)" 2048 > /dev/null; bash $T/n.sh $I/tekstura.js needle_src.png needle_tex.png; fi
bash $T/n.sh $I/rogi.js $A needle_src.png $SP/_n; bash $T/n.sh $I/poza.js
P=""; bash $T/n.sh glb_pose.js $SP/_n_cialo.glb _poza.glb poza.json > $SP/_gp.txt & P=$!
for h in 0 1 2 3; do bash $T/n.sh glb_pose.js $SP/_n_rog$h.glb $SP/_nrp$h.glb rog$h.json --tris 650 > $SP/_gr$h.txt & P="$P $!"; done; for p in $P; do wait $p; done; tail -3 $SP/_gp.txt
bash $T/n.sh meshy2msh.js _poza.glb $O _p.msh --tris 12400 --rot 0 --lockrot --asis --normcheck | grep -E "odleg|zapisano|norm"
bash $T/n.sh seg_guard.js _p.msh $O _g.msh poza.json _poza.glb.seg.json 16
bash koniec.sh $SP
