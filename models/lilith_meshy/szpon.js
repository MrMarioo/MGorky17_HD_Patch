// node szpon.js in.glb out.glb : Meshy added a third claw on the inner side of the left blade; it collapses into its root
const fs=require('fs'),[i,o]=process.argv.slice(2),b=fs.readFileSync(i),jl=b.readUInt32LE(12),J=JSON.parse(b.toString('utf8',20,20+jl)),R=J.meshes[0].primitives[0],off=a=>28+jl+(J.bufferViews[a.bufferView].byteOffset||0)+(a.byteOffset||0);
const A=J.accessors[R.attributes.POSITION],X=J.accessors[R.indices],a=off(A),x=off(X),ix=k=>X.componentType===5125?b.readUInt32LE(x+k*4):b.readUInt16LE(x+k*2),Y0=+(process.env.Y0||-.138),X0=+(process.env.X0||.442);
const id=new Map(),p=[],W=[];for(let k=0;k<A.count;k++){const v=[0,4,8].map(d=>b.readFloatLE(a+k*12+d)),s=v.join();if(!id.has(s)){id.set(s,p.length);p.push(v);}W.push(id.get(s));}
const q=p.map((_,k)=>k),f=k=>{while(q[k]!==k)k=q[k]=q[q[k]];return k;},ok=v=>v[1]<Y0&&v[1]>-.42&&v[2]>-.05&&v[0]>.36&&v[0]<X0-(v[1]+.15)*.25;
for(let k=0;k<X.count;k+=3){const t=[0,1,2].map(d=>W[ix(k+d)]);if(t.every(w=>ok(p[w]))){q[f(t[0])]=f(t[1]);q[f(t[1])]=f(t[2]);}}
const low={},cnt={};p.forEach((v,k)=>{if(ok(v)){const g=f(k);low[g]=Math.min(low[g]??9,v[1]);cnt[g]=(cnt[g]||0)+1;}});const g=+Object.keys(low).reduce((m,k)=>low[k]<low[m]?k:m);
console.log('kawalki',Object.keys(low).filter(k=>cnt[k]>20).map(k=>cnt[k]+' do y '+low[k].toFixed(2)).join(', '));
const rim=p.filter((v,k)=>ok(v)&&f(k)===g&&v[1]>Y0-.012),c=[0,1,2].map(d=>rim.reduce((s,v)=>s+v[d],0)/rim.length);let n=0;
for(let k=0;k<A.count;k++){const w=W[k];if(!ok(p[w])||f(w)!==g)continue;[0,1,2].forEach(d=>b.writeFloatLE(c[d]+[.004,.01,0][d],a+k*12+d*4));n++;}
fs.writeFileSync(o,b);console.log('usuniety szpon, nasada',c.map(z=>z.toFixed(3)).join(),'obrys',rim.length,'punkty',n);
