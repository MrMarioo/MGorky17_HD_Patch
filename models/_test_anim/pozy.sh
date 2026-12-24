#!/bin/bash
# bash pozy.sh NAME ORIG_TEX new.msh new_tex.png OUT_DIR "k1,k2,k3,k4,k5,k6"  -> OUT_DIR/{a,b}.png front 3/4 and {c,d}.png back 3/4 (run in _test_anim)
N=$1; export M=$N; IFS=, read -ra K <<< "$6"
for k in "${K[@]}"; do node ../../tools/anim_obj.js ../orig/$N.msh pliki/$N.bfr $k anim/${N}_o$k.obj & node ../../tools/anim_obj.js $3 pliki/$N.bfr $k anim/${N}_n$k.obj & done; wait
A="${K[0]},${K[1]},${K[2]}"; B="${K[3]},${K[4]},${K[5]}"
node ark.js $5/a.png $2 $4 $A 0.5 0.15 & node ark.js $5/b.png $2 $4 $B 0.5 0.15 & node ark.js $5/c.png $2 $4 $A 3.7 0.3 & node ark.js $5/d.png $2 $4 $B 3.7 0.3 & wait
