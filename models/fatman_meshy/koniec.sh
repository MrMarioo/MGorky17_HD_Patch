# bash koniec.sh SCRATCH : _g.msh -> arms -> gun -> tests and renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/fatman_meshy
bash $T/n.sh $I/rece.js _g.msh ../orig/fatman.msh fat_tex.png _h.msh fat_tex2.png
if [ -n "$2" ]; then bash $T/n.sh wagi_gladko.js _h.msh _h2.msh ../_test_anim/pliki/fatman.bfr $2 0.8 2.2 40; else cp _h.msh _h2.msh; fi
bash $T/n.sh $I/zloz.js _h2.msh _strz.glb _z.msh
bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_wszystkie.js fatman.msh ../fatman_meshy/_z_cap.msh 2>/dev/null | cut -c1-260) & bash pozy.sh fatman ../../textures/out_all/fatman4.png ../fatman_meshy/_z_cap.msh ../fatman_meshy/fat_tex2.png $SP "90,767,470,374,660,196"
L="spoczynek,chód,atak 1,atak 2,trafienie,śmierć"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
