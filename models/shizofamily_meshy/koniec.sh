# bash koniec.sh SCRATCH : SCRATCH/q_*.glb + SCRATCH/p_*.glb.w.json -> _z_cap.msh, tests, renders (SCRATCH/ff.png, fbk.png); K = frames, N = labels
set -e -o pipefail; SP=$1; T=../../tools; I=../models/shizofamily_meshy
bash $T/n.sh $I/zloz.js $SP/q_ $SP/p_ $SP/q_bron.glb _z.msh; bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
cd ../_test_anim; (bash $T/n.sh anim_wszystkie.js shizofamily.msh ../shizofamily_meshy/_z_cap.msh 2>/dev/null | cut -c1-230) & bash pozy.sh shizofamily ../shizofamily_meshy/schizo_wzor.png ../shizofamily_meshy/_z_cap.msh ../shizofamily_meshy/shizo_tex.png $SP "${K:-60,20,764,603,450,330}"
L="${N:-spoczynek,chód,strzykawka,karabin,gaz,śmierć}"
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/a.png $SP/b.png $SP/ff.png "$L" & powershell -NoProfile -ExecutionPolicy Bypass -File $SP/fin.ps1 $SP/c.png $SP/d.png $SP/fbk.png "$L" & wait
