// node zloz.js body.msh gun.glb out.msh : adds the gun (bone 39) to the body object, UVs moved into the shared atlas (body 0..0.75, gun 0.75..1)
const fs=require('fs'),{readChunks,parseObject,writeObject}=require('../../tools/msh_smooth.js');const[b,g,o]=process.argv.slice(2),c=readChunks(fs.readFileSync(b)),at=c.findIndex(x=>x.type===4),B=parseObject(c[at].raw,c[at+1].raw,c[at+2].raw,c[at+3].raw);
const G=fs.readFileSync(g),jl=G.readUInt32LE(12),J=JSON.parse(G.toString('utf8',20,20+jl)),B0=28+jl,ac=(i,n,C)=>{const a=J.accessors[i],v=J.bufferViews[a.bufferView],p=G.byteOffset+B0+v.byteOffset;return new C(G.buffer.slice(p,p+a.count*n*4));},P=ac(0,3,Float32Array),T=ac(1,2,Float32Array),I=ac(2,1,Uint32Array);
const nz=a=>{const l=Math.hypot(...a);return a.map(x=>x/l);},cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const M=[20.35,-5.7,13.8],R=[18.0,3.1,-4.6],K=13.5,F=nz(M.map((x,k)=>x-R[k])),S=nz(cr([0,1,0],F)),U=cr(F,S),X=[-F[0],-F[1],-F[2]],Z=cr(X,U); // model axes: -x = muzzle, +y = up
B.verts.forEach(v=>v.uv=v.uv.map(x=>x*.75));const n=B.verts.length;
for(let i=0;i<P.length/3;i++){const q=[P[i*3]+.95,P[i*3+1]-.19,P[i*3+2]];B.verts.push({p:M.map((m,k)=>m+K*(q[0]*X[k]+q[1]*U[k]+q[2]*Z[k])),uv:[.75+.25*T[i*2],.75+.25*T[i*2+1]],w:[[39,100]]});}
const vol=(V,f)=>f.reduce((s,t)=>{const[a,b,c]=t.map(i=>V[i].p),d=cr(b,c);return s+a[0]*d[0]+a[1]*d[1]+a[2]*d[2];},0),GF=[];for(let i=0;i<I.length;i+=3)GF.push([n+I[i],n+I[i+1],n+I[i+2]]);
const cen=[19,0,1],V2=B.verts.map(v=>({p:v.p.map((x,k)=>x-cen[k])}));if(Math.sign(vol(V2,GF))!==Math.sign(vol(B.verts,B.faces)))GF.forEach(f=>f.reverse());
const bf=B.faces.length;B.faces=B.faces.concat(GF);const w=writeObject(B);fs.writeFileSync(o,Buffer.concat(c.map((x,k)=>k>=at&&k<at+4?w[x.type]:x.raw)));console.log('cialo',bf,'strzelba',GF.length);
