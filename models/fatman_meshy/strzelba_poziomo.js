const fs=require('fs'),L=fs.readFileSync('strzelba_oryg.obj','utf8').split('\n'),P=L.filter(l=>l.startsWith('v ')).map(l=>l.split(' ').slice(1).map(Number));
const s=[...P].sort((a,b)=>b[2]-a[2]),z0=s[0][2],z1=s[s.length-1][2],avg=A=>[0,1,2].map(k=>A.reduce((q,p)=>q+p[k],0)/A.length);
const near=t=>avg(P.filter(p=>Math.abs((z0-p[2])/(z0-z1)-t)<.12)),d=(a,b)=>a.reduce((q,x,k)=>q+x*b[k],0),n=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);};
const M=near(0),B=near(.55),X=n(M.map((x,k)=>x-B[k])),u=[0,1,0],Y=n(u.map((x,k)=>x-d(u,X)*X[k])),Z=[X[1]*Y[2]-X[2]*Y[1],X[2]*Y[0]-X[0]*Y[2],X[0]*Y[1]-X[1]*Y[0]];
let i=0;fs.writeFileSync('strzelba_poziomo.obj',L.map(l=>l.startsWith('v ')?'v '+[X,Y,Z].map(a=>d(P[i],a)).join(' ')+(i++,''):l).join('\n'));
