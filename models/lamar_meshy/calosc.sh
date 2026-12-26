# bash calosc.sh SCRATCH : full rebuild from assets/1_monsters/46_lamar.glb -> _z_cap.msh, lamar_tex.png, lamar_tex_ciemna.png and the checks in all animations
set -e -o pipefail
SP=${1:?scratch folder}; T=../../tools; G=../../assets/1_monsters/46_lamar.glb
mkdir -p $SP
rm -f _z.msh _z_cap.msh lamar_tex.png lamar_tex_ciemna.png $SP/la_*
bash $T/n.sh glb2obj.js $G $SP/la_m.obj $SP/la_m.jpg > $SP/la_obj.txt
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w $SP/la_m.jpg)" "$(cygpath -w $SP/la_m.png)" 2048
bash $T/n.sh ../models/lamar_meshy/texture.js $G $SP/la_m.png lamar_tex.png lamar_tex_ciemna.png
bash $T/n.sh ../models/lamar_meshy/assemble.js $G $SP/la_m.png $SP/la_a.msh 25000
bash $T/n.sh ../models/lamar_meshy/shoulder.js $SP/la_a.msh _z.msh
bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
bash $T/n.sh ../models/lamar_meshy/measure.js _z_cap.msh
(cd ../_test_anim && bash $T/n.sh anim_all.js lamar.msh ../lamar_meshy/_z_cap.msh | cut -c1-230)
md5sum _z_cap.msh lamar_tex.png lamar_tex_ciemna.png
