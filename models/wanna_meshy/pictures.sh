#!/bin/bash
# bash pictures.sh SCRATCH : wanna_przed_po_AB.png (before and after) and wanna_zblizenia.png (close-ups of A and B)
set -e -o pipefail
cd "$(dirname "$0")"
SP=$(cygpath -m "$1")
N="bash ../../tools/n.sh"
D=../models/wanna_meshy
# logical processors 6 and 7 of this computer calculate wrongly, 4294967103 = FFFFFF3F
powershell -NoProfile -Command "(Get-Process -Id $(cat /proc/$$/winpid)).ProcessorAffinity = [IntPtr]4294967103"
A="_z_cap.msh wanna_tex.png"
B="_z_cap.msh wanna_tex_B.png"
$N $D/view.js "$SP/p1.png" 1000x750 "0.55,0.66,0.97,0.8,4.2,0;3.7,0.66,0.97,0.8,4.2,0" ../orig_all/wanna.msh ../../textures/out_all/wanna.png $A $B
$N $D/view.js "$SP/p2.png" 1000x560 "0,0.12,1.2,0.8,4,0;1.5708,0.12,1.2,0,3.8,0;0.75,0.5,2.3,16,7,8;0,1.5,1.1,0.8,10.5,0" $A $B
cap() { powershell -NoProfile -ExecutionPolicy Bypass -File captions.ps1 "$(cygpath -w "$SP/$1")" "$(cygpath -w "$PWD/$2")" $3; }
cap p1.png wanna_przed_po_AB.png compare
cap p2.png wanna_zblizenia.png details
