# close-ups of both hands at rest, original above, new below
SP=$1; cd ../_test_anim; export M=harvester
for k in 300 20; do node ../../tools/anim_obj.js ../orig/harvester.msh pliki/harvester.bfr $k anim/harvester_o$k.obj & node ../../tools/anim_obj.js ../harvester_meshy/_z_cap.msh pliki/harvester.bfr $k anim/harvester_n$k.obj & done; wait
TX=../../textures/out_all/harvester.png; H=../harvester_meshy/harv_tex.png
node ark.js $SP/d1.png $TX $H 300 0.3 0.1 55,3.8,16,5 & node ark.js $SP/d2.png $TX $H 300 1.8 0.2 55,3.8,16,5 & node ark.js $SP/d3.png $TX $H 300 0.0 0.1 55,-7,10,3 & node ark.js $SP/d4.png $TX $H 300 -1.2 0.2 55,-7,10,3 & wait
powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -AssemblyName System.Drawing;\$r=New-Object Drawing.Bitmap 2080,1040;\$g=[Drawing.Graphics]::FromImage(\$r);0..3|%{\$i=[Drawing.Image]::FromFile('$SP/d'+(\$_+1)+'.png');\$g.DrawImage(\$i,\$_*520,0,520,1040)};\$r.Save('$SP/dl.png')"
