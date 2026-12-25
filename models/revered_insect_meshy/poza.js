// node poza.js : joints for glb_pose.js in game scale; writes poza.json (body) and noga0..3.json (left front, left rear, right front, right rear) with the target line used by zloz.js
const fs=require('fs'),S=[],a=(name,f0,f1,t0,t1,r,bones,o={})=>S.push({name,from:[f0,f1],to:[t0,t1],r,bones,...o}),chain=(p,F,Q)=>p.forEach(([n,r,b,o],k)=>a(n,F[k],F[k+1],Q[k],Q[k+1],r,b,o));
const sub=(p,q)=>p.map((x,k)=>x-q[k]),dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2],cr=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]],un=p=>{const l=Math.hypot(...p);return p.map(x=>x/l);},arc=(p,q)=>v=>{const x=cr(p,q),c=dot(p,q),w=cr(x,v),d=dot(x,v);return v.map((e,k)=>e*c+w[k]+x[k]*d/(1+c));},ang=(p,q,x)=>Math.atan2(dot(cr(p,q),x),dot(p,q));
a('glowa',[0,18.3,13.1],[0,18.35,-6.3],[0,13.75,13.1],[-.95,12.2,-6.5],1.6,[19,20,21,22,23,24],{th:.97,extra:[[[0,20,12.6],[0,20.2,-6],2.1]]});
chain([['szyja',1.3,[19,5,6,13],{th:1.25}]],[[0,18.3,5.3],[0,16.2,5.4]],[[-.42,13.15,4.8],[-.45,11.4,5.4]]);
chain([['klatka',2.3,[5,4,19,6,13,25]],['brzuch',2.2,[4,3,5,26],{th:.95,extra:[[[0,8.5,6.8],[0,6.4,7.2],1]]}]],[[0,16.2,5.4],[0,11.6,5.4],[0,8.2,5.7]],[[-.45,11.4,5.4],[-.55,6.75,5.9],[-.75,3.9,4.2]]);
chain([['miednica',2.6,[0,3,1],{th:.72}],['ogon 1',1.6,[1,0],{th:.8}],['ogon 2',1.3,[1,2],{th:.85}],['ogon 3',1,[2,1],{th:.85}]],[[0,6.5,6.2],[0,6.6,1],[0,6.8,-2.8],[0,5.9,-7.6],[0,4.95,-12.4]],[[-.75,2.7,2.7],[-.7,2.3,-1.9],[-.6,2.1,-4.9],[-1.25,2.65,-8.6],[-2.4,2.4,-12.4]]);
chain([['P ramie',1.3,[7,6,5,8]],['P przedramie',1.1,[8,9,7]],['P dlon',1.2,[10,9,11]]],[[-3,16.3,5.1],[-6.6,13.95,4.4],[-9.15,11.1,5.9],[-9.45,8.9,6.6]],[[-2.95,11.8,4.9],[-4.3,8.7,4.1],[-4.85,5.9,6.1],[-5.05,4,7.3]]);
chain([['L ramie',1.3,[14,13,5,15]],['L przedramie',1.1,[15,14,16]],['L dlon',1.2,[16,15]]],[[3,16.3,5.2],[6.2,12.7,6],[4.6,12.2,9.5],[3.5,12,11.4]],[[2.05,11.8,6.3],[2.95,8.55,7],[3.3,7.85,10.3],[3.45,7.4,12.1]]);
fs.writeFileSync('poza.json',JSON.stringify({scale:1,smooth:30,segs:S}).replace(/\{"name"/g,'\n{"name"'));
// source: hip, top of the arch, knee, tip; target: hip, knee, lower joint, tip
const L=[
 {b:[33,34,35],f:[[3.28,6.46,5.9],[4.9,7.95,6.45],[7.9,5.9,8.6],[8.75,0,9.75]],t:[[.9,2.8,2],[4.55,5.2,-.55],[6,2.1,-1.25],[6.2,0,-1.1]],th:.92},
 {b:[36,37,38],f:[[3.27,6.44,2.64],[4.6,7.4,1.8],[7.5,5.5,-.9],[8.4,.15,-2.3]],t:[[.5,2.6,-1],[3.5,2.45,.4],[4.65,.85,2],[5.5,0,2.9]],th:.75},
 {b:[27,28,29],f:[[-3.28,6.55,6.03],[-4.8,8.05,6.95],[-8,5.9,9],[-8.75,-.1,10]],t:[[-2.5,2.4,1.6],[-7.3,2.9,6.2],[-9.1,1,8.7],[-10,-.1,10.2]],th:.95},
 {b:[30,31,32],f:[[-3.27,6.54,2.49],[-4.6,7.5,1.7],[-7.5,5.6,-.8],[-8.4,.2,-2.3]],t:[[-1.6,2.3,-1],[-4.8,3.7,-4.8],[-5.1,1.35,-5.2],[-4.9,0,-4.6]],th:.78}];
L.forEach((l,h)=>{const[f0,f1,f2,f3]=l.f,[t0,t1,,t3]=l.t,q=Math.hypot(...sub(f1,f0)),w=Math.hypot(...sub(f2,f1)),tm=t0.map((x,k)=>x+(t1[k]-x)*q/(q+w)),ns=un(cr(sub(f2,f0),sub(f3,f2))),nt=un(cr(sub(t1,t0),sub(t3,t1))),segs=[['biodro',f0,f1,t0,tm],['udo',f1,f2,tm,t1],['golen',f2,f3,t1,t3]].map(([name,p,r,u,v])=>{const d=un(sub(r,p)),e=un(sub(v,u)),o=arc(d,e)(ns),pl=(x,m)=>un(x.map((c,k)=>c-m[k]*dot(x,m)));return{name,from:[p,r],to:[u,v],r:1.2,bones:l.b,th:l.th,twist:+(ang(pl(o,e),pl(nt,e),e)*57.3).toFixed(1)};});
 fs.writeFileSync('noga'+h+'.json',JSON.stringify({scale:1,smooth:40,segs,line:l.t,leg:l.b}));console.log('noga',h,segs.map(s=>s.name+' '+(Math.hypot(...sub(s.to[1],s.to[0]))/Math.hypot(...sub(s.from[1],s.from[0]))).toFixed(2)+' skret '+s.twist).join(', '));});
