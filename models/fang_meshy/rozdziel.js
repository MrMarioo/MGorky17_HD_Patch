const fs=require('fs'),{readChunks,parseObject}=require('../../Gorky17_mod/tools/msh_smooth.js');
const c=readChunks(fs.readFileSync('../orig/fang.msh')),I=c.map((x,i)=>x.type===4?i:-1).filter(i=>i>=0);
['pancerz_oryg.obj','cialo_oryg.obj'].forEach((f,n)=>{const i=I[n],o=parseObject(c[i].raw,c[i+1].raw,c[i+2].raw,c[i+3].raw);
fs.writeFileSync(f,o.verts.map(v=>'v '+v.p.join(' ')).join('\n')+'\n'+o.verts.map(v=>'vt '+v.uv[0]+' '+(1-v.uv[1])).join('\n')+'\n'+o.faces.map(t=>'f '+t.map(k=>(k+1)+'/'+(k+1)).join(' ')).join('\n')+'\n');console.log(f,o.faces.length);});
