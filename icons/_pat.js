const fs = require('fs');
let s = fs.readFileSync('build_icons_v1.js', 'utf8');
const R = (a, b) => {
    if (s.split(a).length !== 2)
        throw 'brak ' + a;
    s = s.replace(a, () => b);
};
R('function cell(S,x0,y0,x1,y1){',
    '// bron: roz usuwany wszedzie (szczeliny, przeswity), kolor brzegu brany z wnetrza przedmiotu\nfunction odroz(p,w,h){for(let i=0;i<w*h;i++){const o=i*4,k=Math.min(p[o],p[o+2])-p[o+1];if(p[o+3]&&k>0){p[o]-=k;p[o+2]-=k;}}\n const D=new Uint8Array(w*h).fill(99);let q=[];for(let i=0;i<w*h;i++)if(p[i*4+3]<.5){D[i]=0;q.push(i);}for(let d=1;d<=9;d++){const n=[];for(const i of q){const x=i%w,y=i/w|0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+a,Y=y+b;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X;if(D[j]===99){D[j]=d;n.push(j);}}}q=n;}\n const P=new Float32Array(p);for(let i=0;i<w*h;i++){if(D[i]<1||D[i]>4)continue;const x=i%w,y=i/w|0,c=[0,0,0];for(let a=-6;a<=6;a++)for(let b=-6;b<=6;b++){const X=x+a,Y=y+b;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X;if(D[j]<5||D[j]===0)continue;for(let k=0;k<3;k++)c[k]+=P[j*4+k];}\n  const o=i*4,L=(P[o]+P[o+1]+P[o+2])/3,s=(c[0]+c[1]+c[2])/3;const r=s>.05?c.map(v=>v/s):[1,1,1];if(P[o+2]<P[o+1]-.025*p[o+3]||P[o]<=P[o+1])continue;const e=[0,1,2].map(k=>Math.min(1.25,Math.max(.8,r[k])));for(let k=0;k<3;k++)p[o+k]=Math.min(p[o+3],L*e[k]);}}\nfunction cell(S,x0,y0,x1,y1,czysc){');
R(' // usun drobinki', ' if(czysc)odroz(p,w,h);\n // usun drobinki');
R('Math.round((cy+1)*ch)),nb=',
    'Math.round((cy+1)*ch),base.startsWith("bron")&&!["shocker","truncheon","medusashort","medusalong","blaster","fist"].includes(name)),nb=');
fs.writeFileSync('build_icons.js', s);
