// node palce.js in.glb out.glb : Meshy gave the hand four long spikes; the two shorter ones become stubby fingers, the other two stay
const fs=require('fs'),[i,o]=process.argv.slice(2),b=fs.readFileSync(i),jl=b.readUInt32LE(12),J=JSON.parse(b.toString('utf8',20,20+jl)),R=J.meshes[0].primitives[0],off=a=>28+jl+(J.bufferViews[a.bufferView].byteOffset||0)+(a.byteOffset||0);
const A=J.accessors[R.attributes.POSITION],X=J.accessors[R.indices],a=off(A),x=off(X),ix=k=>X.componentType===5125?b.readUInt32LE(x+k*4):b.readUInt16LE(x+k*2),Y=.48;
const id=new Map(),p=[],W=[];for(let k=0;k<A.count;k++){const v=[0,4,8].map(d=>b.readFloatLE(a+k*12+d)),s=v.join();if(!id.has(s)){id.set(s,p.length);p.push(v);}W.push(id.get(s));}
const q=p.map((_,k)=>k),f=k=>{while(q[k]!==k)k=q[k]=q[q[k]];return k;},ok=v=>v[2]>.5&&v[1]<Y&&v[1]>.24;
for(let k=0;k<X.count;k+=3){const t=[0,1,2].map(d=>W[ix(k+d)]);if(t.every(w=>ok(p[w]))){q[f(t[0])]=f(t[1]);q[f(t[1])]=f(t[2]);}}
const lo={};p.forEach((v,k)=>{if(ok(v))lo[f(k)]=Math.min(lo[f(k)]??9,v[1]);});const c={};
for(let k=0;k<A.count;k++){const w=W[k];if(!ok(p[w]))continue;const g=f(w),s=lo[g]>.29?.34:.78;c[g]=(c[g]||0)+1;b.writeFloatLE(Y-(Y-p[w][1])*s,a+k*12+4);}
fs.writeFileSync(o,b);console.log(Object.keys(c).filter(g=>c[g]>50).map(g=>'kolec do '+lo[g].toFixed(3)+(lo[g]>.29?' skrocony ':' zostaje ')+c[g]).join('\n'));
