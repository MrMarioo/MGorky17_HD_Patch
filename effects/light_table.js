// node light_table.js > ../lighting/gpu/ex_tab.h - light strength and centre (u,v) for every fire effect frame
const fs = require('fs'), path = require('path');
const s = fs.readFileSync(__dirname + '/../tools/g17tex.js', 'utf8');
const g = new Function('require', s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') +
                                      ';return {decode3df,parse3df};')(require);
const E = [ 'explosion1', 'explosion', 'molotov', 'kulaexpl', 'napalm', 'flame', 'flame2' ];
const raw = __dirname + '/../models/raw_all/gfx_3d/effects/';
const out = [ '// wygenerowane przez effects/light_table.js', 'static const float EX_K[7][100] = {' ],
      U = [ 'static const float EX_U[7][100] = {' ], V = [ 'static const float EX_V[7][100] = {' ];
for (const e of E) {
    const fr = fs.readFileSync(__dirname + '/orig/' + e + '/' + e + '.dsc', 'utf8')
                   .split(/\r?\n/)
                   .filter(l => /\.3df$/i.test(l))
                   .filter((v, i, a) => a.indexOf(v) === i);
    const k = Array(100).fill(0), u = Array(100).fill(.5), v = Array(100).fill(.5);
    for (const f of fr) {
        const p = fs.existsSync(raw + e + '/' + f) ? raw + e + '/' + f : __dirname + '/orig/' + e + '/' + f;
        const b = fs.readFileSync(p), H = g.parse3df(b);
        let W, Hh, I;
        if (H.fmt === 'argb4444') {
            let q = H.headerEnd;
            const m = b.toString('latin1', 0, q).match(/lod range: \d+ (\d+)/);
            const L = +m[1];
            const asp = H.asp;
            W = asp[0] >= asp[1] ? L : L * asp[0] / asp[1];
            Hh = asp[1] >= asp[0] ? L : L * asp[1] / asp[0];
            I = new Float32Array(W * Hh);
            for (let i = 0; i < W * Hh; i++) {
                const x = b.readUInt16BE(q + i * 2);
                I[i] = (x >> 12) / 15 * ((x >> 8 & 15) + (x >> 4 & 15) + (x & 15)) / 45;
            }
        } else {
            const t = g.decode3df(b);
            W = t.w;
            Hh = t.h;
            I = new Float32Array(W * Hh);
            for (let i = 0; i < W * Hh; i++)
                I[i] = (t.rgb[i * 3] + t.rgb[i * 3 + 1] + t.rgb[i * 3 + 2]) / 765;
        }
        let S = 0, su = 0, sv = 0;
        for (let y = 0; y < Hh; y++)
            for (let x = 0; x < W; x++) {
                const w = I[y * W + x];
                S += w;
                su += w * (x + .5) / W;
                sv += w * (y + .5) / Hh;
            }
        const n = +(f.toLowerCase().replace(/\.3df$/, '').replace(/[^0-9]+$/, '').match(/(\d+)$/) || [ 0, 0 ])[1];
        if (n >= 100)
            continue;
        k[n] = S / (W * Hh);
        if (S > 0) {
            u[n] = su / S;
            v[n] = sv / S;
        }
    }
    const mx = Math.max(...k) || 1;
    for (let i = 0; i < 100; i++)
        k[i] /= mx;
    console.error(e, fr.length, 'klatek, sila:', k.filter((x, i) => x > 0).map(x => x.toFixed(2)).join(' '));
    const fm = a => '  {' + a.map(x => x.toFixed(3) + 'f').join(',') + '},';
    out.push(fm(k));
    U.push(fm(u));
    V.push(fm(v));
}
console.log(out.join('\n') + '\n};\n' + U.join('\n') + '\n};\n' + V.join('\n') + '\n};');
