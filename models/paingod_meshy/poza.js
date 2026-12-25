// node poza.js : joints for glb_pose.js; writes noga0.json, noga1.json (left, right leg, already mirrored front to back by uklad.js) and nogi_cel.json (target joints)
const fs=require('fs'),SC=32,a=(L,name,f0,f1,t0,t1,r,bones)=>L.push({name,from:[f0,f1],to:[t0,t1],r,bones});
const leg=(f,b,F,Q)=>{const L=[];[['udo',.1,[b]],['podudzie',.07,[b+1]],['ostrze',.06,[b+2]]].forEach(([n,r,q],k)=>a(L,n,F[k],F[k+1],Q[k],Q[k+1],r,q));fs.writeFileSync(f,JSON.stringify({scale:SC,smooth:22,segs:L},null,1));return Q;};
const L=[leg('noga0.json',0,[[.17,.07,-.02],[.32,-.15,-.255],[.21,-.285,-.03],[.31,-.779,-.25]],[[8.6,-1,.8],[11.3,-12.42,-1.48],[11.5,-7.54,10.37],[9.2,-27.8,5.8]]),leg('noga1.json',3,[[-.1,.07,-.02],[-.215,-.12,-.24],[-.175,-.245,.005],[-.24,-.684,-.15]],[[-2.1,-1,.8],[-5.5,-12.49,-1.58],[-4.5,-7.71,10.62],[-3.2,-28.1,4.4]])];
fs.writeFileSync('nogi_cel.json',JSON.stringify(L));
