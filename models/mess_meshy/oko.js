// node oko.js out.png : 512x512 eye, azimuthal projection of the front 110 degrees; colours measured on the original texture (iris 60,112,60, sclera 203,226,205), no painted highlights
const SL=require('../../tools/spr_lib.js'),W=512,d=Buffer.alloc(W*W*3);let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647,mix=(a,b,t)=>a.map((x,k)=>x+(b[k]-x)*t),st=(x,a,b)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const tab=Array.from({length:720},()=>rnd()),nz=(a,f)=>{const x=((a/(2*Math.PI)+1)*f)%f,i=Math.floor(x),t=x-i,s=t*t*(3-2*t);return tab[i%720]*(1-s)+tab[(i+1)%f%720]*s;};
const veins=Array.from({length:26},()=>({a:rnd()*6.283,k:(rnd()-.5)*.9,p:rnd()*6.28,w:.006+rnd()*.008,e:42+rnd()*22}));
for(let y=0;y<W;y++)for(let x=0;x<W;x++){const u=(x+.5)/W*2-1,v=(y+.5)/W*2-1,g=Math.hypot(u,v)*110,a=Math.atan2(v,u);let c=mix([203,220,200],[150,140,112],st(g,48,105));
 for(const q of veins){if(g<q.e)continue;const t=(g-q.e)/60,b=q.a+q.k*t*.5+Math.sin(t*9+q.p)*.05;let e=Math.abs(((a-b+9.4248)%6.2832)-3.1416);const f=1-st(e,q.w*(.4+t),q.w*(1.3+2*t));c=mix(c,[128,46,36],f*.55*Math.min(1,t*3));}
 if(g<41){const f=.55*nz(a,90)+.3*nz(a+g*.01,170)+.15*nz(a,300),R=33+2*nz(a+1,24);let e=mix([38,84,40],[104,158,88],Math.max(0,f*1.5-.35));e=mix(e,[92,120,52],(1-st(g,15,23))*.6);e=mix(e,[16,34,18],st(g,R-9,R));c=mix(e,c,st(g,R,R+4));}
 c=mix([7,10,7],c,st(g,12.5+1.2*nz(a+2,16),15.5));const o=(y*W+x)*3;for(let k=0;k<3;k++)d[o+k]=Math.max(0,Math.min(255,c[k]+(rnd()-.5)*4));}
require("fs").writeFileSync(process.argv[2],SL.png({w:W,h:W,rgb:d,a:Buffer.alloc(W*W,255)}));
