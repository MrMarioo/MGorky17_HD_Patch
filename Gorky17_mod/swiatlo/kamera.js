// Kamera planszy 01__port_truck, odczytana z pamieci gry 2026-12-21 (kamera_truck.bin = 0x5B2A00..0x5B2B00 przy przewinieciu 0,122).
// Rzut jak w grze 0x496760: swiat*0.0057 (x, z, y) -> macierz 0x5B2A60 + 0x5B2A50 -> ekran 640x480; tlo = ekran + przewiniecie.
// Glebia tla (.zbf) na ziemi: zbf = 242980.1 + 244216.4*Zc (sredni blad 74, ponizej skoku 256). Ziemia: z = -152.
const fs=require('fs'),m=fs.readFileSync(__dirname+'/kamera_truck.bin'),F=o=>m.readFloatLE(o);
const M=[...Array(9)].map((_,i)=>F(0x60+4*i)),T=[0,1,2].map(i=>F(0x50+4*i)),S=.0057,SX=0,SY=122;
const inv=(()=>{const[a,b,c,d,e,f,g,h,i]=M,A=e*i-f*h,B=-(d*i-f*g),C=d*h-e*g,D=a*A+b*B+c*C;return[A,-(b*i-c*h),b*f-c*e,B,a*i-c*g,-(a*f-c*d),C,-(a*h-b*g),a*e-b*d].map(x=>x/D);})();
exports.zc=z=>(z-242980.1)/244216.4;
exports.proj=w=>{const A=S*w[0],B=S*w[2],C=S*w[1],X=A*M[0]+B*M[1]+C*M[2]+T[0],Y=A*M[3]+B*M[4]+C*M[5]+T[1],Z=A*M[6]+B*M[7]+C*M[8]+T[2],k=-1/Z;return[(k*X+1)*320+SX,(-k*Y+1)*240+SY,Z];};
exports.unproj=(u,v,Z)=>{const x=u-SX,y=v-SY,X=-(x/320-1)*Z,Y=-(1-y/240)*Z,q=[X-T[0],Y-T[1],Z-T[2]],a=[0,1,2].map(r=>inv[r*3]*q[0]+inv[r*3+1]*q[1]+inv[r*3+2]*q[2]);return[a[0]/S,a[2]/S,a[1]/S];};
exports.M=M;exports.T=T;exports.ziemia=-152;
