// node czesci6.js : six-view sheet of the original with the jaw opened, so both jaws come out as separate parts; the opening is saved in rozsuniecie.json
const A=require('../../tools/anim_lib.js'),fs=require('fs'),cp=require('child_process'),O=A.load('../orig_all/paingod.msh'),TX='../../textures/out_all/paingod.png';
const R=JSON.parse(process.env.R||'null')||[{bones:[8],at:[3.2,11,9.6],deg:20}];fs.writeFileSync('rozsuniecie.json',JSON.stringify(R));
// rotation about the side axis (x) through the jaw hinge, in degrees
const pose=v=>{let p=v.p;for(const r of R){const t=v.w.reduce((s,w)=>s+(r.bones.includes(w[0])?w[1]:0),0)/100*r.deg*Math.PI/180,y=v.p[1]-r.at[1],z=v.p[2]-r.at[2],c=Math.cos(t),s=Math.sin(t);p=[p[0],p[1]+r.at[1]+y*c-z*s-v.p[1],p[2]+r.at[2]+y*s+z*c-v.p[2]];}return p;};
let V='',U='',F='',b=1;for(const q of O){for(const v of q.verts){V+='v '+pose(v).join(' ')+'\n';U+='vt '+v.uv[0]+' '+(1-v.uv[1])+'\n';}for(const t of q.faces)F+='f '+t.map(i=>(i+b)+'/'+(i+b)).join(' ')+'\n';b+=q.verts.length;}fs.writeFileSync('paingod_cialo.obj',V+U+F);
cp.execFileSync('node',['../../tools/obj_preview_tex.js','paingod_cialo6.png',TX,'paingod_cialo.obj','--grid6','--cams','0,0.12,0,0;1.5708,0.12,0,1;3.1416,0.12,0,2;0.5,0.6,1,0;-1.0,0.35,1,1;3.7,0.6,1,2'],{env:{...process.env,ZOOM:'0.98'}});
