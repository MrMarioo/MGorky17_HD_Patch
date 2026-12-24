# bash calosc.sh SCRATCH : pose -> weights -> guard -> animation test (body only)
set -e -o pipefail; T=../../tools; O=../orig/fatman.msh; A=../../assets/1_monsters; SP=$1
node poza.js; bash $T/n.sh glb_pose.js $A/23_fatman.glb _poza.glb poza.json | tail -2
bash $T/n.sh meshy2msh.js _poza.glb $O _p.msh --tris 15000 --rot 0 --lockrot --asis --normcheck --fity | grep -E "skala|fity|odleg"
bash $T/n.sh seg_guard.js _p.msh $O _g.msh poza.json _poza.glb.seg.json 20
bash $T/n.sh bone_map.js _g.msh _g.m.obj m_p.png "0;1,2;3,4,12;5,6,7;8,9,10;11;13,14,15,16;17,18,19,20;21,22,23,24;25,26,27,28;29,30,31,32;33,34,35,36;38;39" >/dev/null
bash $T/n.sh msh_infl_cap.js _g.msh _g_cap.msh 60000
bash $T/n.sh grid_view.js _g.m.obj m_p.png $SP/fp & (cd ../_test_anim; bash ../../tools/n.sh anim_wszystkie.js fatman.msh ../fatman_meshy/_g_cap.msh 2>/dev/null | cut -c1-230) & wait
bash $T/n.sh glb_pose.js $A/23_fatman_strzelba.glb _strz.glb strzelba.json --tris 3500 | tail -1
bash $T/n.sh ../models/fatman_meshy/zloz.js _g.msh _strz.glb _z.msh
bash $T/n.sh msh_infl_cap.js _z.msh _z_cap.msh 60000
bash koniec.sh $SP   # arms, gun, tests
