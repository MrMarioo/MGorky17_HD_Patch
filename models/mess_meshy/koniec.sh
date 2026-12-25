# bash koniec.sh SCRATCH : _g.msh -> lids, spikes, eye, tests, renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/mess_meshy
bash $T/n.sh $I/powieki.js _g.msh _w.msh; bash $T/n.sh $I/zloz.js _w.msh _kolce.glb ../orig/mess2.msh _z.msh; bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_wszystkie.js mess2.msh ../mess_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh mess2 ../../textures/out_all/mess.png ../mess_meshy/_z_cap.msh ../mess_meshy/mess_tex.png $SP "${K:-20,105,178,235,360,516}"
L="${N:-oddech,atak prawą,atak lewą,trafienie,krok,śmierć}"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
