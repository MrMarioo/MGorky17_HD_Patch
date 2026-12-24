# bash otwor.sh SCRATCH : _b_cap.msh + 4096 texture -> _c_cap.msh + pup_tex2.png (hole in the shooting limb), then renders SCRATCH/otw.png
set -e -o pipefail; SP=$1; T=../../tools; W=$(pwd -W)
bash $T/n.sh uv_shrink.js _b_cap.msh _s.msh 0.93
powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -AssemblyName System.Drawing;\$i=[Drawing.Image]::FromFile('$SP/23_puppet.jpg');\$n=[int][Math]::Round(2048*0.93);\$r=New-Object Drawing.Bitmap 2048,2048,([Drawing.Imaging.PixelFormat]::Format24bppRgb);\$g=[Drawing.Graphics]::FromImage(\$r);\$g.InterpolationMode='HighQualityBicubic';\$g.PixelOffsetMode='HighQuality';\$g.DrawImage(\$i,0,0,\$n,\$n);\$r.Save('$W/_s.png')"
bash $T/n.sh msh_otwor.js _s.msh _s.png _c.msh pup_tex2.png otwor.json
bash $T/n.sh msh_infl_cap.js _c.msh _c_cap.msh 60000
cd ../_test_anim; export M=puppet
node -e 'const fs=require("fs"),A=require("../../tools/anim_lib.js");const q=A.load("../puppet_meshy/_c_cap.msh")[0];fs.writeFileSync("anim/puppet_n9000.obj",q.verts.map(v=>"v "+v.p.join(" ")).join("\n")+"\n"+q.verts.map(v=>"vt "+v.uv[0]+" "+(1-v.uv[1])).join("\n")+"\n"+q.faces.map(f=>"f "+f.map(i=>(i+1)+"/"+(i+1)).join(" ")).join("\n"));'
TX=../../textures/out_all/puppet2.png; H=../puppet_meshy/pup_tex2.png
node ark.js $SP/d1.png $TX $H 9000 0.09 -1.0 60,7.4,-23.5,12 & node ark.js $SP/d2.png $TX $H 9000 0.1 0.05 38,7,-20.5,10 & node ark.js $SP/d3.png $TX $H 9000 1.5 0.05 38,7,-20.5,10 & node ark.js $SP/d4.png $TX $H 9000 0.8 -0.35 45,7.2,-21.5,11 & wait
powershell -NoProfile -ExecutionPolicy Bypass -File $SP/zaz.ps1 $SP $SP/otw.png
