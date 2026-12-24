const fs=require('fs'),p='../../tools/hound_reka.js';let s=fs.readFileSync(p,'utf8');const a="console.log('usuwane tr.'";if(s.split(a).length!==2)throw 1;
s=s.replace(a,`{const seen=new Uint8Array(L.length);for(let i=0;i<L.length;i++)if(!L[i]&&!seen[i]){const st=[i],q=[];seen[i]=1;while(st.length){const c=st.pop(),f=o.faces[c];q.push(c);for(let k=0;k<3;k++){const a=w[f[k]],b=w[f[(k+1)%3]];for(const j of em.get(a<b?a+','+b:b+','+a))if(!L[j]&&!seen[j]){seen[j]=1;st.push(j);}}}if(q.length<200){console.log('luzny odlamek',q.length);for(const c of q)L[c]=1;}}}
// czysta skora: srodek najwiekszego (w teksturze) trojkata zostajacego przedramienia
{let m=0;o.faces.forEach((f,i)=>{if(L[i]||!f.every(a=>arm(V[a]))||cen[i][1]<1.2||cen[i][1]>4)return;const u=f.map(a=>V[a].uv),A=Math.abs((u[1][0]-u[0][0])*(u[2][1]-u[0][1])-(u[2][0]-u[0][0])*(u[1][1]-u[0][1]));if(A>m){m=A;global.UV0=[0,1].map(k=>(u[0][k]+u[1][k]+u[2][k])/3);global.UR=Math.sqrt(A)*.3;}});console.log('uv',UV0,UR);}
`+a);
s=s.replace("u0=best.length===2?best:R[0].uv,sc=+(process.env.S||.012)","u0=UV0,sc=UR/rad");fs.writeFileSync(p,s);
