// node tekstura.js in.png out.png : tones down the tiny scale grain (about 5 px) that Meshy put on the skin and gives the gray skin back the green of the original; bone ridges stay pale, hollows and the yellow belly get darker, nothing gets brighter than the source
const fs=require('fs'),SL=require('../../tools/spr_lib.js'),src=fs.readFileSync('../../tools/g17tex.js','utf8'),readPng=new Function('require',src.slice(0,src.indexOf('// ---------- commands')).replace("'use strict';",'')+';return readPng;')(require);
const[i,o]=process.argv.slice(2),KEEP=.3,SIG=2.6,m=readPng(i),{w,h}=m,d=Buffer.from(m.rgb),ch=3;
const R=8,k=Array.from({length:2*R+1},(_,q)=>Math.exp(-((q-R)**2)/(2*SIG*SIG))),s=k.reduce((a,b)=>a+b),t=new Float32Array(w*h*3),b=new Float32Array(w*h*3);
for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){let a=0;for(let q=-R;q<=R;q++)a+=d[(y*w+Math.max(0,Math.min(w-1,x+q)))*ch+c]*k[q+R];t[(y*w+x)*3+c]=a/s;}
for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){let a=0;for(let q=-R;q<=R;q++)a+=t[(Math.max(0,Math.min(h-1,y+q))*w+x)*3+c]*k[q+R];b[(y*w+x)*3+c]=a/s;}
const sm=(a,c,x)=>{x=Math.max(0,Math.min(1,(x-a)/(c-a)));return x*x*(3-2*x);},lum=(r,g,q)=>.3*r+.59*g+.11*q;
for(let p=0;p<w*h;p++){const B=[0,1,2].map(c=>b[p*3+c]),warm=(B[0]-B[2])/Math.max(20,B[0]),f=(1-sm(.28,.45,warm))*(1-.75*sm(70,125,lum(...B))),q=[0,1,2].map(c=>B[c]+KEEP*(d[p*ch+c]-B[c])),l=lum(...q),g=[q[0]*(1-.13*f),q[1]*(1+.02*f),q[2]*(1-.03*f)],z=Math.max(.35,Math.min(1,1+.22*(l-68)/Math.max(l,68)))*(1-.2*sm(.25,.4,warm)*sm(60,110,l))*l/Math.max(1,lum(...g));for(let c=0;c<3;c++)d[p*ch+c]=Math.max(0,Math.min(255,g[c]*z));}
fs.writeFileSync(o,SL.png({w,h,rgb:d,a:Buffer.alloc(w*h,255)}));
