// node zloz.js body.msh scythe.msh out.msh  - object 0 = scythe (bone 17), object 1 = body; UVs moved into the shared atlas
const fs=require('fs'),{readChunks,parseObject,writeObject}=require('../../tools/msh_smooth.js');const[b,s,o]=process.argv.slice(2),rd=f=>readChunks(fs.readFileSync(f)),c=rd(b),d=rd(s),at=c.map((x,k)=>x.type===4?k:-1).filter(k=>k>=0),as=d.findIndex(x=>x.type===4);
const P=(c,k)=>parseObject(c[k].raw,c[k+1].raw,c[k+2].raw,c[k+3].raw),B=P(c,at[1]),K=P(d,as);
B.verts.forEach(v=>v.uv=v.uv.map(x=>x*.75));K.verts.forEach(v=>{v.uv=v.uv.map(x=>.75+x*.25);v.w=[[17,100]];});
const w=[writeObject(K),writeObject(B)];fs.writeFileSync(o,Buffer.concat(c.map((x,k)=>{for(const n of[0,1])if(k>=at[n]&&k<at[n]+4)return w[n][x.type];return x.raw;})));console.log('kosa',K.faces.length,'cialo',B.faces.length,'suma wag',B.verts[0].w.reduce((t,e)=>t+e[1],0));
