#!/bin/bash
# bash install_model.sh NAME TEXTURE model.msh texture.png  - backup, pack, install and verify one model (run from its work folder)
N=$1; X=$2; R=/c/Users/Mario/Documents/gorky17_main_mod_folder; TN=$R/Gorky17_mod/tekstury_nowe; W=$R/Gorky17_mod/warianty; D="/d/Steam/steamapps/common/Gorky 17/mod/dat/common/other.dat"
tasklist | grep -qi gorky17 && { echo "GRA DZIALA"; exit 1; }
B=v1_przed; i=1; while [ -e $B ]; do i=$((i+1)); B=v${i}_przed; done; mkdir $B
cp $R/models/raw_all/gfx_3d/$N.msh $B/; [ -f $TN/$X.png ] && cp $TN/$X.png $B/ || echo "brak poprzedniej tekstury $X.png"
P=$W/other_US_2K_modele_przed_$N.dat; [ -e $P ] && P=$W/other_US_2K_modele_przed_${N}_$i.dat; cp $W/other_US_2K_modele.dat $P
cp $3 $R/models/raw_all/gfx_3d/$N.msh; cp $4 $TN/$X.png
powershell -NoProfile -ExecutionPolicy Bypass -File $R/textures/pack_all.ps1 -Set US_2K -Meshes -Install > /tmp/pack_$N.log 2>&1; echo "exit $?"
grep -iE "SKIP|$X.png" /tmp/pack_$N.log; tr -d '\r\n' < /tmp/pack_$N.log | grep -o "bledy weryfikacji *[0-9]*"
cmp $W/other_US_2K_modele.dat "$D" && echo "paczka w grze zgodna"
node -e 'const fs=require("fs");console.log("model w paczce:",fs.readFileSync(process.argv[1]).indexOf(fs.readFileSync(process.argv[2]))>0)' "$D" $3; echo "kopia: $B, $P"
