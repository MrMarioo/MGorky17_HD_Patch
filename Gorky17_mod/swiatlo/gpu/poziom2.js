// node poziom2.js PLANSZA -> PLANSZA.g17l (G17L v2: jak poziom.js + f32 poziom ziemi po csx,csy). Kamera z .lev/.cfg planszy (kamera_lev.js).
// Plansze: lista P nizej (tlo png, ziemia, lampy w pikselach tla).
const fs=require('fs'),Zb=require('../zbf.js'),KL=require('../kamera_lev.js');
const s=fs.readFileSync(__dirname+'/../../tools/g17tex.js','utf8'),rd=new Function('require',s.slice(0,s.indexOf('// ---------- commands')).replace("'use strict';",'')+';return readPng;')(require);
const NAME=process.argv[2],P={
 '01__port_trabant':{lev:'dat_trabant',otocz:0.32,kier:0.15,zab:[66991,69226],bg:'tlo_trabant/o.png',   // brak .cfg tla: skala glebi z plaskiej ziemi i centerZ=-58 z .cm (tlo_trabant/dopasuj.js)
  lampy:(at,off,nd,ray)=>{const LO=[1,.72,.36],F=nd([-1,-.38,-.42]);   // latarnie i reflektory wg zaznaczen uzytkownika (tlo_trabant/zaznacz.png)
   const lat=(n,x,y)=>({n,p:ray(x,y,118),c:LO,m:9,r:720,s:2,d:nd([-.1,0,-1]),c0:.42,c1:.92,g:0});
   const h=(x,y)=>at(x,y,[0,0,0]).map((v,i)=>v+[-9,-3,2][i]);
   return [lat('latarnia lewa',10,10),lat('latarnia srodek',410,18),lat('latarnia prawa',1320,10),
    {n:'reflektor 1',p:h(650,218),c:[1,.52,.16],m:5,r:420,s:2,d:F,c0:.62,c1:.95,g:6},
    {n:'reflektor 2',p:h(734,246),c:[1,.52,.16],m:5,r:420,s:2,d:F,c0:.62,c1:.95,g:6},
    {n:'czerwone',p:ray(880,30,45).map((v,i)=>v+(i===0?-6:0)),c:[1,.10,.07],m:7,r:260,s:2,d:nd([-.18,0,-1]),c0:.72,c1:.95,g:3}];}},
 '01__port_bulldozer':{lev:'dat_bulldozer',otocz:0.32,zab:[58864,58357],   // glebia dopasowana do stop postaci z klatki gry (klatka_bd.bin), cfg zastepczy dawal stopy 15-30 nad podloga
 kier:0.15,bg:'tlo_bulldozer/o.png',   // brak .cfg tla: zastepczy tla/01__port_bulldozer.cfg (v=t, tl=1-backPlane), tak gra liczy glebie bez cfg (0x41d05b)
  lampy:(at,off,nd)=>{const dir=(a,b,dz)=>{const d=[b[0]-a[0],b[1]-a[1],0];d[2]=dz*Math.hypot(d[0],d[1]);return nd(d);};
   const R=at(625,40,off(0,420,0)),RT=at(420,330,[0,0,0]);          // reflektor spoza kadru, wysoko z prawej gory
   const sL=at(78,150,off(0,14,0)),sP=at(172,128,off(0,14,0)),ST=at(250,360,[0,0,0]);   // swiatla spychacza na kabinie, w dol i w prawo
   return [{n:'reflektor',p:R,c:[.62,.76,1],m:7,r:2400,s:5,cien:.4,d:dir(R,RT,-.55),c0:.80,c1:.97,g:0},
    {n:'spychacz L',p:sL,c:[1,.78,.48],m:7,r:1100,s:3,d:dir(sL,ST,-.18),c0:.70,c1:.95,g:5},
    {n:'spychacz P',p:sP,c:[1,.78,.48],m:7,r:1100,s:3,d:dir(sP,ST,-.18),c0:.70,c1:.95,g:5}];}},
 '01__port_heavy':{orto:1,oz:[-1200,600],otocz:0.3,cienblisko:.8,przygas:[430,338,446,440,.3],kier:0.15,bg:'tlo_heavy/o.png',   // rzut rownolegly (cfg 'bkg': rotxy -30 st., pochylenie 45 st.), 1 jednostka swiata = 1 piksel tla; .zbf = wysokosc nad ziemia (ziemia 60672, slup latarni: 135.8 na jednostke)
  lampy:(at,off,nd)=>{const dir=(a,b,dz)=>{const d=[b[0]-a[0],b[1]-a[1],0];d[2]=dz*Math.hypot(d[0],d[1]);return nd(d);};
   const LS=at(437,333,off(0,-28,22)),ZR=at(435,338,off(0,0,6)),LL=at(68,452,off(0,-10,16)),LT=at(215,505,[0,0,0]),G=at(380,30,off(0,520,0)),GT=at(380,230,[0,0,0]);
   return [{n:'latarnia',p:LS,c:[1,.80,.46],m:17,r:900,s:2,d:[0,0,-1],c0:.05,c1:.6,g:0},
    {n:'latarnia z lewej',p:LL,c:[1,.80,.46],m:16,r:900,s:2,d:dir(LL,LT,-.35),c0:.55,c1:.9,g:0},
    {n:'z gory',p:G,c:[.82,.88,1],m:.8,r:2000,s:8,cien:.6,d:dir(G,GT,-1.6),c0:.55,c1:.92,g:0},
    {n:'zarowka (sam blask)',p:ZR,c:[1,.86,.6],m:.01,r:4,s:1,g:4}];}},
 '01__port_truck':{kamera:'../kamera.js',   // kamera odczytana z pamieci gry, jak w poziom.js
  lev:'dat_truck',otocz:+(process.env.OT||1),kier:+(process.env.KI||.15),bg:'gemini/o_lata.png',
  lampy:(at,off,nd,ray)=>{const a=at(686,249,[0,0,0]),b=at(560,330,[0,0,0]),D=nd([b[0]-a[0],b[1]-a[1],-.30*Math.hypot(b[0]-a[0],b[1]-a[1])]);   // lampy wg zaznaczen uzytkownika (tlo_truck/zaznacz.png)
   const LO=[1,.72,.36],F=[1,.58,.20],LP=at(604,46,off(0,4,26)),na=(p,u,v)=>{const g=at(u,v,[0,0,0]);return nd(g.map((c,i)=>c-p[i]));},LT=ray(684,12,-46);
   return [{n:'barak przod',p:LP,c:LO,m:10,r:780,s:3,d:na(LP,530,185),c0:.25,c1:.85,g:6},
    {n:'barak tyl',p:LT,c:LO,m:8,r:720,s:3,d:na(LT,715,75),c0:.25,c1:.85,g:0},
    {n:'reflektor L',p:at(686,249,off(-7,3,12)),c:F,m:7,r:560,s:2,d:D,c0:.60,c1:.95,g:6},
    {n:'reflektor P',p:at(786,287,off(-7,3,12)),c:F,m:7,r:560,s:2,d:D,c0:.60,c1:.95,g:6}];}},
 '01__port_citadel':{lev:'dat_citadel',otocz:0.6,kier:0.15,podnies:6,bg:'tlo_citadel/o.png',
  lampy:(at,off,nd)=>[{n:'lampa nad drzwiami',p:at(567,50,off(0,-6,14)),c:[1,.74,.42],m:7,r:560,s:5,g:6}]}}[NAME];
const D=__dirname+'/../',q=Zb.load(D+'tla/'+NAME+'.zbf'),{w,h}=q,N=w*h,bg=rd(D+P.bg);
const ORTO=()=>{const R=[.866025,0,-.5, .353553,-.707107,.612372, .353553,.707107,.612372];   // wiersze w kolejnosci swiata (x,z,y): X = piksel x, Y = piksel y, Z = do kamery
 return {M:R,T:[0,0,0],S:1,za:5000,zb:1,SX:0,SY:0,zc:z=>(z-5000),proj:p=>{const a=[p[0],p[2],p[1]];return [0,1,2].map(i=>R[i*3]*a[0]+R[i*3+1]*a[1]+R[i*3+2]*a[2]);},
  unproj:(u,v,Z)=>{const a=[0,1,2].map(j=>R[j]*u+R[3+j]*v+R[6+j]*Z);return [a[0],a[2],a[1]];}};};
const K=P.kamera?Object.assign({},require(P.kamera),{S:.0057,za:242980.1,zb:244216.4,SX:0,SY:122}):P.orto?ORTO():KL(D+P.lev+'/'+NAME+'.lev',D+'tla/'+NAME+'.cfg',w,h);
if(P.orto){for(let i=0;i<N;i++){const d=q.z[i];if(!d)continue;const y=i/w|0,hh=(60672-d)/135.8;q.z[i]=0;q.zf=q.zf||new Float32Array(N);q.zf[i]=5000+y+1.41421*hh;}}if(P.zab){K.za=P.zab[0];K.zb=P.zab[1];K.zc=z=>(z-K.za)/K.zb;}
const U=P.orto?1.41421/135.8:1;let v=P.orto?q.zf:Float32Array.from(q.z),v0=v.slice();for(let it=0;it<60;it++){const o=new Float32Array(N);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!v0[i])continue;let a=v[i],n=1;const t=(X,Y)=>{if(X<0||Y<0||X>=w||Y>=h)return;const j=Y*w+X;if(!v0[j])return;const k=v[j];if(Math.abs(k-v[i])<352*U){a+=k;n++;}};const d=it%3+1;t(x-d,y);t(x+d,y);t(x,y-d);t(x,y+d);o[i]=Math.max(v0[i]-128*U,Math.min(v0[i]+128*U,a/n));}v=o;}
const lum=new Float32Array(N);for(let i=0;i<N;i++)lum[i]=.3*bg.rgb[i*3]+.59*bg.rgb[i*3+1]+.11*bg.rgb[i*3+2];let bl=lum.slice();for(let p=0;p<3;p++)for(const st of[1,w]){const o=new Float32Array(N),r=9;const n=st===1?w:h,m=st===1?h:w,ls=st===1?w:1;for(let l=0;l<m;l++){let t=0;for(let i=-r;i<=r;i++)t+=bl[l*ls+Math.max(0,Math.min(n-1,i))*st];for(let i=0;i<n;i++){o[l*ls+i*st]=t/(2*r+1);t+=bl[l*ls+Math.min(n-1,i+r+1)*st]-bl[l*ls+Math.max(0,i-r)*st];}}bl=o;}
const gain=Buffer.alloc(N);for(let i=0;i<N;i++)gain[i]=Math.round(64*Math.max(.45,Math.min(2.6,66/(bl[i]+17))));
if(P.przygas){const[a,b,c,d,k]=P.przygas;for(let y=b;y<d;y++)for(let x=a;x<c;x++){const i=y*w+x;if(K.unproj(x,y,K.zc(v[i]))[2]>40)gain[i]=Math.round(gain[i]*k);}}   // slup tuz pod zarowka: bez przepalenia
if(P.podnies){for(let i=0;i<N;i++){if(!v[i])continue;const x=i%w,y=i/w|0,z0=K.zc(v[i]),a=K.unproj(x,y,z0)[2],b=K.unproj(x,y,z0+1e-3)[2],dz=(b-a)/1e-3;v[i]=K.za+K.zb*(z0+P.podnies/dz);}}
// ziemia: najczestsza wysokosc (z) punktow tla
const hist={};for(let i=0;i<N;i+=7){if(!v[i])continue;const z=Math.round(K.unproj(i%w,(i/w|0),K.zc(v[i]))[2]);hist[z]=(hist[z]||0)+1;}const GZ=+Object.entries(hist).sort((a,b)=>b[1]-a[1])[0][0];
const at=(u,vv,o)=>{const p=K.unproj(u,vv,K.zc(v[vv*w+u]));return p.map((c,i)=>c+o[i]);};
const cam=(()=>{const a=K.unproj(w/2,h/2,-.8*K.zb/K.zb),b=K.unproj(w/2,h/2,-1);const d=a.map((c,i)=>c-b[i]),l=Math.hypot(...d);return d.map(c=>c/l);})();
const off=(u,up,toward)=>cam.map((c,i)=>c*toward+(i===2?up:0)+(i===0?u:0)),nd=a=>{const l=Math.hypot(...a);return a.map(c=>c/l);};
const ray=(u,vv,H)=>{const a=K.unproj(u,vv,-1),b=K.unproj(u,vv,-2),t=(H-a[2])/(b[2]-a[2]);return a.map((c,i)=>c+(b[i]-c)*t);};   // punkt na promieniu piksela na wysokosci H
const LS=P.lampy(at,off,nd,ray);
const V5=!!P.orto,hd=Buffer.alloc(4*4+4*15+8+12+(V5?16:0)),f32=(b,o,x)=>b.writeFloatLE(x,o);hd.write('G17L');hd.writeUInt32LE(V5?6:4,4);hd.writeUInt32LE(w,8);hd.writeUInt32LE(h,12);
let o=16;for(const x of[...K.M,...K.T,K.S,K.za,K.zb]){f32(hd,o,x);o+=4;}hd.writeInt32LE(Math.round(K.SX),o);hd.writeInt32LE(Math.round(K.SY),o+4);f32(hd,o+8,GZ);f32(hd,o+12,P.otocz||1);f32(hd,o+16,P.kier||1);if(V5){hd.writeInt32LE(1,o+20);f32(hd,o+24,P.oz?P.oz[0]:0);f32(hd,o+28,P.oz?P.oz[1]:0);f32(hd,o+32,P.cienblisko||0);}
const dep=Buffer.from(v.buffer);const lb=Buffer.alloc(4+LS.length*64);lb.writeUInt32LE(LS.length,0);LS.forEach((l,i)=>{const d=l.d||[0,0,0];[...l.p,...l.c,l.m,l.r,l.s,...d,l.c0||0,l.c1||0,l.g,l.cien||0].forEach((x,k)=>f32(lb,4+i*64+k*4,x));});
fs.writeFileSync(__dirname+'/'+NAME+'.g17l',Buffer.concat([hd,dep,gain,lb]));
for(const l of LS){const p=K.proj(l.p);console.log(l.n.padEnd(20),'swiat',l.p.map(c=>c.toFixed(0)).join(),'-> tlo',p[0].toFixed(0),p[1].toFixed(0));}
console.log('ziemia z',GZ,'kamera->scena',cam.map(c=>c.toFixed(2)).join(),'SX,SY',K.SX,K.SY);
