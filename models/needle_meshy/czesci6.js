// node czesci6.js : six-view sheet of the original with both arms swung outwards, so the needles stay clear of the shin spikes; the swing is saved in rozsuniecie.json
const A=require('../../tools/anim_lib.js'),fs=require('fs'),cp=require('child_process'),O=A.load('../orig_all/needle.msh'),TX='../../textures/out_all/neddle2.png';
const R=JSON.parse(process.env.R||'null')||[{bones:[9,10],at:[5.5,-6.3,-1.8],deg:16},{bones:[12,13],at:[-3.6,-6.3,-1.9],deg:-16}];fs.writeFileSync('rozsuniecie.json',JSON.stringify(R));
// rotation about the front axis (z) through the shoulder, in degrees
const pose=v=>{let p=v.p;for(const r of R){const t=v.w.reduce((s,w)=>s+(r.bones.includes(w[0])?w[1]:0),0)/100*r.deg*Math.PI/180,x=v.p[0]-r.at[0],y=v.p[1]-r.at[1],c=Math.cos(t),s=Math.sin(t);p=[p[0]+r.at[0]+x*c-y*s-v.p[0],p[1]+r.at[1]+x*s+y*c-v.p[1],p[2]];}return p;};
let V='',U='',F='',b=1;for(const q of O){for(const v of q.verts){V+='v '+pose(v).join(' ')+'\n';U+='vt '+v.uv[0]+' '+(1-v.uv[1])+'\n';}for(const t of q.faces)F+='f '+t.map(i=>(i+b)+'/'+(i+b)).join(' ')+'\n';b+=q.verts.length;}fs.writeFileSync('needle_cialo.obj',V+U+F);
cp.execFileSync('node',['../../tools/obj_preview_tex.js','needle_cialo6.png',TX,'needle_cialo.obj','--grid6','--cams','0,0.12,0,0;1.5708,0.12,0,1;3.1416,0.12,0,2;0.5,0.6,1,0;-1.0,0.35,1,1;3.7,0.6,1,2'],{env:{...process.env,ZOOM:'0.92'}});
