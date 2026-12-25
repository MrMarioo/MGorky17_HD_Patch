# bash calosc.sh SCRATCH : full rebuild from the two Meshy files
set -e -o pipefail; T=../../tools; A=../../assets/1_monsters; SP=$1; I=../models/mess_meshy; export NODE_OPTIONS=--max-old-space-size=6000
echo '{"scale":1,"smooth":1,"segs":[{"name":"x","from":[[0,0,0],[0,1,0]],"to":[[0,0,0],[0,1,0]],"r":1,"bones":[54]}]}' > $SP/id.json
if [ ! -f osie_glb.json ]; then bash $T/n.sh glb2obj.js $A/32_mess.glb $SP/mess_m.obj $SP/mess_m.jpg > /dev/null; C=0,-.13,.2 bash $T/n.sh $I/osie.js $SP/mess_m.obj osie_glb.json .06 > /dev/null; bash $T/n.sh $I/osie.js ../orig/mess2.msh osie_orig.json 3 > /dev/null; fi
bash $T/n.sh $I/poza.js; bash $T/n.sh $I/oczodol.js $A/32_mess.glb $SP/_mo.glb
bash $T/n.sh glb_pose.js $SP/_mo.glb _poza.glb poza.json | tail -1 & p=$!; bash $T/n.sh glb_pose.js $A/32_mess_kolce.glb _kolce.glb $SP/id.json --tris 1500 | tail -1 & q=$!; wait $p; wait $q
bash $T/n.sh meshy2msh.js _poza.glb ../orig/mess2.msh _p.msh --main 3 --srcmain --tris 20000 --rot 0 --lockrot --asis --normcheck | grep -E "odleg|zapisano|norm"
bash $T/n.sh seg_guard.js _p.msh ../orig/mess2.msh _g.msh poza.json _poza.glb.seg.json 16
if [ -z "$BEZTEX" ]; then for k in "" _kolce; do bash $T/n.sh glb2obj.js $A/32_mess$k.glb $SP/_l$k.obj $SP/_l$k.jpg > /dev/null; powershell -NoProfile -ExecutionPolicy Bypass -File $SP/jpg2png.ps1 $SP/_l$k.jpg $SP/_l$k.png 2048 > /dev/null; done; bash $T/n.sh $I/oko.js $SP/_oko.png
powershell -NoProfile -ExecutionPolicy Bypass -File atlas.ps1 $SP/_l.png $SP/_l_kolce.png $SP/_oko.png "$(cygpath -w $PWD/mess_tex.png)"; fi
bash koniec.sh $SP
