# bash calosc.sh SCRATCH : full rebuild from the two Meshy files; body, left and right block are posed and weighted separately
set -e -o pipefail; T=../../tools; O=../orig/jet_elmer.msh; A=../../assets/1_monsters; SP=$1; I=../models/jet_elmer_meshy
bash $T/n.sh $I/poza.js; bash $T/n.sh $I/ostrze.js $A/29_jet_elmer.glb $SP/_jc.glb; bash $T/n.sh ../models/fang_meshy/lustro.js $A/29_jet_elmer_blok.glb $SP/_jp.glb
czesc() { bash $T/n.sh glb_pose.js $1 _poza_$2.glb poza_$2.json > $SP/_log_$2.txt
 bash $T/n.sh meshy2msh.js _poza_$2.glb $O _p_$2.msh --main $3 --srcmain --tris $4 --rot 0 --lockrot --asis --normcheck | grep -E "skala|odleg|zapisano|norm" >> $SP/_log_$2.txt
 bash $T/n.sh seg_guard.js _p_$2.msh $O _g_$2.msh poza_$2.json _poza_$2.glb.seg.json 16 >> $SP/_log_$2.txt; }
czesc $SP/_jc.glb c 2 15000 & p=$!; czesc $A/29_jet_elmer_blok.glb l 0 3500 & q=$!; czesc $SP/_jp.glb p 1 3500; wait $p; wait $q
cat $SP/_log_c.txt $SP/_log_l.txt $SP/_log_p.txt
if [ -z "$BEZTEX" ]; then for n in ciala bloku; do bash $T/n.sh $I/ziarno.js jet_src_$n.png $SP/_t_$n.png & done; wait; powershell -NoProfile -ExecutionPolicy Bypass -File atlas.ps1 $SP/_t_ciala.png $SP/_t_bloku.png "$(cygpath -w $PWD/jet_tex.png)"; fi
bash koniec.sh $SP
