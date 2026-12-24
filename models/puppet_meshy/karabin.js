// node karabin.js puppet.msh body_tex.png(2048, body drawn at scale S) garcia.msh garcia.png out.msh out.png S scale cut
// Replaces the club (bone 23) of the puppet with the gun forearm (bone 7) of the new Garcia model; gun UV islands are packed into the free L-shaped strip.
'use strict';const fs=require('fs'),T='../../tools/',{readChunks,parseObject,writeObject}=require(T+'msh_smooth.js');const[pi,pt,gi,gt,out,to,S_,K_,C_]=process.argv.slice(2),S=+S_,K=+K_,CUT=+C_;
const sl=fs.readFileSync(T+'obj_preview_tex.js','utf8'),{readPng,png}=new Function('require',sl.slice(sl.indexOf('const fs='),sl.indexOf('const OBJS'))+';return{readPng,png};')(require);
const load=f=>{const c=readChunks(fs.readFileSync(f)),at=c.map((x,k)=>x.type===4?k:-1).filter(k=>k>=0),O=at.map(k=>parseObject(c[k].raw,c[k+1].raw,c[k+2].raw,c[k+3].raw)),i=O.reduce((m,o,k)=>o.verts.length>O[m].verts.length?k:m,0);return{c,at:at[i],o:O[i]};};
const P=load(pi),G=load(gi),o=P.o,g=G.o,tp=readPng(pt),tg=readPng(gt),W=2048,dom=v=>v.w.reduce((a,e)=>e[1]>a[1]?e:a)[0];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],sub=(a,b)=>a.map((x,k)=>x-b[k]),nz=a=>{const l=Math.hypot(...a);return a.map(x=>x/l);},avg=L=>[0,1,2].map(k=>L.reduce((s,p)=>s+p[k],0)/L.length);
// gun
const GF=g.faces.filter(f=>f.every(i=>dom(g.verts[i])===7)),gp=[...new Set(GF.flat())].map(i=>g.verts[i].p);
let d=nz([-.15,-.82,.55]);const bar=gp.filter(p=>p[1]<12.4&&p[0]<8.3&&p[2]>4.6);for(let n=0;n<8;n++){const t=bar.map(p=>dot(p,d)),hi=Math.max(...t),lo=Math.min(...t);d=nz(sub(avg(bar.filter((p,k)=>t[k]>hi-.7)),avg(bar.filter((p,k)=>t[k]<hi-1.8&&t[k]>hi-2.8))));}
const tm=Math.max(...bar.map(p=>dot(p,d))),muz=avg(bar.filter(p=>dot(p,d)>tm-.5));
const J=JSON.parse(fs.readFileSync('otwor.json','utf8')),D=nz(J.dir),tip=sub(J.at,D.map(x=>x*.2));
const ax=cr(d,D),sn=Math.hypot(...ax),cs=dot(d,D),u=sn>1e-6?ax.map(x=>x/sn):[1,0,0],rot=(p,u,sn,cs)=>{const c=cr(u,p),q=dot(u,p)*(1-cs);return p.map((x,k)=>x*cs+c[k]*sn+u[k]*q);},ROLL=(+process.env.ROLL||0)*Math.PI/180;
const X=p=>rot(rot(sub(p,muz),u,sn,cs),D,Math.sin(ROLL),Math.cos(ROLL)).map((x,k)=>x*K+tip[k]+(k===0?(+process.env.DX||0):0));
console.log('lufa',d.map(x=>x.toFixed(2)).join(),'wylot',muz.map(x=>x.toFixed(1)).join(),'obrot',(Math.acos(cs)*57.3).toFixed(0),'lokiec karabinu ->',X([6.9,19.6,1.6]).map(x=>x.toFixed(1)).join());
// UV islands
const key=i=>g.verts[i].p.map(x=>x.toFixed(4)).join()+g.verts[i].uv.map(x=>x.toFixed(5)).join(),pr=new Map(),fd=x=>{while(pr.get(x)!==x){pr.set(x,pr.get(pr.get(x)));x=pr.get(x);}return x;};
for(const f of GF)for(const i of f)if(!pr.has(key(i)))pr.set(key(i),key(i));for(const f of GF)for(const i of f)pr.set(fd(key(i)),fd(key(f[0])));
const Q=.8,is=new Map();for(const f of GF){const r=fd(key(f[0]));(is.get(r)||is.set(r,[]).get(r)).push(f);}
const E=Math.round(W*S)+3,px=Buffer.alloc(W*W*3);for(let i=0;i<W*W;i++)for(let k=0;k<3;k++)px[i*3+k]=tp.px[i*tp.ch+k];
const B=[...is.values()].map(F=>{const q=F.flat().map(i=>g.verts[i].uv.map(x=>x*Q)),x0=Math.floor(Math.min(...q.map(a=>a[0]))*W)-2,y0=Math.floor(Math.min(...q.map(a=>a[1]))*W)-2;return{F,x0,y0,w:Math.ceil(Math.max(...q.map(a=>a[0]))*W)+3-x0,h:Math.ceil(Math.max(...q.map(a=>a[1]))*W)+3-y0};}).sort((a,b)=>b.h-a.h);
const Z=[{x:0,y:E,w:W,h:W-E},{x:E,y:0,w:W-E,h:E-3}];let area=0,used=0;for(const b of B)area+=b.w*b.h;
for(const z of Z){z.cx=z.x;z.cy=z.y;z.rh=0;}
const put=b=>{for(const z of Z){let x=z.cx,y=z.cy,rh=z.rh;if(x+b.w>z.x+z.w){x=z.x;y+=rh;rh=0;}if(b.w>z.w||y+b.h>z.y+z.h)continue;b.X=x;b.Y=y;z.cx=x+b.w;z.cy=y;z.rh=Math.max(rh,b.h);return true;}return false;};
for(const b of B)if(!put(b))throw Error('atlas full, islands area '+area);
const BONE=[1.12,1.0,.86];for(const b of B)for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++){const fx=(b.x0+x+.5)/Q-.5,fy=(b.y0+y+.5)/Q-.5,ix=Math.floor(fx),iy=Math.floor(fy),c0=(a,e,k)=>tg.px[(Math.min(W-1,Math.max(0,e))*tg.w+Math.min(W-1,Math.max(0,a)))*tg.ch+k],ux=fx-ix,uy=fy-iy;let c=[0,1,2].map(k=>(c0(ix,iy,k)*(1-ux)+c0(ix+1,iy,k)*ux)*(1-uy)+(c0(ix,iy+1,k)*(1-ux)+c0(ix+1,iy+1,k)*ux)*uy);const m=Math.max(0,Math.min(1,(c[0]/Math.max(1,(c[1]+c[2])/2)-1.35)/.35));if(m){const l=Math.min(205,(c[0]*.55+c[1]*.3+c[2]*.15)*2.1+22);c=c.map((v,k)=>v*(1-m)+l*BONE[k]*m);}for(let k=0;k<3;k++)px[((b.Y+y)*W+b.X+x)*3+k]=Math.min(255,c[k]);}
fs.writeFileSync(to,png(W,W,px));
// cut the club: keep its upper part as a cuff, close the cut
const el=J.at.map((x,k)=>x-D[k]*13),ax1=p=>dot(sub(p,el),D),n0=o.faces.length,kept=o.faces.filter(f=>!(f.every(i=>dom(o.verts[i])===23)&&f.some(i=>ax1(o.verts[i].p)>CUT)));
const pk=i=>o.verts[i].p.map(x=>x.toFixed(4)).join(),ed=new Map(),all=new Map();for(const f of o.faces)for(let k=0;k<3;k++)all.set(pk(f[k])+'|'+pk(f[(k+1)%3]),1);
for(const f of kept)for(let k=0;k<3;k++)ed.set(pk(f[k])+'|'+pk(f[(k+1)%3]),[f[k],f[(k+1)%3]]);
const open=[];for(const[e,v]of ed){const[a,b]=e.split('|'),r=b+'|'+a;if(!ed.has(r)&&all.has(r))open.push(v);}
const nx=new Map(open.map(([a,b])=>[pk(a),[a,pk(b)]])),NF=[];let loops=0;while(nx.size){let k=nx.keys().next().value;const L=[];while(nx.has(k)){const e=nx.get(k);nx.delete(k);L.push(e[0]);k=e[1];}if(L.length<3)continue;loops++;const c=avg(L.map(i=>o.verts[i].p));o.verts.push({p:c.map((x,q)=>x+D[q]*.5),uv:o.verts[L[0]].uv.slice(),w:[[23,100]]});const ci=o.verts.length-1,uv0=o.verts[L[0]].uv;L.forEach((i,n)=>{const j=L[(n+1)%L.length];const t=[j,i].map(a=>{o.verts.push({p:o.verts[a].p.slice(),uv:o.verts[a].uv.slice(),w:o.verts[a].w.map(e=>e.slice())});return o.verts.length-1;});const m=o.verts.length;o.verts.push({p:o.verts[ci].p.slice(),uv:o.verts[i].uv.map((x,k)=>x+(k?.004:.004)),w:[[23,100]]});NF.push([t[0],t[1],m]);});}
const nm=new Map(),GN=[];for(const b of B)for(const f of b.F)GN.push(f.map(i=>{if(!nm.has(i)){const v=g.verts[i];nm.set(i,o.verts.length);o.verts.push({p:X(v.p),uv:[(v.uv[0]*Q*W-b.x0+b.X)/W,(v.uv[1]*Q*W-b.y0+b.Y)/W],w:[[23,100]]});}return nm.get(i);}));
let fs2=kept.concat(NF,GN);const use=new Map(),V=[];fs2=fs2.map(f=>f.map(i=>{if(!use.has(i)){use.set(i,V.length);V.push(o.verts[i]);}return use.get(i);}));o.verts=V;o.faces=fs2;
const w=writeObject(o);fs.writeFileSync(out,Buffer.concat(P.c.map((x,k)=>k>=P.at&&k<P.at+4?w[x.type]:x.raw)));console.log('wyspy',B.length,'maczuga -',n0-kept.length,'zaslepki',loops,NF.length,'karabin',GN.length,'razem tr',fs2.length,'wierzch',V.length);
