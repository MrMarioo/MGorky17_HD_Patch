'use strict';
const fs = require('fs');
let s = fs.readFileSync('build_icons.js', 'utf8');
const cut = (a, b) => {
    const n = s.split(a).length;
    if (n !== 2)
        throw Error('brak/dwuznaczne ' + a.slice(0, 50) + ' ' + n);
    s = s.replace(a, () => b);
};
s = s.slice(0, s.indexOf('// archive'));
cut("fs.mkdirSync('nowe_spr',{recursive:true});", '');
s = s.replace("'../tools/spr_lib.js'", "'../../tools/spr_lib.js'");
cut("const spr=L.read(fs.readFileSync('orig/icons__'+name+'.spr'))",
    "const HW=[];const spr=L.read(fs.readFileSync('orig/icons__'+name+'.spr'))");
cut("T=sharp(warp(I,f.w,f.h,sx,sy,ox,oy),.25);", "T=sharp(warp(I,f.w,f.h,sx,sy,ox,oy),.25);HW.push([sx,sy,ox,oy]);");
cut("T=q;if(por&&i===3)",
    "T=q;HW.push([sx*r[1],sy*r[1],ox+r[2]*sx,por?Math.min(oy+r[3]*sy,nb[3]-f.h*sy*r[1]):oy+r[3]*sy]);if(por&&i===3)");
cut("info+='(wg ramki)';",
    "info+='(wg ramki)';HW.push([z,z,(nb[0]+nb[2])/2-(b[0]+b[2])/2*z,(nb[1]+nb[3])/2-(b[1]+b[3])/2*z]);");
cut("fs.writeFileSync('nowe_spr/icons__'+name+'.spr',buf);", "HD(name,por,I,HW,chk,buf);");
const K = 3, D = '../game_tests/dat_n/', out = [];
fs.mkdirSync('hd/hdi', {recursive : true});
const hash = b => {
    let o = b.readUInt32LE(12), w = b.readUInt16LE(16), h = b.readUInt16LE(18), x = 2166136261;
    for (let y = 0; y < h; y++) {
        const n = w & 0x8000 ? w & 0x7fff : b.readUInt16LE(o);
        for (let i = 0; i < n; i++, o += 2)
            x = Math.imul(x ^ b.readUInt16LE(o), 16777619) >>> 0;
    }
    return x || 1;
};
global.HD = (name, por, I, HW, chk, buf) => {
    const g = fs.readFileSync(D + name + '.spr'), same = g.equals(buf);
    const parts = [ Buffer.from('HDI2'), Buffer.alloc(4), g.subarray(0, 32), Buffer.alloc(4) ];
    parts[1].writeUInt32LE(chk.fr.length);
    parts[3].writeUInt32LE(hash(g));
    const W = global.WARP, SH = global.SHARP, RC = global.RECOL;
    let min = 9;
    HW.forEach(([ sx, sy, ox, oy ], i) => {
        const f = chk.fr[i];
        min = Math.min(min, 9);
        let T = W(I, f.w * K, f.h * K, sx / K, sy / K, ox, oy);
        if (por && i === 3)
            T = RC(T, [ [ .3, .3, .3 ], [ .55, .55, .55 ], [ .15, .15, .15 ], [ 0, 0, 0 ] ]);
        if (sx / K > 1.1)
            T = SH(T, .25);
        const w = T.w, h = T.h, o = Buffer.alloc(w * h * 4);
        for (let q = 0; q < w * h; q++) {
            const A = T.p[q * 4 + 3];
            if (A < .004)
                continue;
            for (let e = 0; e < 3; e++)
                o[q * 4 + 2 - e] = Math.min(255, Math.round(T.p[q * 4 + e] / A * 255));
            o[q * 4 + 3] = Math.min(255, Math.round(A * 255));
        }
        const c = Buffer.from(o);
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const q = (y * w + x) * 4;
                if (o[q + 3])
                    continue;
                let n = 0, t = [ 0, 0, 0 ];
                for (let a = -1; a < 2; a++)
                    for (let b = -1; b < 2; b++) {
                        const X = x + a, Y = y + b;
                        if (X < 0 || Y < 0 || X >= w || Y >= h)
                            continue;
                        const j = (Y * w + X) * 4;
                        if (o[j + 3]) {
                            n++;
                            for (let e = 0; e < 3; e++)
                                t[e] += o[j + e];
                        }
                    }
                if (n)
                    for (let e = 0; e < 3; e++)
                        c[q + e] = t[e] / n;
            }
        const hd = Buffer.alloc(12);
        hd.writeUInt32LE(f.w);
        hd.writeUInt32LE(f.h, 4);
        hd.writeUInt32LE(K, 8);
        parts.push(hd, c);
    });
    fs.writeFileSync('hd/hdi/' + name + '.hdi', Buffer.concat(parts));
    out.push({name, same, gest : HW.map(v => +(v[0]).toFixed(2))});
};
s = s.replace("if(process.argv[2]==='reg')",
    "global.WARP=warp;global.SHARP=sharp;global.RECOL=recol;if(process.argv[2]==='reg')");
new Function('require', 'process', s)(m => require(m), {argv : [], exit : process.exit});
console.log(
    'ikon', out.length, 'mala inna niz w grze:', out.filter(o => !o.same).map(o => o.name).join(', ') || 'zadna');
const a = out.flatMap(o => o.gest.slice(0, 1)), b = out.flatMap(o => o.gest.slice(1));
const med = v => v.sort((x, y) => x - y)[v.length >> 1];
console.log('pikseli zrodla na piksel gry: duze mediana', med(a), 'min', Math.min(...a), ' male mediana', med(b), 'min',
    Math.min(...b));
