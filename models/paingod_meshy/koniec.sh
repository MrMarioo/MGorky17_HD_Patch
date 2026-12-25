# bash koniec.sh SCRATCH : _p.msh + posed legs -> _z_cap.msh, tests, renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/paingod_meshy
bash $T/n.sh $I/zloz.js _p.msh $SP/_pdp $SP/_pd_wagi.json _z.msh; bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_wszystkie.js paingod.msh ../paingod_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh paingod ../../textures/out_all/paingod.png ../paingod_meshy/_z_cap.msh ../paingod_meshy/paingod_tex.png $SP "${K:-140,200,227,285,110,350}"
L="${N:-spoczynek,lot,atak 1,atak 2,trafienie,śmierć}"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
