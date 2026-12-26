# bash calosc.sh SCRATCH : full rebuild from assets/1_monsters/40_thief_a.glb -> _z_cap.msh, thiefa_tex.png, thiefa_tex_ciemna.png and the checks in all animations
set -e -o pipefail
SP=${1:?scratch folder}; T=../../tools; G=../../assets/1_monsters/40_thief_a.glb
mkdir -p $SP
rm -f _z.msh _z_cap.msh thiefa_tex.png thiefa_tex_ciemna.png $SP/th_*
bash $T/n.sh glb2obj.js $G $SP/th_m.obj $SP/th_m.jpg > $SP/th_obj.txt
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w $SP/th_m.jpg)" "$(cygpath -w $SP/th_m.png)" 2048
bash $T/n.sh ../models/thiefa_meshy/texture.js $G $SP/th_m.png thiefa_tex.png thiefa_tex_ciemna.png
bash $T/n.sh ../models/thiefa_meshy/assemble.js $G _z.msh 14050
bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
bash $T/n.sh ../models/thiefa_meshy/measure.js _z_cap.msh
(cd ../_test_anim && bash $T/n.sh anim_all.js thiefa.msh ../thiefa_meshy/_z_cap.msh | cut -c1-230)
md5sum _z_cap.msh thiefa_tex.png thiefa_tex_ciemna.png
