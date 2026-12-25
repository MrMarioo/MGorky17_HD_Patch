# bash calosc.sh SCRATCH : full rebuild from the two Meshy files (BEZTEX=1 keeps the texture)
set -e -o pipefail; T=../../tools; A=../../assets/1_monsters/35_revered_insect; O=../orig/revered_insect.msh; SP=$1; I=../models/revered_insect_meshy; export NODE_OPTIONS=--max-old-space-size=6000
if [ -z "$BEZTEX" ]; then for k in zla_glowa bron; do bash $T/n.sh glb2obj.js ${A}_$k.glb $SP/_r$k.obj $SP/_r$k.jpg > /dev/null; powershell -NoProfile -ExecutionPolicy Bypass -File $SP/jpg2png.ps1 $SP/_r$k.jpg $SP/_r$k.png 2048 > /dev/null; bash $T/n.sh ../models/jet_elmer_meshy/ziarno.js $SP/_r$k.png $SP/_s$k.png; done
bash $T/n.sh $I/tekstura.js $SP/_szla_glowa.png $SP/_tzla_glowa.png; bash $T/n.sh $I/tekstura.js $SP/_sbron.png $SP/_tbron.png .86; powershell -NoProfile -ExecutionPolicy Bypass -File atlas.ps1 $SP/_tzla_glowa.png $SP/_tbron.png "$(cygpath -w $PWD/revered_tex.png)"; fi
echo '{"scale":1,"smooth":1,"segs":[{"name":"x","from":[[0,0,0],[0,1,0]],"to":[[0,0,0],[0,1,0]],"r":1,"bones":[12]}]}' > $SP/id.json
bash $T/n.sh $I/uklad.js ${A}_zla_glowa.glb $SP/_rzla_glowa.png $SP/_ri | grep -E "_ri_(cialo|kolec)"; bash $T/n.sh $I/poza.js
P=""; bash $T/n.sh glb_pose.js $SP/_ri_cialo.glb _poza.glb poza.json > $SP/_gp.txt & P=$!
for h in 0 1 2 3; do bash $T/n.sh glb_pose.js $SP/_ri_noga$h.glb $SP/_rip$h.glb noga$h.json --tris 850 > $SP/_gr$h.txt & P="$P $!"; done
bash $T/n.sh glb_pose.js $SP/_ri_kolec.glb $SP/_rik.glb $SP/id.json --tris 100 > /dev/null & P="$P $!"; bash $T/n.sh glb_pose.js ${A}_bron.glb $SP/_rib.glb $SP/id.json --tris 4000 > /dev/null & P="$P $!"; for p in $P; do wait $p; done; tail -1 $SP/_gp.txt
bash $T/n.sh meshy2msh.js _poza.glb $O _p.msh --tris 11000 --rot 0 --lockrot --asis --normcheck | grep -E "odleg|zapisano|norm"
bash $T/n.sh seg_guard.js _p.msh $O _g.msh poza.json _poza.glb.seg.json 16
bash koniec.sh $SP
