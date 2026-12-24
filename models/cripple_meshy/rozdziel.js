const fs=require('fs'),{readChunks,parseObject}=require('../../Gorky17_mod/tools/msh_smooth.js');
const c=readChunks(fs.readFileSync('../orig/cripple.msh')),i=c.findIndex(x=>x.type===4),o=parseObject(c[i].raw,c[i+1].raw,c[i+2].raw,c[i+3].raw);
const only=b=>t=>t.every(k=>o.verts[k].w.every(w=>w[0]===b||!w[1])),loose=[15,16,17,18].map(only);
const save=(f,F)=>{const m=new Map();F.flat().forEach(k=>{if(!m.has(k))m.set(k,m.size+1);});const K=[...m.keys()];fs.writeFileSync(f,K.map(k=>'v '+o.verts[k].p.join(' ')).join('\n')+'\n'+K.map(k=>'vt '+o.verts[k].uv[0]+' '+(1-o.verts[k].uv[1])).join('\n')+'\n'+F.map(t=>'f '+t.map(k=>m.get(k)+'/'+m.get(k)).join(' ')).join('\n')+'\n');console.log(f,F.length);};
save('cialo_oryg.obj',o.faces.filter(t=>!loose.some(g=>g(t))));
save('dzialko_oryg.obj',o.faces.filter(loose[0]));
save('kolo_oryg.obj',o.faces.filter(loose[3]));
