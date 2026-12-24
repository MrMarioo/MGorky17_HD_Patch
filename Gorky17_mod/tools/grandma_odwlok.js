// node grandma_odwlok.js in.msh orig.msh out.msh [s0=0] [s1=18] - Grandma: odwlok (punkty tylko na kosciach 0 i 1) dostaje plynne przejscie
// 0 -> 1 wzdluz osi srodek kosci 0 -> srodek kosci 1 (z oryginalu), zeby przy podwinieciu w ataku nie zapadal sie w siebie.
// MAXW=0.5: koniec odwloka idzie najwyzej w polowie za koscia 1 (nowy odwlok jest grubszy, przy pelnym podwinieciu wchodzi w siebie).
'use strict';const fs=require('fs'),{readChunks,parseObject,writeObject}=require('./msh_smooth.js');const[inp,orig,out,a='0',b='18']=process.argv.slice(2),S0=+a,S1=+b;
const L=f=>{const c=readChunks(fs.readFileSync(f)),i=c.findIndex(x=>x.type===4);return[c,i,parseObject(c[i].raw,c[i+1].raw,c[i+2].raw,c[i+3].raw)];};
const[ch,at,o]=L(inp),[, ,og]=L(orig);const cen=b=>{const v=og.verts.filter(v=>v.w.reduce((a,x)=>x[1]>a[1]?x:a)[0]===b);return[0,1,2].map(k=>v.reduce((s,x)=>s+x.p[k],0)/v.length);};
const c0=cen(0),c1=cen(1),d=c1.map((x,k)=>x-c0[k]),l=Math.hypot(...d),u=d.map(x=>x/l);let n=0;
for(const v of o.verts){if(!v.w.length||!v.w.every(([b])=>b===0||b===1))continue;const s=(v.p[0]-c0[0])*u[0]+(v.p[1]-c0[1])*u[1]+(v.p[2]-c0[2])*u[2];let t=Math.min(1,Math.max(0,(s-S0)/(S1-S0)));t=t*t*(3-2*t)*(+(process.env.MAXW||1));
 v.w=[[0,100*(1-t)],[1,100*t]].filter(x=>x[1]>0.5);const z=v.w.reduce((a,x)=>a+x[1],0);v.w=v.w.map(([b,x])=>[b,x*100/z]);n++;}
const w=writeObject(o);fs.writeFileSync(out,Buffer.concat(ch.map((x,i)=>i>=at&&i<at+4?w[x.type]:x.raw)));console.log('punkty odwloka',n);
