// node ostrze.js in.glb out.glb : Meshy gave the left hand three blades; the one reaching furthest forward collapses into its root
const fs=require('fs'),[i,o]=process.argv.slice(2),b=fs.readFileSync(i),jl=b.readUInt32LE(12),J=JSON.parse(b.toString('utf8',20,20+jl)),R=J.meshes[0].primitives[0],off=a=>28+jl+(J.bufferViews[a.bufferView].byteOffset||0)+(a.byteOffset||0);
const A=J.accessors[R.attributes.POSITION],X=J.accessors[R.indices],a=off(A),x=off(X),ix=k=>X.componentType===5125?b.readUInt32LE(x+k*4):b.readUInt16LE(x+k*2);
const S=+(process.env.S||.004),T=-.084,along=v=>(v[2]-v[1]-.33)*Math.SQRT1_2,above=v=>(v[1]+v[2])*Math.SQRT1_2;
const id=new Map(),p=[],W=[];for(let k=0;k<A.count;k++){const v=[0,4,8].map(d=>b.readFloatLE(a+k*12+d)),s=v.join();if(!id.has(s)){id.set(s,p.length);p.push(v);}W.push(id.get(s));}
const q=p.map((_,k)=>k),f=k=>{while(q[k]!==k)k=q[k]=q[q[k]];return k;},ok=v=>v[0]>.46&&v[1]>-.7&&v[1]<-.1&&along(v)>S&&above(v)>T;
for(let k=0;k<X.count;k+=3){const t=[0,1,2].map(d=>W[ix(k+d)]);if(t.every(w=>ok(p[w]))){q[f(t[0])]=f(t[1]);q[f(t[1])]=f(t[2]);}}
const far={};p.forEach((v,k)=>{if(ok(v))far[f(k)]=Math.max(far[f(k)]??-9,v[2]);});const g=+Object.keys(far).reduce((m,k)=>far[k]>far[m]?k:m);
const rim=p.filter((v,k)=>ok(v)&&f(k)===g&&along(v)<S+.015),c=[0,1,2].map(d=>rim.reduce((s,v)=>s+v[d],0)/rim.length);let n=0;
for(let k=0;k<A.count;k++){const w=W[k];if(!ok(p[w])||f(w)!==g)continue;[0,1,2].forEach(d=>b.writeFloatLE(c[d]+[0,.014,-.014][d],a+k*12+d*4));n++;}
fs.writeFileSync(o,b);console.log('usuniete ostrze do z',far[g].toFixed(2),'punkty',n);
