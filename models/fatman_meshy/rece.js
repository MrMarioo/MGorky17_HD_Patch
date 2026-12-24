// node rece.js _g.msh orig.msh fat_tex.png out.msh out_tex.png
// Meshy fused the arms with the belly: flattens that relief into the belly and adds separate arms (Loop-subdivided original arms, skin from the new texture).
// Body UVs are still 0..1 here (zloz.js scales them by 0.75); arm UVs are stored pre-divided so they land in the free right column of the atlas.
'use strict';const BULGE=1.6;const fs=require('fs'),T='../../tools/',{readChunks,parseObject,writeObject}=require(T+'msh_smooth.js');const[bi,oi,ti,bo,to]=process.argv.slice(2);
const sl=fs.readFileSync(T+'obj_preview_tex.js','utf8'),{readPng,png}=new Function('require',sl.slice(sl.indexOf('const fs='),sl.indexOf('const OBJS'))+';return{readPng,png};')(require);
const load=f=>{const c=readChunks(fs.readFileSync(f)),at=c.findIndex(x=>x.type===4);return{c,at,o:parseObject(c[at].raw,c[at+1].raw,c[at+2].raw,c[at+3].raw)};},N=load(bi),O=load(oi).o,o=N.o;
const ARM=new Set([5,6,7,8,9,10]),HORN=38,wm=v=>new Map(v.w),sum=(m,S)=>{let s=0;for(const[b,x]of m)if(S.has(b))s+=x;return s;},dom=m=>[...m].reduce((a,e)=>e[1]>a[1]?e:a)[0];
const weld=(V,F)=>{const id=new Map(),P=[],W=[],w=V.map(v=>{const k=v.p.map(x=>x.toFixed(4)).join();if(!id.has(k)){id.set(k,P.length);P.push(v.p.slice());W.push(wm(v));}return id.get(k);}),E=P.map(()=>new Set());for(const f of F)for(let k=0;k<3;k++){E[w[f[k]]].add(w[f[(k+1)%3]]);E[w[f[(k+1)%3]]].add(w[f[k]]);}return{P,W,w,E};};
// 1. body without arms
const B=weld(o.verts,o.faces);let sel=B.W.map(m=>sum(m,ARM)>2&&dom(m)!==HORN);const horn=B.W.map(m=>dom(m)===HORN||(m.get(HORN)||0)>25);
for(let r=0;r<2;r++){const z=sel.slice();z.forEach((s,i)=>{if(s)for(const e of B.E[i])if(!horn[e]&&dom(B.W[e])!==0)sel[e]=true;});}sel=sel.map((s,i)=>s&&!horn[i]);
const fw=[...sel.keys()].filter(i=>sel[i]),fc=fw.filter(i=>B.P[i][1]<12.6);for(let it=0;it<4000;it++){for(const i of fc){const n=[...B.E[i]].filter(e=>!horn[e]);if(!n.length)continue;for(let k=0;k<3;k++){let s=0;for(const e of n)s+=B.P[e][k];B.P[i][k]+=1.7*(s/n.length-B.P[i][k])*(it<3900?1:.55);}}}
const ph=new Float64Array(B.P.length);for(let it=0;it<1500;it++)for(const i of fc){let q=0,c=0;for(const e of B.E[i]){if(horn[e])continue;q+=ph[e];c++;}if(c)ph[i]=q/c+1;}
for(const sd of[-1,1]){const l=fc.filter(i=>Math.sign(B.P[i][0]-8.9)===sd),mx=Math.max(...l.map(i=>ph[i]));for(const i of l){const d=[B.P[i][0]-8.9,0,B.P[i][2]+5],n=Math.hypot(...d)||1;for(let k=0;k<3;k++)B.P[i][k]+=d[k]/n*BULGE*Math.sqrt(ph[i]/mx);}}
for(const i of B.W.keys()){if(horn[i]){const m=B.W[i];for(const b of[...m.keys()])if(b!==HORN&&b!==0)m.delete(b);continue;}const m=B.W[i];for(const b of[...m.keys()])if(ARM.has(b)||b===HORN)m.delete(b);if(!m.size)m.set(3,100);}
for(let it=0;it<400;it++)for(const i of fw){const q=new Map();let c=0;for(const e of B.E[i]){if(horn[e])continue;c++;for(const[b,x]of B.W[e])q.set(b,(q.get(b)||0)+x);}if(c)B.W[i]=new Map([...q].map(([b,x])=>[b,x/c]));}
const top=m=>{const e=[...m].sort((a,b)=>b[1]-a[1]).slice(0,4).filter(x=>x[1]>.4),s=e.reduce((t,x)=>t+x[1],0);return e.map(x=>[x[0],x[1]*100/s]);};
o.verts.forEach((v,i)=>{v.p=B.P[B.w[i]].slice();v.w=top(B.W[B.w[i]]);});
const n0=o.faces.length;o.faces=o.faces.filter(f=>{const h=f.map(i=>horn[B.w[i]]);if(h.every(x=>x)||h.every(x=>!x))return true;return f.some((i,k)=>!h[k]&&dom(B.W[B.w[i]])===0&&!sel[B.w[i]]);});
// round off and close the torn back end of the horn
{const E=new Map(),K=i=>B.w[i];for(const f of o.faces)for(let k=0;k<3;k++)E.set(K(f[k])+','+K(f[(k+1)%3]),[f[k],f[(k+1)%3]]);const nx=new Map();for(const[q,[a,b]]of E){const[x,y]=q.split(',');if(!E.has(y+','+x)&&horn[x]&&horn[y])nx.set(+x,[a,+y]);}
let best=[];while(nx.size){let k=nx.keys().next().value;const l=[];while(nx.has(k)){const e=nx.get(k);nx.delete(k);l.push(k);k=e[1];}if(l.length>best.length)best=l;}
const l=best,n=l.length,c=[0,1,2].map(k=>l.reduce((t,i)=>t+B.P[i][k],0)/n);for(let it=0;it<60;it++){const Q=l.map((x,i)=>B.P[x].map((v,k)=>v*.5+(B.P[l[(i+1)%n]][k]+B.P[l[(i+n-1)%n]][k])*.25));l.forEach((x,i)=>B.P[x]=Q[i]);}
const S=new Set(l);let fr=[...S];for(let r=0;r<3;r++){const nn=new Set();for(const i of fr)for(const e of B.E[i])if(horn[e]&&!S.has(e)){nn.add(e);S.add(e);}fr=[...nn];}for(let it=0;it<25;it++)for(const i of S){if(l.includes(i))continue;const e=[...B.E[i]].filter(x=>horn[x]);if(e.length)for(let k=0;k<3;k++)B.P[i][k]=B.P[i][k]*.5+.5*e.reduce((t,x)=>t+B.P[x][k],0)/e.length;}
o.verts.forEach((v,i)=>{if(horn[B.w[i]])v.p=B.P[B.w[i]].slice();});
const rep=i=>o.verts.findIndex((v,k)=>B.w[k]===i),uv=o.verts[rep(l[0])].uv,ad=(p,u)=>{o.verts.push({p,uv:u,w:[[HORN,100]]});return o.verts.length-1;},ci=ad([c[0],c[1],c[2]-.7],uv.map(x=>x+.003)),id=l.map((i,k)=>ad(B.P[i].slice(),[uv[0]+.003*Math.cos(k/n*6.28),uv[1]+.003*Math.sin(k/n*6.28)]));for(let i=0;i<n;i++)o.faces.push([id[(i+1)%n],id[i],ci]);console.log('traba zamknieta, brzeg',n);}
// 2. arms
const A=weld(O.verts,O.faces),FA=O.faces.map(f=>f.map(i=>A.w[i])),arms=[[5,6,7],[8,9,10]].map((bs,side)=>{const S=new Set(bs);let F=FA.filter(f=>f.some(i=>S.has(dom(A.W[i]))));let P=A.P.map(p=>p.slice()),W=A.W;
 const ring=()=>{const c=new Map();for(const f of F)for(let k=0;k<3;k++){const a=f[k],b=f[(k+1)%3],q=a<b?a+','+b:b+','+a;(c.get(q)||c.set(q,[]).get(q)).push(f[(k+2)%3]);}return c;};
 const mix=l=>{const m=new Map();for(const[w,s]of l)for(const[b,x]of w)m.set(b,(m.get(b)||0)+x*s);return m;},mp=l=>[0,1,2].map(k=>l.reduce((t,[p,s])=>t+p[k]*s,0));
 for(let L=0;L<2;L++){const E=ring(),NP=[],NW=[],nb=new Map(),bd=new Map();for(const[q,op]of E){const[a,b]=q.split(',').map(Number);for(const[x,y]of[[a,b],[b,a]]){(nb.get(x)||nb.set(x,[]).get(x)).push(y);if(op.length===1)(bd.get(x)||bd.set(x,[]).get(x)).push(y);}}
  const id=new Map();for(const[i,n]of nb){id.set(i,NP.length);const d=bd.get(i);let l;if(d&&d.length>=2)l=[[i,.75],...d.slice(0,2).map(e=>[e,.125])];else{const k=n.length,be=k===3?3/16:3/(8*k);l=[[i,1-k*be],...n.map(e=>[e,be])];}NP.push(mp(l.map(([e,s])=>[P[e],s])));NW.push(mix(l.map(([e,s])=>[W[e],s])));}
  const em=new Map();for(const[q,op]of E){const[a,b]=q.split(',').map(Number),l=op.length===2?[[a,.375],[b,.375],[op[0],.125],[op[1],.125]]:[[a,.5],[b,.5]];em.set(q,NP.length);NP.push(mp(l.map(([e,s])=>[P[e],s])));NW.push(mix(l.map(([e,s])=>[W[e],s])));}
  const g=(a,b)=>em.get(a<b?a+','+b:b+','+a);F=F.flatMap(([a,b,c])=>{const x=g(a,b),y=g(b,c),z=g(c,a);return[[id.get(a),x,z],[id.get(b),y,x],[id.get(c),z,y],[x,y,z]];});P=NP;W=NW;}
 // Loop shrinks the coarse tube, restore its thickness around the arm axis
 const J=side?[[3.4,13.2,-8.7],[1,9.2,-6.3],[1.6,8.6,-4],[4.6,8.2,0]]:[[14.6,13.2,-8.7],[16.9,9.2,-6.3],[16.3,8.6,-4],[13.8,8.2,0]],ln=[0];for(let i=1;i<4;i++)ln.push(ln[i-1]+Math.hypot(...J[i].map((x,k)=>x-J[i-1][k])));
 const pr=p=>{let b={d:1e9};for(let i=0;i<3;i++){const d=J[i+1].map((x,k)=>x-J[i][k]),q=p.map((x,k)=>x-J[i][k]),l=d[0]**2+d[1]**2+d[2]**2;let t=(q[0]*d[0]+q[1]*d[1]+q[2]*d[2])/l;t=Math.max(0,Math.min(1,t));const c=J[i].map((x,k)=>x+d[k]*t),e=Math.hypot(...p.map((x,k)=>x-c[k]));if(e<b.d)b={d:e,c,s:ln[i]+t*(ln[i+1]-ln[i]),i,dir:d};}return b;};
 P=P.map(p=>{const q=pr(p);return p.map((x,k)=>q.c[k]+(x-q.c[k])*1.12);});// skirt: extends the open shoulder edge into the chest so no gap opens when the arm lifts
 const E=ring(),ec=[8.9+(side?-1:1)*2.2,12.6,-8.2],nw=new Map(),dl=i=>{if(!nw.has(i)){nw.set(i,P.length);P.push(P[i].map((x,k)=>x+(ec[k]-x)*.62));W.push(new Map([[4,100]]));}return nw.get(i);},EX=[];for(const f of F)for(let k=0;k<3;k++){const a=f[k],b=f[(k+1)%3];if(E.get(a<b?a+','+b:b+','+a).length===1)EX.push([b,a,dl(a)],[b,dl(a),dl(b)]);}F=F.concat(EX);
 return{F,P,W,pr,len:ln[3],side};});
// 3. arm skin: mirror-tiled patch of clean belly skin, blood towards the hand
const t=readPng(ti),W0=2048,px=Buffer.alloc(W0*W0*3);for(let i=0;i<W0*W0;i++)for(let k=0;k<3;k++)px[i*3+k]=t.px[i*t.ch+k];
const at=(x,y)=>{const i=(y*W0+x)*3;return[px[i],px[i+1],px[i+2]];},skin=c=>c[0]>105&&c[0]<205&&c[0]-c[2]>18&&c[0]-c[2]<62&&c[0]-c[1]>6&&c[0]-c[1]<34;
const H=new Uint16Array(1536*1536);let best={v:0};for(let y=1;y<1536;y++)for(let x=1;x<1536;x++){const i=y*1536+x;if(skin(at(x,y))){H[i]=1+Math.min(H[i-1],H[i-1536],H[i-1537]);if(H[i]>best.v)best={v:H[i],x,y};}}
const Q=best.v,SX=best.x-Q+1,SY=best.y-Q+1;console.log('latka skory',Q,'px w',SX,SY);
const rnd=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);},ns=(x,y)=>{const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,f=z=>z*z*(3-2*z),m=(p,q,r)=>p+(q-p)*r;return m(m(rnd(a,b),rnd(a+1,b),f(u)),m(rnd(a,b+1),rnd(a+1,b+1),f(u)),f(v));};
const X0=1552,WW=480,HH=480;for(let y=0;y<HH;y++)for(let x=0;x<WW;x++){const ty=y%(2*Q),tx=x%(2*Q),c=at(SX+(tx<Q?tx:2*Q-1-tx),SY+(ty<Q?ty:2*Q-1-ty));const v=y/HH,ang=x/WW,per=n=>ns(ang<.5?ang*n:(1-ang)*n,v*2);
 const drip=.7-.2*per(18)+.06*ns(x/9,y/9),bl=Math.max(0,Math.min(1,(v-drip)/.05))*(.72+.28*ns(x/14,y/14));const l=(c[0]+c[1]+c[2])/3/150,red=[158*l,58*l,34*l];const sh=1-.14*Math.max(0,1-Math.abs(v-.42)/.05)*ns(x/20,3);for(let k=0;k<3;k++)px[((y+8)*W0+X0+x)*3+k]=Math.min(255,(c[k]*(1-bl)+red[k]*bl)*sh);}
fs.writeFileSync(to,png(W0,W0,px));
let tr=0;for(const a of arms){const mp=new Map(),add=(i,u)=>{const q=a.pr(a.P[i]),k=i+'|'+(u>1?1:0);if(!mp.has(k)){const v=Math.max(0,Math.min(1,q.s/a.len*.88+(q.s>=a.len-1e-6?.1:0)));mp.set(k,o.verts.length);o.verts.push({p:a.P[i],uv:[(X0+4+(u/1.25)*(WW-8))/W0/.75,(12+v*(HH-8))/W0/.75],w:top(a.W[i])});}return mp.get(k);};
 const an=i=>{const q=a.pr(a.P[i]),d=q.dir,l=Math.hypot(...d),e=d.map(x=>x/l),r=a.P[i].map((x,k)=>x-q.c[k]),ux=[1-e[0]*e[0],-e[0]*e[1],-e[0]*e[2]],ul=Math.hypot(...ux),u=ux.map(x=>x/ul),v=[e[1]*u[2]-e[2]*u[1],e[2]*u[0]-e[0]*u[2],e[0]*u[1]-e[1]*u[0]];return(Math.atan2(r[0]*v[0]+r[1]*v[1]+r[2]*v[2],r[0]*u[0]+r[1]*u[1]+r[2]*u[2])/6.28318531+1)%1;};
 for(const f of a.F){let u=f.map(an);if(Math.max(...u)-Math.min(...u)>.5)u=u.map(x=>x<.5?x+1:x);u=u.map(x=>Math.min(1.25,x));o.faces.push(f.map((i,k)=>add(i,u[k])));tr++;}}
const use=new Map(),VV=[];o.faces=o.faces.map(f=>f.map(i=>{if(!use.has(i)){use.set(i,VV.length);VV.push(o.verts[i]);}return use.get(i);}));o.verts=VV;const w=writeObject(o);fs.writeFileSync(bo,Buffer.concat(N.c.map((x,k)=>k>=N.at&&k<N.at+4?w[x.type]:x.raw)));console.log('wygladzone',fc.length,'usuniete przy trabie',n0-(o.faces.length-tr),'rece tr',tr,'razem',o.faces.length);
