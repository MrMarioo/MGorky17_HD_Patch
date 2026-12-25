// writes poza.json for glb_pose.js: hub placed around the pivot of the eye and lids, six limbs carried from the centre lines of the Meshy body (osie_glb.json) to those of the original (osie_orig.json)
const fs=require('fs'),SC=36.6,HB=24,S=[],a=(name,f0,f1,t0,t1,r,bones,o={})=>S.push({name,from:[f0,f1],to:[t0,t1],r,bones,...o});
const sub=(p,q)=>p.map((x,k)=>x-q[k]),dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2],cr=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]],un=p=>{const l=Math.hypot(...p);return p.map(x=>x/l);};
// hub: uniform scale, middle of the socket mouth on the middle of the original opening
const H=p=>[.5+p[0]*HB,-5.45+(p[1]-.003)*HB,7.15+(p[2]-.17)*HB],h0=[0,-.12,-.11],h1=[0,.27,-.11];
a('srodek',h0,h1,H(h0),H(h1),.2,[0,1,2,3,4,5,20,6,13,21,28,35,36,44,45],{th:HB/SC,extra:[[[0,.003,0],[0,.003,.19],.13],[[0,.16,-.25],[0,.18,.08],.16]]});
const G=JSON.parse(fs.readFileSync('osie_glb.json','utf8')),O=JSON.parse(fs.readFileSync('osie_orig.json','utf8')),near=(L,t)=>L.reduce((p,c)=>Math.hypot(...sub(c.tip,t))<Math.hypot(...sub(p.tip,t))?c:p);
// points from the hip to the tip; lines are cut where the level sets open into the body
const upto=(L,root,rm)=>{const e=L.line.findIndex((x,k)=>k>3&&x[3]>rm),P=L.line.slice(1,e<0?undefined:e),d=P.map(p=>Math.hypot(...sub(p,root))),m=d.indexOf(Math.min(...d));return[L.tip,...P.slice(0,m).map(x=>x.slice(0,3)),root].reverse();};
// g moves features along the limb: a point at u of the target is taken from u-g*sin(pi*u) of the source
const spl=(P,N,g=0)=>{const D=[];for(let i=0;i<P.length-1;i++){const p0=P[i-1]||P[i].map((x,k)=>2*x-P[i+1][k]),p1=P[i],p2=P[i+1],p3=P[i+2]||p2.map((x,k)=>2*x-p1[k]);for(let s=0;s<20;s++){const t=s/20;D.push(p1.map((_,k)=>.5*(2*p1[k]+(p2[k]-p0[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t*t+(3*p1[k]-p0[k]-3*p2[k]+p3[k])*t*t*t)));}}D.push(P[P.length-1]);const L=[0];for(let i=1;i<D.length;i++)L.push(L[i-1]+Math.hypot(...sub(D[i],D[i-1])));return Array.from({length:N+1},(_,q)=>{const x=(q/N-g*Math.sin(Math.PI*q/N))*L[L.length-1];let i=1;while(i<L.length-1&&L[i]<x)i++;const f=(x-L[i-1])/(L[i]-L[i-1]);return D[i-1].map((v,k)=>v+f*(D[i][k]-v));});};
const split=(P,e)=>{const d=P.map(p=>Math.hypot(...sub(p,e))),m=d.indexOf(Math.min(...d));return[[...P.slice(0,m),e],[e,...P.slice(m+1)]];};
const arc=(p,q)=>v=>{const x=cr(p,q),c=dot(p,q),w=cr(x,v),d=dot(x,v);return v.map((e,k)=>e*c+w[k]+x[k]*d/(1+c));},ang=(p,q,x)=>Math.atan2(dot(cr(p,q),x),dot(p,q));
const rad=(L,p)=>L.line.reduce((b,x)=>Math.hypot(...sub(x.slice(0,3),p))<Math.hypot(...sub(b.slice(0,3),p))?x:b)[3];
const limb=(n,gt,gr,ot,or,bones,tw=0,g0=0,ge,oe)=>{const g=near(G,gt),o=near(O,ot),P=upto(g,gr,ge?.13:.105),Q=upto(o,or,4.5);let A,B;Q[0]=H(gr).map((x,k)=>(x+or[k])/2);if(ge){const[p1,p2]=split(P,ge),[q1,q2]=split(Q,oe);A=[...spl(p1,4),...spl(p2,7).slice(1)];B=[...spl(q1,4),...spl(q2,7).slice(1)];}else{A=spl(P,10,g0);B=spl(Q,10);}
 const N=A.length-1,ds=A.slice(1).map((p,k)=>un(sub(p,A[k]))),dt=B.slice(1).map((p,k)=>un(sub(p,B[k])));let u=un(cr(ds[0],[.13,.31,.94])),v=arc(ds[0],dt[0])(u);const lg=X=>X.slice(1).reduce((s,p,k)=>s+Math.hypot(...sub(p,X[k])),0);
 console.log(n,'dlugosc',(lg(A)*SC).toFixed(1),'->',lg(B).toFixed(1),'koniec',g.tip.map(x=>(x*SC).toFixed(0)).join(),'->',o.tip.map(x=>x.toFixed(0)).join());
 for(let k=0;k<N;k++){if(k){u=arc(ds[k-1],ds[k])(u);v=arc(dt[k-1],dt[k])(v);}const roll=ang(arc(ds[k],dt[k])(u),v,dt[k])*57.3+tw*Math.min(1,(k+.6)/2),m=A[k].map((x,c)=>(x+A[k+1][c])/2),mt=B[k].map((x,c)=>(x+B[k+1][c])/2),r=rad(g,m),th=Math.max(.72,Math.min(1.05,rad(o,mt)/(r*SC)));a(n+' '+k,A[k],A[k+1],B[k],B[k+1],Math.max(.045,Math.min(.085,r*1.15)),k<2?[...bones,0]:bones,{th:+(k<1?.85:th).toFixed(2),twist:+roll.toFixed(1)});}};
const seq=(a,b)=>Array.from({length:b-a+1},(_,k)=>a+k);
limb('LP noga',[.72,-.89,.7],[.08,-.06,.02],[33.6,-40.4,16.1],[4,-4,1],seq(6,12),25,.09);
limb('LT noga',[.95,-.88,-.38],[.17,-.09,-.25],[25.4,-39,16],[6.17,-4.89,-.6],seq(13,19),88);
limb('PP noga',[-.73,-.9,.66],[-.08,-.06,.02],[-9.3,-42,28],[-4.2,-6.5,3.2],seq(21,27),12,.09);
limb('PT noga',[-.95,-.88,-.69],[-.17,-.09,-.25],[-32.3,-33.6,5.7],[-4.4,-7.27,2.29],seq(28,34),-115);
limb('L ramie',[.77,.12,.54],[.14,.25,-.25],[33.6,-10.5,-5.7],[4.9,.3,-.9],[...seq(44,52),5],25,0,[.5,.79,-.17],[17.6,19.2,-2.9]);
limb('P ramie',[-.75,-.26,.17],[-.16,.12,-.17],[-29.4,-20.8,1],[-5.1,-2.6,.2],[...seq(35,43),20],70,0,[-.58,.47,-.14],[-22.6,10.2,-3.6]);
fs.writeFileSync('poza.json',JSON.stringify({scale:SC,smooth:60,segs:S}).replace(/\{"name"/g,'\n{"name"'));
