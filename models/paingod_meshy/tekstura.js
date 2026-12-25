// node tekstura.js in.png out.png : tones down the tiny scale grain Meshy put on the skin; the mean color stays the same
const fs=require('fs'),SL=require('../../tools/spr_lib.js'),src=fs.readFileSync('../../tools/g17tex.js','utf8'),readPng=new Function('require',src.slice(0,src.indexOf('// ---------- commands')).replace("'use strict';",'')+';return readPng;')(require);
const[i,o]=process.argv.slice(2),KEEP=.4,SIG=1.8,m=readPng(i),{w,h}=m,d=Buffer.from(m.rgb),R=6,k=Array.from({length:2*R+1},(_,q)=>Math.exp(-((q-R)**2)/(2*SIG*SIG))),s=k.reduce((a,b)=>a+b),t=new Float32Array(w*h*3),b=new Float32Array(w*h*3);
for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){let a=0;for(let q=-R;q<=R;q++)a+=d[(y*w+Math.max(0,Math.min(w-1,x+q)))*3+c]*k[q+R];t[(y*w+x)*3+c]=a/s;}
for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){let a=0;for(let q=-R;q<=R;q++)a+=t[(Math.max(0,Math.min(h-1,y+q))*w+x)*3+c]*k[q+R];b[(y*w+x)*3+c]=a/s;}
for(let p=0;p<w*h*3;p++)d[p]=Math.max(0,Math.min(255,Math.round(b[p]+KEEP*(d[p]-b[p]))));fs.writeFileSync(o,SL.png({w,h,rgb:d,a:Buffer.alloc(w*h,255)}));
