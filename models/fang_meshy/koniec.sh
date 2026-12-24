# bash koniec.sh SCRATCH : armour weights smoothed, objects joined, tests and renders (SCRATCH/ff.png, fbk.png)
set -e -o pipefail; SP=$1; T=../../tools; I=../models/fang_meshy
bash $T/n.sh wagi_gladko.js _g_z.msh _w_z.msh ../_test_anim/pliki/fang.bfr 10,12,20,21,22,23,24,25,26,27,28,32,36 0.3 3 150
bash $T/n.sh $I/zloz.js _w_z.msh _g_c.msh _z.msh; bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
bash $T/n.sh $I/podglad.js _z_cap.msh $SP/pn.msh; bash $T/n.sh $I/podglad.js ../orig/fang.msh $SP/po.msh
cd ../_test_anim; export M=fang; (bash $T/n.sh anim_wszystkie.js fang.msh ../fang_meshy/_z_cap.msh 2>/dev/null | cut -c1-200) &
K="542,775,33,630,686,131"; for k in ${K//,/ }; do bash $T/n.sh anim_obj.js $SP/po.msh pliki/fang.bfr $k anim/fang_o$k.obj >/dev/null 2>&1 & bash $T/n.sh anim_obj.js $SP/pn.msh pliki/fang.bfr $k anim/fang_n$k.obj >/dev/null 2>&1 & done; wait
for q in "a 542,775,33 0.5 0.15" "b 630,686,131 0.5 0.15" "c 542,775,33 3.7 0.3" "d 630,686,131 3.7 0.3"; do set -- $q; node ark.js $SP/$1.png $SP/fo_t.png $SP/fn_t.png $2 $3 $4 & done; wait
L="oddech,chód,cios,strzał,unik,śmierć"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
