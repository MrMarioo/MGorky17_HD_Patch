// arkusze z ChatGPT (nowe_png) + orig/*.spr -> nowe_spr/*.spr, plansze plansza_*.png, ../warianty/sprite_nowe.dat
'use strict';const fs=require('fs'),zlib=require('zlib'),L=require('../tools/spr_lib.js');
function readPng(f){const b=fs.readFileSync(f);let p=8,w,h,ch,id=[];while(p<b.length){const n=b.readUInt32BE(p),t=b.toString('latin1',p+4,p+8),d=b.subarray(p+8,p+8+n);if(t==='IHDR'){w=d.readUInt32BE(0);h=d.readUInt32BE(4);ch=d[9]===6?4:3;}else if(t==='IDAT')id.push(d);p+=12+n;}const r=zlib.inflateSync(Buffer.concat(id)),s=w*ch,o=Buffer.alloc(s*h);for(let y=0;y<h;y++){const ft=r[y*(s+1)];for(let x=0;x<s;x++){const a=x>=ch?o[y*s+x-ch]:0,u=y?o[(y-1)*s+x]:0,c=x>=ch&&y?o[(y-1)*s+x-ch]:0;let v=r[y*(s+1)+1+x];if(ft===1)v+=a;else if(ft===2)v+=u;else if(ft===3)v+=(a+u)>>1;else if(ft===4){const q=a+u-c,pa=Math.abs(q-a),pb=Math.abs(q-u),pc=Math.abs(q-c);v+=pa<=pb&&pa<=pc?a:pb<=pc?u:c;}o[y*s+x]=v;}}return{w,h,ch,d:o};}
// obraz: {w,h,p:Float32 RGBA premultiplied 0..1}
const ss=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};
// bron: roz usuwany wszedzie (szczeliny, przeswity), kolor brzegu brany z wnetrza przedmiotu
function odroz(p,w,h){for(let i=0;i<w*h;i++){const o=i*4,k=Math.min(p[o],p[o+2])-p[o+1];if(p[o+3]&&k>0){p[o]-=k;p[o+2]-=k;}}
 const D=new Uint8Array(w*h).fill(99);let q=[];for(let i=0;i<w*h;i++)if(p[i*4+3]<.5){D[i]=0;q.push(i);}for(let d=1;d<=9;d++){const n=[];for(const i of q){const x=i%w,y=i/w|0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+a,Y=y+b;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X;if(D[j]===99){D[j]=d;n.push(j);}}}q=n;}
 const P=new Float32Array(p);for(let i=0;i<w*h;i++){if(D[i]<1||D[i]>4)continue;const x=i%w,y=i/w|0,c=[0,0,0];for(let a=-6;a<=6;a++)for(let b=-6;b<=6;b++){const X=x+a,Y=y+b;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X;if(D[j]<5||D[j]===0)continue;for(let k=0;k<3;k++)c[k]+=P[j*4+k];}
  const o=i*4,L=(P[o]+P[o+1]+P[o+2])/3,s=(c[0]+c[1]+c[2])/3;const r=s>.05?c.map(v=>v/s):[1,1,1];if(P[o+2]<P[o+1]-.025*p[o+3]||P[o]<=P[o+1])continue;const e=[0,1,2].map(k=>Math.min(1.25,Math.max(.8,r[k])));for(let k=0;k<3;k++)p[o+k]=Math.min(p[o+3],L*e[k]);}}
function cell(S,x0,y0,x1,y1,czysc){const w=x1-x0,h=y1-y0,p=new Float32Array(w*h*4);
 // tlo = magenta polaczona z brzegiem albo prawie czysta (przeswity)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=((y+y0)*S.w+x+x0)*S.ch;let r=S.d[i]/255,g=S.d[i+1]/255,b=S.d[i+2]/255;const m=Math.min(r,b)-g; // ile magenty
   let bg=Math.abs(r-b)<.35?ss(.35,.92,m):0;const a=1-bg;if(a<.02)continue;
   if(bg>0){r=(r-bg)/a;g=g/a;b=(b-bg)/a;const k=Math.min(r,b)-g;if(k>.08){r-=k-.08;b-=k-.08;}}
   const o=(y*w+x)*4;p[o]=Math.min(1,Math.max(0,r))*a;p[o+1]=Math.min(1,Math.max(0,g))*a;p[o+2]=Math.min(1,Math.max(0,b))*a;p[o+3]=a;}
 // strefa przy tle: usun rozowy nalot i zetnij 1 piksel obwodki
 {const D=new Uint8Array(w*h).fill(255);let q=[];for(let i=0;i<w*h;i++)if(p[i*4+3]<.5){D[i]=0;q.push(i);}const Z=S.w<1500?9:6;for(let d=1;d<=Z;d++){const nq=[];for(const i of q){const x=i%w,y=i/w|0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X;if(D[j]===255){D[j]=d;nq.push(j);}}}q=nq;}
 for(let i=0;i<w*h;i++)if(D[i]<=Z){const o=i*4;if(D[i]<=1){p[o]=p[o+1]=p[o+2]=p[o+3]=0;continue;}const k=Math.min(p[o],p[o+2])-p[o+1];if(k>0){const f=D[i]<=Z-2?1:.5;p[o]-=k*f;p[o+2]-=k*f;}}}
 if(czysc)odroz(p,w,h);
 // usun drobinki: najwieksze skladowe
 const lab=new Int32Array(w*h),sz=[0];for(let i=0;i<w*h;i++){if(lab[i]||p[i*4+3]<.5)continue;const k=sz.length;sz.push(0);const st=[i];lab[i]=k;while(st.length){const q=st.pop();sz[k]++;const x=q%w,y=q/w|0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X;if(!lab[j]&&p[j*4+3]>=.5){lab[j]=k;st.push(j);}}}}
 const mx=Math.max(...sz);for(let i=0;i<w*h;i++)if(lab[i]&&sz[lab[i]]<Math.min(60,mx*.01))p.fill(0,i*4,i*4+4);
 return{w,h,p,skl:sz.filter(s=>s>=60).length};}
const bbox=(I,t=.5)=>{let a=1e9,b=1e9,c=-1,d=-1;for(let y=0;y<I.h;y++)for(let x=0;x<I.w;x++)if(I.p[(y*I.w+x)*4+3]>=t){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x+1);d=Math.max(d,y+1);}return[a,b,c,d];};
const fromFrame=f=>{const m=L.img(f),p=new Float32Array(m.w*m.h*4);for(let i=0;i<m.w*m.h;i++)if(m.a[i]){for(let k=0;k<3;k++)p[i*4+k]=m.rgb[i*3+k]/255;p[i*4+3]=1;}return{w:m.w,h:m.h,p};};
// probkowanie obszarowe: piksel (x,y) wyjscia -> prostokat zrodla
function warp(I,W,H,sx,sy,ox,oy){const o=new Float32Array(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let X0=x*sx+ox,X1=(x+1)*sx+ox,Y0=y*sy+oy,Y1=(y+1)*sy+oy;if(sx<1){const c=(X0+X1)/2;X0=c-.5;X1=c+.5;}if(sy<1){const c=(Y0+Y1)/2;Y0=c-.5;Y1=c+.5;}const ar=(X1-X0)*(Y1-Y0),q=[0,0,0,0];for(let v=Math.max(0,Math.floor(Y0));v<Math.min(I.h,Y1);v++){const wy=Math.min(v+1,Y1)-Math.max(v,Y0);for(let u=Math.max(0,Math.floor(X0));u<Math.min(I.w,X1);u++){const w=wy*(Math.min(u+1,X1)-Math.max(u,X0)),i=(v*I.w+u)*4;for(let k=0;k<4;k++)q[k]+=I.p[i+k]*w;}}for(let k=0;k<4;k++)o[(y*W+x)*4+k]=q[k]/ar;}return{w:W,h:H,p:o};}
// lekkie wyostrzenie po zmniejszeniu
function sharp(I,s){const o=new Float32Array(I.p),w=I.w,h=I.h;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,A=I.p[i+3];if(A<.5)continue;for(let k=0;k<3;k++){let t=0,n=0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const j=(Y*w+X)*4;if(I.p[j+3]<.5)continue;t+=I.p[j+k]/I.p[j+3];n++;}const c=I.p[i+k]/A;if(n)o[i+k]=Math.min(1,Math.max(0,c+s*(c-t/n)))*A;}}return{w,h,p:o};}
const toM=I=>{const n=I.w*I.h,rgb=Buffer.alloc(n*3),a=Buffer.alloc(n);for(let i=0;i<n;i++){const A=I.p[i*4+3];a[i]=A>=.5?255:0;if(A>=.5)for(let k=0;k<3;k++)rgb[i*3+k]=Math.round(Math.min(1,I.p[i*4+k]/A)*255);}return{w:I.w,h:I.h,rgb,a};};
// dopasowanie: klatka 0 oryginalu -> klatka k oryginalu (skala, przesuniecie)
const lum=(I,i)=>(I.p[i]+I.p[i+1]+I.p[i+2])/3+.6*(I.p[i+3]>=.5);
function err(A,B,s,ox,oy){const q=warp(A,B.w,B.h,s,s,ox,oy);let sa=0,sb=0,aa=0,bb=0,ab=0,n=B.w*B.h;for(let i=0;i<n;i++){const a=lum(q,i*4),b=lum(B,i*4);sa+=a;sb+=b;aa+=a*a;bb+=b*b;ab+=a*b;}return(ab-sa*sb/n)/Math.sqrt((aa-sa*sa/n)*(bb-sb*sb/n)+1e-9);}
function reg(A,B){let best=[-2];for(let s=.8;s<=3.6;s*=1.06)for(let ox=-10;ox<=A.w-B.w*s+10;ox+=3)for(let oy=-10;oy<=A.h-B.h*s+10;oy+=3){const e=err(A,B,s,ox,oy);if(e>best[0])best=[e,s,ox,oy];}let st=[.04,1.5,1.5];for(let r=0;r<7;r++){let imp=true;while(imp){imp=false;for(const[a,b,c]of[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){const s=best[1]*(1+a*st[0]),ox=best[2]+b*st[1]-(s-best[1])*B.w/2,oy=best[3]+c*st[2]-(s-best[1])*B.h/2,e=err(A,B,s,ox,oy);if(e>best[0]+1e-6){best=[e,s,ox,oy];imp=true;}}}st=st.map(x=>x/2);}return best;}
// macierz koloru 3x4 (najmniejsze kwadraty z regularyzacja)
function colfit(A,B){const n=4,M=Array.from({length:n},()=>Array(n).fill(0)),R=Array.from({length:n},()=>[0,0,0]);let c=0;for(let i=0;i<A.w*A.h;i++){if(A.p[i*4+3]<.95||B.p[i*4+3]<.5)continue;c++;const v=[A.p[i*4],A.p[i*4+1],A.p[i*4+2],1];for(let a=0;a<4;a++){for(let b=0;b<4;b++)M[a][b]+=v[a]*v[b];for(let k=0;k<3;k++)R[a][k]+=v[a]*B.p[i*4+k];}}const l=c*.0008;for(let a=0;a<3;a++){M[a][a]+=l;R[a][a]+=l;}M[3][3]+=c*.05;for(let i=0;i<4;i++){const d=M[i][i];for(let j=i;j<4;j++)M[i][j]/=d;for(let k=0;k<3;k++)R[i][k]/=d;for(let r=0;r<4;r++)if(r!==i){const f=M[r][i];for(let j=i;j<4;j++)M[r][j]-=f*M[i][j];for(let k=0;k<3;k++)R[r][k]-=f*R[i][k];}}return R;}
const recol=(I,R)=>{const p=new Float32Array(I.p);for(let i=0;i<I.w*I.h;i++){const a=I.p[i*4+3];if(!a)continue;for(let k=0;k<3;k++)p[i*4+k]=Math.min(a,Math.max(0,I.p[i*4]*R[0][k]+I.p[i*4+1]*R[1][k]+I.p[i*4+2]*R[2][k]+a*R[3][k]));}return{w:I.w,h:I.h,p};};
if(process.argv[2]==='reg'){const[a,b]=process.argv[3].split('/').map(Number),names=fs.readFileSync('arkusze.csv','utf8').trim().split(/\r?\n/).slice(1).map(l=>l.split(',')[2].replace(/"/g,'')),R={};names.forEach((n,i)=>{if(i%b!==a)return;const O=L.read(fs.readFileSync('orig/icons__'+n+'.spr')).fr.map(fromFrame);R[n]=O.slice(1).map(o=>reg(O[0],o));});fs.writeFileSync('_reg_'+a+'.json',JSON.stringify(R));process.exit();}
const REG=Object.assign({},...fs.readdirSync('.').filter(f=>/^_reg_\d+\.json$/.test(f)).map(f=>JSON.parse(fs.readFileSync(f))));
fs.mkdirSync('nowe_spr',{recursive:true});
const rows=fs.readFileSync('arkusze.csv','utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/).slice(1).map(l=>l.split(',').map(s=>s.replace(/"/g,'')));
const sheets={},plan=[];
for(const[ark,pole,name]of rows){const base=ark.replace('.png','');const S=sheets[base]??=readPng('nowe_png/'+base+'.png');const por=base.startsWith('portrety'),C=por?3:4,Rw=por?2:3,k=pole-1,cx=k%C,cy=k/C|0;
 const cw=S.w/C,ch=S.h/Rw,I=cell(S,Math.round(cx*cw),Math.round(cy*ch),Math.round((cx+1)*cw)+(name==='zarcie'?60:0),Math.round((cy+1)*ch),base.startsWith("bron")&&!["shocker","truncheon","medusashort","medusalong","blaster","fist"].includes(name)),nb=bbox(I);
 const spr=L.read(fs.readFileSync('orig/icons__'+name+'.spr')),O=spr.fr.map(fromFrame),W=[];let info='';
 const edge=nb[0]<=1||nb[1]<=1||nb[2]>=I.w-1||nb[3]>=I.h-1;
 // polozenie nowego w klatce 0
 const ob=name==='nato oficer'?[0,4,86,90]:bbox(O[0]);let s,ox,oy;const nw=nb[2]-nb[0],nh=nb[3]-nb[1],ow=ob[2]-ob[0],oh=ob[3]-ob[1];
 let sx,sy;if(por&&ow>=80){sx=nw/ow;sy=sx;ox=nb[0]-ob[0]*sx;oy=nb[3]-O[0].h*sy;if(nb[1]-oy<0){}}else{sx=sy=Math.max(nw/ow,nh/oh);ox=(nb[0]+nb[2])/2-(ob[0]+ob[2])/2*sx;oy=por?nb[3]-O[0].h*sy:(nb[1]+nb[3])/2-(ob[1]+ob[3])/2*sy;}
 if(por&&(nb[1]-oy)/sy<0){const f=(nb[3]-nb[1])/O[0].h;info+=` skala_y ${(f/sy).toFixed(2)}`;sy=f;oy=nb[1];}
 spr.fr.forEach((f,i)=>{let T;if(i===0){T=sharp(warp(I,f.w,f.h,sx,sy,ox,oy),.25);}
  else{const r=REG[name][i-1];info+=` k${i}:${r[0].toFixed(2)}`;
   if(r[0]>(por?.6:.75)&&name!=='knife_throwing'){const q=warp(I,f.w,f.h,sx*r[1],sy*r[1],ox+r[2]*sx,por?Math.min(oy+r[3]*sy,nb[3]-f.h*sy*r[1]):oy+r[3]*sy);T=q;if(por&&i===3)T=recol(q,[[.3,.3,.3],[.55,.55,.55],[.15,.15,.15],[0,0,0]]);}
   else{const b=bbox(O[i]),z=Math.max(nw/(b[2]-b[0]),nh/(b[3]-b[1]));T=warp(I,f.w,f.h,z,z,(nb[0]+nb[2])/2-(b[0]+b[2])/2*z,(nb[1]+nb[3])/2-(b[1]+b[3])/2*z);info+='(wg ramki)';}
   T=sharp(T,.35);}
  W.push(toM(T));});
 const ns={u4:spr.u4,fr:W.map(m=>L.frame(m,false))},buf=L.write(ns),chk=L.read(buf);if(chk.fr.some((f,i)=>f.w!==spr.fr[i].w||f.h!==spr.fr[i].h))throw Error('rozmiar');fs.writeFileSync('nowe_spr/icons__'+name+'.spr',buf);
 plan.push({g:por?'portrety':base.startsWith('bron')?'bron':'przedmioty',name,o:spr.fr.map(L.img),n:chk.fr.map(L.img)});
 console.log(name.padEnd(24),`kawalki ${I.skl}`,edge?'DOTYKA BRZEGU POLA':'',info);}
// archiwum
const src=fs.readFileSync('D:/Steam/steamapps/common/Gorky 17/dat/common/sprite.dat'),n=src.readUInt32LE(0),hd=Buffer.from(src.subarray(0,src.readUInt32LE(32))),parts=[];let pos=hd.length,cnt=0;const map={};
for(let i=0;i<n;i++){const o=32+i*128,a=src.readUInt32LE(o),l=src.readUInt32LE(o+4),nm=src.toString('latin1',o+16,o+128).replace(/\0.*$/s,'');let d=src.subarray(a,a+l);const f='nowe_spr/'+nm.replace(/\\/g,'__');if(nm&&fs.existsSync(f)){d=fs.readFileSync(f);cnt++;}hd.writeUInt32LE(pos,o);hd.writeUInt32LE(d.length,o+4);const pad=(32-d.length%32)%32;parts.push(d,Buffer.alloc(pad));pos+=d.length+pad;}
const out=Buffer.concat([hd,...parts]);fs.writeFileSync('../warianty/sprite_nowe.dat',out);
// weryfikacja: reszta wpisow bez zmian
let bad=0;for(let i=0;i<n;i++){const o=32+i*128,nm=out.toString('latin1',o+16,o+128).replace(/\0.*$/s,''),d=out.subarray(out.readUInt32LE(o),out.readUInt32LE(o)+out.readUInt32LE(o+4)),e=src.subarray(src.readUInt32LE(o),src.readUInt32LE(o)+src.readUInt32LE(o+4)),f='nowe_spr/'+nm.replace(/\\/g,'__');const w=nm&&fs.existsSync(f)?fs.readFileSync(f):e;if(!d.equals(w))bad++;}
console.log('podmienione',cnt,'z',plan.length,'bledy',bad,'rozmiar',out.length);
// plansze x2
function board(g,file,cols,Z,fr){const P=plan.filter(p=>p.g===g),cw=Math.max(...P.map(p=>p.o[0].w))*Z+16,chh=Math.max(...P.map(p=>p.o[0].h))*Z+8,Rr=Math.ceil(P.length/cols),W=cols*cw,H=Rr*(chh*2+14),b={w:W,h:H,rgb:Buffer.alloc(W*H*3,42),a:Buffer.alloc(W*H,255)};const put=(m,X,Y)=>{for(let y=0;y<m.h*Z;y++)for(let x=0;x<m.w*Z;x++){const i=(y/Z|0)*m.w+(x/Z|0);if(!m.a[i])continue;m.rgb.copy(b.rgb,((Y+y)*W+X+x)*3,i*3,i*3+3);}};P.forEach((p,i)=>{const X=(i%cols)*cw+8,Y=(i/cols|0)*(chh*2+14);put(p.o[0],X,Y+4);put(p.n[0],X,Y+chh+4);});for(let r=1;r<Rr;r++)b.rgb.fill(150,(r*(chh*2+14)-6)*W*3,(r*(chh*2+14)-4)*W*3);fs.writeFileSync(file,L.png(b));}
board('portrety','plansza_portrety.png',9,2);board('bron','plansza_bron.png',8,1);board('przedmioty','plansza_przedmioty.png',8,1);
{const P=plan.filter(p=>p.o.length===4),Z=3,W=P.length*2*0+4*2*100*Z/2+0,cw=95*Z;const b={w:cw*8,h:Math.ceil(P.length/2)*95*Z*1,a:null};b.h=P.length*0+Math.ceil(P.length/1)*92*2;b.w=8*92*2;b.rgb=Buffer.alloc(b.w*b.h*3,42);b.a=Buffer.alloc(b.w*b.h,255);P.forEach((p,r)=>[...p.o,...p.n].forEach((m,c)=>{for(let y=0;y<m.h*2;y++)for(let x=0;x<m.w*2;x++){const i=(y>>1)*m.w+(x>>1);if(m.a[i])m.rgb.copy(b.rgb,((r*184+y)*b.w+c*184+x)*3,i*3,i*3+3);}}));fs.writeFileSync('plansza_klatki.png',L.png(b));}
