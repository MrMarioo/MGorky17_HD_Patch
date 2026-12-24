// node zloz.js armour.msh figure.msh out.msh : object 0 from the first file, object 1 from the second
const fs=require('fs'),{readChunks}=require('../../tools/msh_smooth.js'),[a,b,o]=process.argv.slice(2),R=f=>{const c=readChunks(fs.readFileSync(f));return[c,c.map((x,k)=>x.type===4?k:-1).filter(k=>k>=0)];},[A,ia]=R(a),[B,ib]=R(b);
fs.writeFileSync(o,Buffer.concat(A.map((x,k)=>k>=ia[1]&&k<ia[1]+4?B[ib[1]+k-ia[1]].raw:x.raw)));
