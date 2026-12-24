const fs=require('fs');const [i,o,x,y,z,r]=process.argv.slice(2);const c=[+x,+y,+z],R=+r,L=fs.readFileSync(i,'utf8').split('\n'),rest=fs.readFileSync(i+'.rest.obj','utf8').split('\n').filter(l=>l.startsWith('v ')).map(l=>l.split(' ').slice(1).map(Number));
fs.writeFileSync(o,L.filter(l=>l[0]!=='f'||l.split(' ').slice(1).some(s=>{const p=rest[parseInt(s)-1];return Math.hypot(...p.map((q,k)=>q-c[k]))<R;})).join('\n'));
const u=new Set();
