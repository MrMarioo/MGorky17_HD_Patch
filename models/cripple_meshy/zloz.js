// node zloz.js body.msh wheel.glb gun.glb orig.msh out.msh : wheels (bones 17, 18) and revolvers (15, 16) placed on the original parts; atlas: body 0..0.75, wheel 0.75.., gun x 0.75.. y 0.5..0.75
const fs=require('fs'),{readChunks,parseObject,writeObject}=require('../../tools/msh_smooth.js'),A=require('../../tools/anim_lib.js');const[b,wg,gg,of,out]=process.argv.slice(2),c=readChunks(fs.readFileSync(b)),at=c.findIndex(x=>x.type===4),B=parseObject(c[at].raw,c[at+1].raw,c[at+2].raw,c[at+3].raw),O=A.load(of)[0];
const glb=f=>{const G=fs.readFileSync(f),jl=G.readUInt32LE(12),J=JSON.parse(G.toString('utf8',20,20+jl)),B0=28+jl,ac=(i,n,C)=>{const a=J.accessors[i],p=G.byteOffset+B0+J.bufferViews[a.bufferView].byteOffset;return new C(G.buffer.slice(p,p+a.count*n*4));};return{P:ac(0,3,Float32Array),T:ac(1,2,Float32Array),I:ac(2,1,Uint32Array)};};
const sub=(a,b)=>a.map((x,k)=>x-b[k]),nz=a=>{const l=Math.hypot(...a);return a.map(x=>x/l);},cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const vol=(V,f)=>{const o=V[f[0][0]].p;return f.reduce((s,t)=>{const[p,q,r]=t.map(i=>sub(V[i].p,o));return s+dot(p,cr(q,r));},0);},sg=Math.sign(vol(B.verts,B.faces));
B.verts.forEach(v=>v.uv=v.uv.map(x=>x*.75));const n0=B.faces.length;
const put=(m,f,u0,v0,bone)=>{const n=B.verts.length,F=[];for(let i=0;i<m.P.length/3;i++)B.verts.push({p:f([m.P[i*3],m.P[i*3+1],m.P[i*3+2]]),uv:[u0+.25*m.T[i*2],v0+.25*m.T[i*2+1]],w:[[bone,100]]});for(let i=0;i<m.I.length;i+=3)F.push([n+m.I[i],n+m.I[i+1],n+m.I[i+2]]);if(Math.sign(vol(B.verts,F))!==sg)F.forEach(t=>t.reverse());B.faces=B.faces.concat(F);return F.length;};
const pt=b=>O.verts.filter(v=>v.w[0][0]===b).map(v=>v.p),W=glb(wg),G=glb(gg),TH=7;let tr=[];
for(const b of[17,18]){const l=pt(b).sort((p,q)=>p[0]-q[0]),h0=l[0],h1=l[l.length-1],C=h0.map((x,k)=>(x+h1[k])/2),X=nz(sub(h1,h0)),Z=nz(cr(X,[0,1,0])),Y=cr(Z,X),R=Math.max(...l.map(p=>Math.hypot(...sub(p,C))))/.951;console.log('kolo',b,C.map(x=>x.toFixed(1)).join(),'R',(R*.951).toFixed(2));
 tr.push(put(W,p=>C.map((x,k)=>x+TH*p[2]*X[k]+R*p[1]*Y[k]-R*p[0]*Z[k]),.75,.75,b));}
// original gun on bone 15: muzzle, grip direction; bone 16 is its mirror image
const mx=(Math.min(...pt(16).map(p=>p[0]))+Math.max(...pt(15).map(p=>p[0]))),K=+process.env.K||5,LUFA=1.65; // LUFA = barrel length factor, frame and grip keep their size
for(const b of[15,16]){const s=b===15?p=>p:p=>[mx-p[0],p[1],p[2]],d=b===15?x=>x:x=>[-x[0],x[1],x[2]],F=nz(d([2.8,-6.8,-4.4])),g=d([-.15,2.25,-3.55]),U=nz(sub(F.map(x=>x*dot(g,F)),g)),X=F.map(x=>-x),Z=cr(X,U),H=s([11.3,-8.7,13.2]);// H = middle of the grip
 tr.push(put(G,p=>{if(p[0]<-.05)p[0]=-.05+(p[0]+.05)*LUFA;const q=[p[0]-.75,p[1]+.12,p[2]];return H.map((h,k)=>h+K*(q[0]*X[k]+q[1]*U[k]+q[2]*Z[k]));},.75,.5,b));}
const w=writeObject(B);fs.writeFileSync(out,Buffer.concat(c.map((x,k)=>k>=at&&k<at+4?w[x.type]:x.raw)));console.log('cialo',n0,'czesci',tr.join(),'razem',B.faces.length);
