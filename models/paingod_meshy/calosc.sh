# bash calosc.sh SCRATCH : full rebuild from the Meshy file (BEZTEX=1 keeps the texture)
set -e -o pipefail; T=../../tools; A=../../assets/1_monsters/34_paingod.glb; O=../orig/paingod.msh; SP=$1; I=../models/paingod_meshy; export NODE_OPTIONS=--max-old-space-size=6000
if [ -z "$BEZTEX" ]; then bash $T/n.sh glb2obj.js $A $SP/_pdt.obj $SP/_pdt.jpg > /dev/null; powershell -NoProfile -ExecutionPolicy Bypass -File $SP/jpg2png.ps1 $SP/_pdt.jpg "$(cygpath -w $PWD/paingod_src.png)" 2048 > /dev/null; if [ -f tekstura.js ]; then bash $T/n.sh $I/tekstura.js paingod_src.png paingod_tex.png; else cp paingod_src.png paingod_tex.png; fi; fi
bash $T/n.sh $I/uklad.js $A paingod_src.png $SP/_pd; bash $T/n.sh $I/poza.js
P=""; for h in 0 1; do bash $T/n.sh glb_pose.js $SP/_pd_noga$h.glb $SP/_pdp$h.glb noga$h.json --tris 2200 > $SP/_gl$h.txt & P="$P $!"; done
bash $T/n.sh meshy2msh.js $SP/_pd_cialo.glb $O _p.msh --tris 10600 --rot 0 --lockrot --asis --normcheck | grep -E "odleg|zapisano|norm"
for p in $P; do wait $p; done
bash koniec.sh $SP
