# bash koniec.sh SCRATCH : _g.msh -> smoothing, tests, renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools
bash $T/n.sh ../models/headnail_meshy/paszcza.js _g.msh _m.msh poza.json _poza.glb.seg.json plyty.json
if [ -n "$GL" ]; then bash $T/n.sh smooth_weights.js _m.msh _w.msh ../_test_anim/pliki/headnail.bfr $GL; else cp _m.msh _w.msh; fi
bash $T/n.sh msh_infl_cap.js _w.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_all.js headnail.msh ../headnail_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh headnail ../../textures/out_all/nails.png ../headnail_meshy/_z_cap.msh ../headnail_meshy/head_tex.png $SP "${K:-140,310,380,581,590,521}"
L="oddech,chód,atak rękami,gryzienie,zamykanie paszczy,śmierć"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
