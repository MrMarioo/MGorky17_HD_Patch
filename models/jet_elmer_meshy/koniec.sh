# bash koniec.sh SCRATCH : parts joined, tests, renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/jet_elmer_meshy
bash $T/n.sh smooth_weights.js _g_c.msh _w0_c.msh ../_test_anim/pliki/jet_elmer.bfr 0,1,2,5,6,9 0.3 3 150; bash $T/n.sh $I/piers.js _w0_c.msh _w_c.msh
bash $T/n.sh $I/zloz.js _w_c.msh _g_l.msh _g_p.msh _z.msh; bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_all.js jet_elmer.msh ../jet_elmer_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh jet_elmer ../../textures/out_all/jet_elmer.png ../jet_elmer_meshy/_z_cap.msh ../jet_elmer_meshy/jet_tex.png $SP "${K:-20,745,460,550,620,730}"
L="${N:-oddech,chód,atak długi,atak krótki,trafienie,śmierć}"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
