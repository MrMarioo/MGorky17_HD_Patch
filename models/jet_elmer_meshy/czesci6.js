// node czesci6.js : six-view sheets of the original body (object 2) and of one shoulder block (object 0)
const A=require('../../tools/anim_lib.js'),fs=require('fs'),cp=require('child_process'),O=A.load('../orig/jet_elmer.msh'),TX='../../textures/out_all/jet_elmer.png';
const go=(n,k,cams)=>{const o=O[k];let V='',U='',F='';for(const v of o.verts){V+='v '+v.p.join(' ')+'\n';U+='vt '+v.uv[0]+' '+(1-v.uv[1])+'\n';}for(const f of o.faces)F+='f '+f.map(q=>(q+1)+'/'+(q+1)).join(' ')+'\n';fs.writeFileSync(n+'.obj',V+U+F);cp.execFileSync('node',['../../tools/obj_preview_tex.js',n+'6.png',TX,n+'.obj','--grid6','--cams',cams]);};
go('jet_elmer_cialo',2,'0,0.12,0,0;1.5708,0.12,0,1;3.1416,0.12,0,2;0.5,0.7,1,0;1.5708,0.7,1,1;3.7,0.7,1,2');
go('jet_elmer_blok',0,'0,0.12,0,0;1.5708,0.12,0,1;3.1416,0.12,0,2;0.6,0.5,1,0;-1.5708,0.12,1,1;3.9,0.6,1,2');
