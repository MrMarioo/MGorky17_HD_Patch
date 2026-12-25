# bash koniec.sh SCRATCH : weights finished, tests, renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/lilith_meshy
cp _g.msh _w.msh; if [ -f biodro.js ]; then bash $T/n.sh $I/biodro.js _g.msh _w.msh; fi
bash $T/n.sh msh_infl_cap.js _w.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_wszystkie.js lilith.msh ../lilith_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh lilith ../lilith_meshy/lilith_wzor.png ../lilith_meshy/_z_cap.msh ../lilith_meshy/lil_tex.png $SP "${K:-20,255,325,410,535,570}"
L="${N:-oddech,atak,trafienie,chód,śmierć,śmierć koniec}"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
