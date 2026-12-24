set -e -o pipefail; T=../../tools; O=../orig/puppet.msh; A=../../assets/1_monsters; SP=$1
bash $T/n.sh glb_pose.js $A/22_puppet.glb _poza.glb poza.json
bash $T/n.sh meshy2msh.js _poza.glb $O _p.msh --tris 15000 --rot 0 --lockrot --asis --normcheck --fity | grep -E "ICP|skala|fity|odleg"
bash $T/n.sh seg_guard.js _p.msh $O _g.msh poza.json _poza.glb.seg.json 20
bash $T/n.sh bone_map.js _g.msh _g.m.obj m_p.png "6,7;18,19,20;0,1,2;3,4,5;8,9;10,11;12,13,14;15,16,17;21,22,23;24,25,26" >/dev/null
bash $T/n.sh msh_infl_cap.js _g.msh _g_cap.msh 60000
bash $T/n.sh grid_view.js _g.m.obj m_p.png $SP/pp & (cd ../_test_anim; node ../../tools/anim_wszystkie.js puppet.msh ../puppet_meshy/_g_cap.msh | cut -c1-230) & wait
