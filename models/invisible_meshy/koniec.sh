# bash koniec.sh SCRATCH : _g.msh -> smoothing, tests, renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools
if [ -n "$GL" ]; then bash $T/n.sh smooth_weights.js _g.msh _w.msh ../_test_anim/pliki/invisible.bfr $GL; else cp _g.msh _w.msh; fi
bash $T/n.sh msh_infl_cap.js _w.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_all.js invisible.msh ../invisible_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh invisible ../../textures/out_all/inv.png ../invisible_meshy/_z_cap.msh ../invisible_meshy/inv_tex.png $SP "${K:-1,7,61,124,187,376}"
L="${N:-chód,chód 2,atak,unik,trafienie,śmierć}"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
