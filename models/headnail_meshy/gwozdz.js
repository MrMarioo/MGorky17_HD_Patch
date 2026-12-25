// node gwozdz.js mirrored.glb out.glb : Meshy made a third nail sticking out of the mouth; everything in front of the lips collapses onto the end of its shaft
const fs=require('fs'),[i,o]=process.argv.slice(2),b=fs.readFileSync(i),jl=b.readUInt32LE(12),J=JSON.parse(b.toString('utf8',20,20+jl)),A=J.accessors[J.meshes[0].primitives[0].attributes.POSITION],a=28+jl+(J.bufferViews[A.bufferView].byteOffset||0)+(A.byteOffset||0);let n=0;
for(let k=0;k<A.count;k++){const q=a+k*12,x=b.readFloatLE(q),y=b.readFloatLE(q+4),z=b.readFloatLE(q+8);if(z>.4&&y<.614&&Math.abs(x+.03)<.08){b.writeFloatLE(-.03,q);b.writeFloatLE(.587,q+4);b.writeFloatLE(.4,q+8);n++;}}
fs.writeFileSync(o,b);console.log('usuniety gwozdz, punkty',n);
