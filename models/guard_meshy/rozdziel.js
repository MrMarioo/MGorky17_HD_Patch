// Splits the original into body and sword (loose pieces on bone 18), sword laid along X for the reference sheet
const fs=require('fs'),{readChunks,parseObject}=require('../../Gorky17_mod/tools/msh_smooth.js');
const c=readChunks(fs.readFileSync('../orig/guard.msh')),i=c.findIndex(x=>x.type===4),o=parseObject(c[i].raw,c[i+1].raw,c[i+2].raw,c[i+3].raw);
const id=o.verts.map(v=>v.p.map(x=>x.toFixed(3)).join()),P={},root=a=>P[a]===undefined||P[a]===a?a:(P[a]=root(P[a]));
for(const f of o.faces){const a=root(id[f[0]]);P[a]=a;for(const k of f)P[root(id[k])]=a;}
const G={};o.faces.forEach(f=>{(G[root(id[f[0]])]=G[root(id[f[0]])]||[]).push(f);});
const sword=[],body=[];for(const g of Object.values(G))(g.every(f=>f.every(k=>[...o.verts[k].w].sort((a,b)=>b[1]-a[1])[0][0]===18))?sword:body).push(...g);
const save=(f,F,m=p=>p)=>{const M=new Map();F.flat().forEach(k=>{if(!M.has(k))M.set(k,M.size+1);});const K=[...M.keys()];fs.writeFileSync(f,K.map(k=>'v '+m(o.verts[k].p).join(' ')).join('\n')+'\n'+K.map(k=>'vt '+o.verts[k].uv[0]+' '+(1-o.verts[k].uv[1])).join('\n')+'\n'+F.map(t=>'f '+t.map(k=>M.get(k)+'/'+M.get(k)).join(' ')).join('\n')+'\n');console.log(f,F.length);};
const S=[...new Set(sword.flat())].map(k=>o.verts[k].p),C=[0,1,2].map(a=>S.reduce((s,p)=>s+p[a],0)/S.length);
const lo=S.filter(p=>p[1]<C[1]-3),hi=S.filter(p=>p[1]>C[1]),av=L=>[0,1,2].map(a=>L.reduce((s,p)=>s+p[a],0)/L.length),A=av(lo),B=av(hi);
const n=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],X=n(A.map((v,k)=>v-B[k]));
let Z=[1,0,0];Z=n(Z.map((v,k)=>v-dot(Z,X)*X[k]));const Y=[Z[1]*X[2]-Z[2]*X[1],Z[2]*X[0]-Z[0]*X[2],Z[0]*X[1]-Z[1]*X[0]];
save('cialo_oryg.obj',body);save('miecz_oryg.obj',sword,p=>{const q=p.map((v,k)=>v-C[k]);return[dot(q,X),dot(q,Y),dot(q,Z)];});
