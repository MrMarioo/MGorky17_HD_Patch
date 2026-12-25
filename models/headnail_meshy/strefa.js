// shared mouth layout, in posed game coordinates: lip gap centre YM, half height HG
const sm=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);},YM=9.72,HG=.3;
const side=p=>sm(-.1,.7,p[2])*sm(2.2,1.75,Math.abs(p[0])),corner=p=>sm(.7,1.25,p[2])*sm(1.75,1.35,Math.abs(p[0]));
module.exports={sm,YM,HG,side,corner,PLATE:new Set(['plata L','plata P']),BELLY:new Set(['biodra','brzuch','klatka','L udo','P udo'])};
