# bash koniec.sh SCRATCH : _g.msh -> gun and strips, tests, renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/lucy_meshy
cp _g.msh _w.msh; if [ -f paszcza.js ]; then bash $T/n.sh $I/paszcza.js _g.msh _w.msh; fi
bash $T/n.sh $I/zloz.js _w.msh _bron.glb _listwa.glb ../orig/lucy.msh _z.msh
bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_wszystkie.js lucy.msh ../lucy_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh lucy ../lucy_meshy/lucy_wzor.png ../lucy_meshy/_z_cap.msh ../lucy_meshy/luc_tex.png $SP "${K:-20,499,600,700,815,950}"
L="${N:-spoczynek,ryk,strzał,chód,gryzienie,śmierć}"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
