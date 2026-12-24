// krawedzie i trojkaty laczace kosci: oryginal i nowy
const fs=require('fs'),{readChunks,parseObject}=require('../../tools/msh_smooth.js');for(const f of ['../orig_all/garcia.msh','../raw_all/gfx_3d/garcia.msh']){const c=readChunks(fs.readFileSync(f)),i=c.findIndex(x=>x.type===4),o=parseObject(c[i].raw,c[i+1].raw,c[i+2].raw,c[i+3].raw),d=v=>v.w.reduce((m,x)=>x[1]>m[1]?x:m,[-1,-1])[0],M=new Map(),cnt={},mix={};
o.verts.forEach(v=>{const b=d(v);cnt[b]=(cnt[b]||0)+1;if(v.w.some(x=>x[0]===17)&&v.w.length>1)mix[v.w.map(x=>x[0]).sort((a,b)=>a-b).join('+')]=(mix[v.w.map(x=>x[0]).sort((a,b)=>a-b).join('+')]||0)+1;});
for(const t of o.faces){const s=[...new Set(t.map(a=>d(o.verts[a])))].sort((a,b)=>a-b);if(s.length>1){const k=s.join('-');M.set(k,(M.get(k)||0)+1);}}
console.log(f,'\n kosci',JSON.stringify(cnt),'\n mieszane z 17',JSON.stringify(mix),'\n trojkaty laczace',[...M].sort((a,b)=>b[1]-a[1]).map(x=>x.join(':')).join(' '));}
