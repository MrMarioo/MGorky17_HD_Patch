# bash calosc.sh SCRATCH : full rebuild from assets/1_monsters/50_girl.glb -> _z_cap.msh, child_tex.png, child_tex_ciemna.png and the checks in all animations
set -e -o pipefail
SP=${1:?scratch folder}; T=../../tools; G=../../assets/1_monsters/50_girl.glb
mkdir -p $SP
rm -f _z.msh _z_cap.msh child_tex.png child_tex_ciemna.png $SP/gi_*
bash $T/n.sh glb2obj.js $G $SP/gi_m.obj $SP/gi_m.jpg > $SP/gi_obj.txt
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w $SP/gi_m.jpg)" "$(cygpath -w $SP/gi_m.png)" 2048
bash $T/n.sh ../models/girl_meshy/texture.js $G $SP/gi_m.png child_tex.png child_tex_ciemna.png
bash $T/n.sh ../models/girl_meshy/assemble.js $G $SP/gi_m.png _z.msh 15000
bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
bash $T/n.sh ../models/girl_meshy/measure.js _z_cap.msh
(cd ../_test_anim && bash $T/n.sh anim_all.js girl.msh ../girl_meshy/_z_cap.msh | cut -c1-230)
md5sum _z_cap.msh child_tex.png child_tex_ciemna.png
