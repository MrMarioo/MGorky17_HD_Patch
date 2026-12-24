# bash koniec.sh SCRATCH : _g.msh -> wheels, revolvers -> tests and renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/cripple_meshy
bash $T/n.sh $I/zloz.js _g.msh _kolo.glb _rew.glb ../orig/cripple.msh _z.msh
bash $T/n.sh wagi_gladko.js _z.msh _w.msh ../_test_anim/pliki/cripple.bfr 0,25,26,33 0.5 4 60
bash $T/n.sh msh_infl_cap.js _w.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_wszystkie.js cripple.msh ../cripple_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh cripple ../../textures/out_all/cripple.png ../cripple_meshy/_z_cap.msh ../cripple_meshy/crip_tex2.png $SP "1,20,1050,880,560,440"
L="spoczynek,chód,atak 1,atak 2,atak 3,śmierć"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
