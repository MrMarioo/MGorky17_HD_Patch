# bash finish.sh SCRATCH : SCRATCH/ps_* -> _z_cap.msh, sister_tex.png and the stretching test of all animations
set -e -o pipefail
SP=${1:?scratch folder}; T=../../tools
rm -f _z.msh _z_cap.msh sister_tex.png
bash $T/n.sh ../models/sister_meshy/assemble.js $SP/ps_ _z.msh sister_tex.png
bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
cd ../_test_anim
bash $T/n.sh anim_all.js sister.msh ../sister_meshy/_z_cap.msh | cut -c1-230
