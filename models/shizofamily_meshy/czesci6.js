// node czesci6.js : six-view sheets of the five parts of the original (insect, three figures, weapon); moved arms and tilted figures are saved in rozsuniecie.json, the weapon frame in bron_uklad.json
const A=require('../../tools/anim_lib.js'),fs=require('fs'),cp=require('child_process'),SL=require('../../tools/spr_lib.js'),src=fs.readFileSync('../../tools/g17tex.js','utf8'),readPng=new Function('require',src.slice(0,src.indexOf('// ---------- commands')).replace("'use strict';",'')+';return readPng;')(require);
const q=A.load('../orig_all/shizofamily.msh')[0],TX='../../textures/out_all/schizo2.png';
const sub=(a,b)=>a.map((x,k)=>x-b[k]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],un=a=>{const l=Math.hypot(...a);return a.map(x=>x/l);},mid=L=>[0,1,2].map(k=>L.reduce((s,p)=>s+p[k],0)/L.length);
const G={owad:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,28],gora:[14,15,16,26,27],srodek:[17,18,19,20],dol:[21,22,23,24,25]},bone=i=>q.verts[i].w[0][0],of=i=>Object.keys(G).find(g=>G[g].includes(bone(i)));
const id=new Map(),W=q.verts.map(v=>{const k=A.key(v);if(!id.has(k))id.set(k,id.size);return id.get(k);});
const par=[...Array(id.size).keys()],fd=(x,p=par)=>{while(p[x]!==x)x=p[x];return x;};for(const t of q.faces){par[fd(W[t[0]])]=fd(W[t[1]]);par[fd(W[t[1]])]=fd(W[t[2]]);}
const body=fd(W[q.verts.findIndex((v,i)=>bone(i)===0)]),gun=t=>fd(W[t[0]])!==body;
// the two upper figures keep the faces they touch (the middle one without the insect neck behind its head), the other groups only their own ones
const inside=(g,t)=>g==='bron'?gun(t):!gun(t)&&(g==='gora'||g==='srodek'?t.some(i=>of(i)===g)&&(g==='gora'||t.every(i=>of(i)===g||q.verts[i].p[1]<20)):t.every(i=>of(i)===g));
// applied in order, in degrees; about z a positive angle moves a hanging arm towards +x, about x a negative angle tilts a figure backwards; "part" moves everything on that sheet
const R=JSON.parse(process.env.R||'null')||[{bones:[19,20],at:[9.8,19.2,3.4],axis:'z',deg:18},{bones:[16],at:[5.2,28.5,7.5],axis:'x',deg:30},{part:'gora',at:[5.2,22,0],axis:'x',deg:-40},{part:'dol',at:[4,9,0],axis:'x',deg:-15}];
if(!process.env.R)fs.writeFileSync('rozsuniecie.json',JSON.stringify(R));
const pose=(i,g)=>{let p=q.verts[i].p;for(const r of R)if(r.part?r.part===g:r.bones.includes(bone(i))){const a=r.deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a),[x,y,z]=sub(p,r.at);p=(r.axis==='z'?[x*c-y*s,x*s+y*c,z]:[x,y*c-z*s,y*s+z*c]).map((v,k)=>v+r.at[k]);}return p;};
const parts=new Map();for(const t of q.faces)if(gun(t)){const k=fd(W[t[0]]);parts.has(k)||parts.set(k,new Set());t.forEach(i=>parts.get(k).add(i));}
const L=[...parts.values()].map(s=>[...s].map(i=>q.verts[i].p)),ext=(l,k)=>Math.max(...l.map(p=>p[k])),lowZ=l=>Math.min(...l.map(p=>p[2])),box=[...L].sort((a,b)=>lowZ(a)-lowZ(b))[0],pipe=[...L].sort((a,b)=>ext(b,2)-ext(a,2))[0];
const back=box.filter(p=>p[2]<7),front=pipe.filter(p=>p[2]>13),z=un(sub(mid(front),mid(back))),up=sub(mid(back.filter(p=>p[1]>11)),mid(back.filter(p=>p[1]<11))),y=un(up.map((v,k)=>v-z[k]*dot(up,z))),x=cr(y,z),c0=mid([...box,...pipe]);fs.writeFileSync('bron_uklad.json',JSON.stringify({c:c0,x,y,z}));
const at=(i,g)=>g==='bron'?[x,y,z].map(e=>dot(sub(q.verts[i].p,c0),e)):pose(i,g);
// chitin bands painted over the bare chest of the lowest figure
const m=readPng(TX),{w,h}=m,out=Buffer.from(m.rgb),bx=[.3,.33,.452,.462];for(let Y=Math.floor(bx[1]*h);Y<bx[3]*h;Y++)for(let X=Math.floor(bx[0]*w);X<bx[2]*w;X++){const o=(Y*w+X)*3,l=(m.rgb[o]*3+m.rgb[o+1]*6+m.rgb[o+2])/2550;if(l>.93||m.rgb[o]>1.7*m.rgb[o+1]&&m.rgb[o]>110)continue;const md=(bx[0]+bx[2])/2*w,s=((Y+Math.abs(X-md)*.35)/h/.024)%1,k=(s<.2?.35:.55+.45*s)*(.35+1.1*l);[150,122,92].forEach((c,j)=>out[o+j]=Math.min(255,c*k));}
// a texture cell no face uses is painted dark red for the cut surfaces
const N=64,used=new Set();for(const t of q.faces){const u=t.map(i=>q.verts[i].uv);for(let a=0;a<=60;a++)for(let b=0;a+b<=60;b++){const s=k=>Math.floor((u[0][k]*a+u[1][k]*b+u[2][k]*(60-a-b))/60*N);used.add(s(0)+','+s(1));}}
let cell=null;for(let i=0;i<N*N&&!cell;i++){const X=i%N,Y=i/N|0;if(!used.has(X+','+Y)&&!used.has(X+1+','+Y)&&!used.has(X+','+(Y+1))&&!used.has(X-1+','+Y)&&!used.has(X+','+(Y-1)))cell=[X,Y];}if(!cell)throw 'brak wolnego pola w teksturze';
for(let Y=cell[1]*h/N;Y<(cell[1]+1)*h/N;Y++)for(let X=cell[0]*w/N;X<(cell[0]+1)*w/N;X++)[58,24,24].forEach((c,j)=>out[(Y*w+X)*3+j]=c);
const cu=[(cell[0]+.5)/N,1-(cell[1]+.5)/N].join(' ');fs.writeFileSync('schizo_wzor.png',SL.png({w,h,rgb:out,a:Buffer.alloc(w*h,255)}));
const C='0,0.12,0,0;1.5708,0.12,0,1;3.1416,0.12,0,2;0.5,0.6,1,0;-1.5708,0.12,1,1;3.7,0.7,1,2',ek=(a,b)=>[W[a],W[b]].sort((x,y)=>x-y).join();
for(const g of(process.env.ONLY||'owad,gora,srodek,dol,bron').split(',')){const n=new Map(),cut=new Map(),oth=new Set();let V='',U='',F='',c=0;
 for(const t of q.faces)for(let k=0;k<3;k++){const a=t[k],b=t[(k+1)%3],e=ek(a,b);if(inside(g,t))cut.set(e,cut.has(e)?null:[a,b]);else oth.add(e);}
 for(const t of q.faces){if(!inside(g,t))continue;c++;F+='f '+t.map(i=>{if(!n.has(i)){n.set(i,n.size+1);const v=q.verts[i];V+='v '+at(i,g).join(' ')+'\n';U+='vt '+v.uv[0]+' '+(1-v.uv[1])+'\n';}return n.get(i)+'/'+n.get(i);}).join(' ')+'\n';}
 // open cut loops are closed with a fan of triangles
 const E=[...cut].filter(([k,v])=>v&&oth.has(k)).map(([,v])=>v),pr={};for(const[a,b]of E)for(const i of[a,b])pr[W[i]]=pr[W[i]]??W[i];for(const[a,b]of E)pr[fd(W[a],pr)]=fd(W[b],pr);const near=new Map();for(const e of E){const k=fd(W[e[0]],pr);near.has(k)||near.set(k,[]);near.get(k).push(e);}
 let nv=n.size;for(const l of near.values()){const c=mid(l.flat().map(i=>at(i,g)));for(const[a,b]of l){for(const p of[at(b,g),at(a,g),c])V+='v '+p.join(' ')+'\nvt '+cu+'\n';F+='f '+[1,2,3].map(k=>(nv+k)+'/'+(nv+k)).join(' ')+'\n';nv+=3;}}
 const f='shizo_'+g;fs.writeFileSync(f+'.obj',U+V+F);cp.execFileSync('node',['../../tools/obj_preview_tex.js',f+'6.png','schizo_wzor.png',f+'.obj','--grid6','--cams',C],{env:{...process.env,ZOOM:process.env.ZOOM||(g==='srodek'?'0.86':'0.98')}});console.log(f,c,'trojkatow, laty',near.size);}
