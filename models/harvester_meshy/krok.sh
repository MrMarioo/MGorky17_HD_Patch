T=../../tools; O=../orig/harvester.msh; A=../../assets/1_monsters; SP=$1
node $T/glb_pose.js $A/21_harvester.glb _poza.glb poza.json &&
node --max-old-space-size=4000 $T/meshy2msh.js _poza.glb $O _p.msh --tris 15000 --rot 0 --lockrot --normcheck --fity | grep -E "ICP|skala|odleg"
G="0,38;6,7,9,39,24,8;10,11;12,13,14,15,16,17,18,19,20,21,22,23;25,26;27,28,29,30,31,32,33,34,35,36,37;1;2;3;4;5"
node $T/bone_map.js _p.msh _p.m.obj m_p.png "$G" >/dev/null
node $T/obj_preview_tex.js $SP/h_p.png m_p.png _p.m.obj --grid6 --cams '0,0.05,0,0;1.5708,0.05,0,1;3.1416,0.05,0,2;0,1.3,1,0;-0.6,0.1,1,1;0.6,0.1,1,2' 
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/v.ps1 $SP/ho.png $SP/h_p.png $SP/hv.png
