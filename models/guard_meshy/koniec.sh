# bash koniec.sh SCRATCH : _g.msh -> sword, smoothing, tests, renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/guard_meshy
bash $T/n.sh $I/szyja.js _g.msh _n.msh poza.json _poza.glb.seg.json
bash $T/n.sh $I/zloz.js _n.msh _miecz.glb ../orig/guard.msh _z.msh
if [ -n "$GL" ]; then bash $T/n.sh smooth_weights.js _z.msh _w.msh ../_test_anim/pliki/guard.bfr $GL; else cp _z.msh _w.msh; fi
bash $T/n.sh msh_infl_cap.js _w.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_all.js guard.msh ../guard_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh guard ../../textures/out_all/guard.png ../guard_meshy/_z_cap.msh ../guard_meshy/guard_tex.png $SP "${K:-20,680,535,835,440,804}"
L="spoczynek,chód,szczęki,miecz,oczy,śmierć"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
