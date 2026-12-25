# bash koniec.sh SCRATCH : _g.msh + separate parts -> _z_cap.msh, tests, renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/revered_insect_meshy
bash $T/n.sh $I/zloz.js _g.msh $SP/_rip $SP/_rik.glb $SP/_rib.glb _z.msh; bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_wszystkie.js revered_insect.msh ../revered_insect_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh revered_insect ../../textures/out_all/reverend_insect3.png ../revered_insect_meshy/_z_cap.msh ../revered_insect_meshy/revered_tex.png $SP "${K:-305,45,480,570,215,150}"
L="${N:-oddech,atak,strzał,chód,grożenie,śmierć}"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
