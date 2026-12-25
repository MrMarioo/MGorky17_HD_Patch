# bash koniec.sh SCRATCH : _g.msh + posed horns -> _z_cap.msh, tests, renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/needle_meshy
bash $T/n.sh $I/zloz.js _g.msh $SP/_nrp _z.msh; bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_wszystkie.js needle.msh ../needle_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh needle ../../textures/out_all/neddle2.png ../needle_meshy/_z_cap.msh ../needle_meshy/needle_tex.png $SP "${K:-45,10,500,620,435,120}"
L="${N:-oddech,chód,atak 2,atak 1,trafienie,śmierć}"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
