# bash calosc.sh SCRATCH : full rebuild from assets/1_monsters/41_thief_b.glb -> _z_cap.msh, thiefb_tex.png (Meshy brightness), thiefb_tex_ciemna.png (brightness of the game texture)
set -e -o pipefail
SP=${1:?scratch folder}; T=../../tools; G=../../assets/1_monsters/41_thief_b.glb; O=../orig/thiefb.msh; I=../models/thiefb_meshy
rm -f _z.msh _z_cap.msh thiefb_tex.png thiefb_tex_ciemna.png $SP/ps.* $SP/qs.glb $SP/m.* $SP/w0.msh* $SP/w1.msh $SP/w2.msh $SP/mask.png $SP/check.msh $SP/log_*.txt
mkdir -p $SP
step() { local n=$1; shift; "$@" > $SP/log_$n.txt 2>&1 || { cat $SP/log_$n.txt; exit 1; }; }
step obj bash $T/n.sh glb2obj.js $G $SP/m.obj $SP/m.jpg
step png powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 "$(cygpath -w $SP/m.jpg)" "$(cygpath -w $SP/m.png)" 2048
node pose.js
step pose bash $T/n.sh glb_pose.js $G $SP/ps.glb pose.json --tris 150000
step simplify bash $T/n.sh $I/simplify.js $SP/ps.glb $SP/qs.glb 3900 850 9400
N=$(sed -n 's/^triangles //p' $SP/log_simplify.txt)
step weights bash $T/n.sh meshy2msh.js $SP/qs.glb $O $SP/w0.msh --tris $N --rot 0 --normcheck --asis --fity --main 4
step guard bash $T/n.sh seg_guard.js $SP/w0.msh $O $SP/w1.msh pose.json $SP/ps.glb.seg.json
step tex bash $T/n.sh $I/texture.js $SP/m.png $SP/m.obj $SP/w1.msh thiefb_tex.png thiefb_tex_ciemna.png $SP/mask.png
step smooth bash $T/n.sh smooth_weights.js $SP/w1.msh $SP/w2.msh ../_test_anim/pliki/thiefb.bfr 0,1,4,5,8,24,2,6 0.4 2.4 60
step rigid bash $T/n.sh $I/rigid.js $SP/w2.msh _z.msh $SP/mask.png $SP/check.msh
step cap bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
cat $SP/log_simplify.txt $SP/log_rigid.txt | tail -3
md5sum _z_cap.msh thiefb_tex.png thiefb_tex_ciemna.png
