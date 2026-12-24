# full rebuild: pose -> weights -> guard -> scythe -> animation test
T=../../tools; O=../orig/harvester.msh; SP=$1
bash krok.sh $SP
node $T/seg_guard.js _p.msh $O _g.msh poza.json _poza.glb.seg.json
node zloz.js _g.msh _k.msh _z.msh && node $T/msh_infl_cap.js _z.msh _z_cap.msh 60000
cd ../_test_anim; node ../../tools/anim_wszystkie.js harvester.msh ../harvester_meshy/_z_cap.msh
