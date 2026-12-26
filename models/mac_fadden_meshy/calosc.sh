# bash calosc.sh SCRATCH [pictures] : whole build of mac_fadden from assets/1_monsters/44_mac_fadden.glb; run it with affinity FFFFFF3F
set -e -o pipefail
SP=$1; D=../models/mac_fadden_meshy
run() { bash ../../tools/n.sh "$@"; }
mkdir -p $SP
rm -f $SP/{m.obj,m_tex.jpg,m_tex.png,mm.glb,pose.json,ps.glb,ps.glb.w.json,qs.glb,_z_cap.msh,mf_tex.png,mf_tex_matched.png}
run glb2obj.js ../../assets/1_monsters/44_mac_fadden.glb $SP/m.obj $SP/m_tex.jpg
powershell -NoProfile -ExecutionPolicy Bypass -File jpg2png.ps1 $(cygpath -w $SP/m_tex.jpg) $(cygpath -w $SP/m_tex.png) 2048
run $D/mirror.js ../../assets/1_monsters/44_mac_fadden.glb $SP/mm.glb
run $D/pose.js $SP/pose.json
run glb_pose.js $SP/mm.glb $SP/ps.glb $SP/pose.json --tris 590000
run $D/simplify.js $SP/ps.glb $SP/qs.glb 25000 $SP/pose.json
run $D/assemble.js $SP/qs.glb $SP/ps.glb.w.json $SP/pose.json $SP/m_tex.png $SP/_z_cap.msh
run $D/texture.js $SP/ps.glb $SP/pose.json $SP/_z_cap.msh $SP/m_tex.png $SP/mf_tex.png $SP/mf_tex_matched.png
cp $SP/_z_cap.msh $SP/mf_tex.png $SP/mf_tex_matched.png .
md5sum _z_cap.msh mf_tex.png mf_tex_matched.png
if [ "$2" = pictures ]; then bash pictures.sh $SP; fi
