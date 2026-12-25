const fs = require('fs'), L = require('../../tools/spr_lib.js'), K = require('../camera.js'), Zb = require('../zbf.js');
const s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8'),
      rd = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const q = Zb.load(__dirname + '/../tla/01__port_truck.zbf'), {w, h} = q, N = w * h,
      bg = rd(__dirname + '/../tlo_truck/o.png');
let v = Float32Array.from(q.z), v0 = v.slice();
for (let it = 0; it < 60; it++) {
    const o = new Float32Array(N);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (!v0[i]) {
                continue;
            }
            let a = v[i], n = 1;
            const t = (X, Y) => {
                if (X < 0 || Y < 0 || X >= w || Y >= h)
                    return;
                const j = Y * w + X;
                if (!v0[j])
                    return;
                const k = v[j];
                if (Math.abs(k - v[i]) < 352) {
                    a += k;
                    n++;
                }
            };
            const d = it % 3 + 1;
            t(x - d, y);
            t(x + d, y);
            t(x, y - d);
            t(x, y + d);
            o[i] = Math.max(v0[i] - 128, Math.min(v0[i] + 128, a / n));
        }
    v = o;
}
const lum = new Float32Array(N);
for (let i = 0; i < N; i++)
    lum[i] = .3 * bg.rgb[i * 3] + .59 * bg.rgb[i * 3 + 1] + .11 * bg.rgb[i * 3 + 2];
let bl = lum.slice();
for (let p = 0; p < 3; p++)
    for (const st of [1, w]) {
        const o = new Float32Array(N), r = 9;
        const n = st === 1 ? w : h, m = st === 1 ? h : w, ls = st === 1 ? w : 1;
        for (let l = 0; l < m; l++) {
            let t = 0;
            for (let i = -r; i <= r; i++)
                t += bl[l * ls + Math.max(0, Math.min(n - 1, i)) * st];
            for (let i = 0; i < n; i++) {
                o[l * ls + i * st] = t / (2 * r + 1);
                t += bl[l * ls + Math.min(n - 1, i + r + 1) * st] - bl[l * ls + Math.max(0, i - r) * st];
            }
        }
        bl = o;
    }
const gain = Buffer.alloc(N);
for (let i = 0; i < N; i++)
    gain[i] = Math.round(64 * Math.max(.45, Math.min(2.6, 66 / (bl[i] + 17))));
const at = (u, vv, o) => {
    const p = K.unproj(u, vv, K.zc(v[vv * w + u]));
    return p.map((c, i) => c + o[i]);
};
const cam = (() => {
    const a = K.unproj(480, 360, -.8), b = K.unproj(480, 360, -1);
    const d = a.map((c, i) => c - b[i]), l = Math.hypot(...d);
    return d.map(c => c / l);
})();
const off = (u, up, toward) => cam.map((c, i) => c * toward + (i === 2 ? up : 0) + (i === 0 ? u : 0));
const nd = a => {
    const l = Math.hypot(...a);
    return a.map(c => c / l);
};
const PRZ = (() => {
    const a = at(686, 249, [ 0, 0, 0 ]), b = at(560, 330, [ 0, 0, 0 ]);
    return nd([ b[0] - a[0], b[1] - a[1], -.18 * Math.hypot(b[0] - a[0], b[1] - a[1]) ]);
})();
const LS = [
    {n : 'lampa baraku', p : at(604, 46, off(0, 4, 26)), c : [ 1, .72, .38 ], m : 6, r : 1097, s : 6, g : 7}, {
        n : 'reflektor L',
        p : at(686, 249, off(-7, 3, 12)),
        c : [ 1, .93, .74 ],
        m : 10,
        r : 1581,
        s : 4,
        d : PRZ,
        c0 : .62,
        c1 : .96,
        g : 6.5
    },
    {
        n : 'reflektor P',
        p : at(786, 287, off(-7, 3, 12)),
        c : [ 1, .93, .74 ],
        m : 10,
        r : 1581,
        s : 4,
        d : PRZ,
        c0 : .62,
        c1 : .96,
        g : 6.5
    }
];
const hd = Buffer.alloc(4 * 4 + 4 * (9 + 3 + 3) + 8), f32 = (b, o, x) => b.writeFloatLE(x, o);
hd.write('G17L');
hd.writeUInt32LE(1, 4);
hd.writeUInt32LE(w, 8);
hd.writeUInt32LE(h, 12);
let o = 16;
for (const x of [...K.M, ...K.T, .0057, 242980.1, 244216.4]) {
    f32(hd, o, x);
    o += 4;
}
hd.writeInt32LE(0, o);
hd.writeInt32LE(122, o + 4);
const dep = Buffer.from(v.buffer);
const lb = Buffer.alloc(4 + LS.length * 64);
lb.writeUInt32LE(LS.length, 0);
LS.forEach((l, i) => {
    const d = l.d || [ 0, 0, 0 ];
    [...l.p, ...l.c, l.m, l.r, l.s, ...d, l.c0 || 0, l.c1 || 0, l.g].forEach((x, k) => f32(lb, 4 + i * 64 + k * 4, x));
});
fs.writeFileSync(__dirname + '/01__port_truck.g17l', Buffer.concat([ hd, dep, gain, lb ]));
for (const l of LS) {
    const p = K.proj(l.p);
    console.log(l.n.padEnd(14), 'swiat', l.p.map(c => c.toFixed(0)).join(), '-> tlo', p[0].toFixed(0), p[1].toFixed(0));
}
console.log('kamera->scena', cam.map(c => c.toFixed(2)).join(), 'plik',
    (hd.length + dep.length + gain.length + lb.length), 'B');
