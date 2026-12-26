// node slices.js model.obj out.png SCALE "y1,y2,..." [HALF] [msh] : horizontal cuts through the mesh drawn as lines, coloured by connected component (SCALE = game units per model unit)
const fs = require('fs'), SL = require('../../tools/spr_lib.js'), A = require('../../tools/anim_lib.js');
const [f, out, sc, ys, half = '7'] = process.argv.slice(2), Y = ys.split(',').map(Number), H = +half, C = 700;
let V = [], F = [];
if (f.endsWith('.msh'))
    for (const o of A.load(f)) {
        const b = V.length;
        o.verts.forEach(v => V.push(v.p));
        o.faces.forEach(t => F.push(t.map(i => i + b)));
    }
else
    for (const l of fs.readFileSync(f, 'utf8').split('\n'))
        if (l.startsWith('v '))
            V.push(l.split(' ').slice(1, 4).map(Number));
        else if (l[0] === 'f')
            F.push(l.trim().split(' ').slice(1, 4).map(x => parseInt(x) - 1));
const id = new Map(), pid = V.map(v => {
    const k = v.join();
    if (!id.has(k))
        id.set(k, id.size);
    return id.get(k);
});
const par = Int32Array.from({length : id.size}, (_, i) => i), find = x => {
    while (par[x] !== x)
        x = par[x] = par[par[x]];
    return x;
};
F.forEach(t => {
    par[find(pid[t[0]])] = find(pid[t[1]]);
    par[find(pid[t[1]])] = find(pid[t[2]]);
});
const cnt = new Map();
F.forEach(t => cnt.set(find(pid[t[0]]), (cnt.get(find(pid[t[0]])) || 0) + 1));
const top = [...cnt ].sort((a, b) => b[1] - a[1]);
console.log('czesci', top.length, top.slice(0, 12).map(x => x[1]).join(' '));
const pal = [
    [ 255, 255, 255 ], [ 255, 90, 90 ], [ 90, 255, 90 ], [ 90, 160, 255 ], [ 255, 220, 60 ], [ 255, 90, 255 ],
    [ 90, 255, 255 ], [ 255, 150, 60 ]
];
const col = new Map(top.map((x, i) => [x[0], pal[i % 8]]));
const nx = Math.min(4, Y.length), W = nx * C, HH = Math.ceil(Y.length / nx) * C, px = Buffer.alloc(W * HH * 3, 20);
Y.forEach((y, n) => {
    const ox = n % nx * C, oy = (n / nx | 0) * C, S = +sc;
    const put = (x, z, c) => {
        const a = Math.round(C / 2 + x / H * C / 2), b = Math.round(C / 2 + z / H * C / 2);
        if (a >= 0 && b >= 0 && a < C && b < C)
            c.forEach((q, k) => px[((oy + b) * W + ox + a) * 3 + k] = q);
    };
    for (let g = -Math.floor(H); g <= H; g++)
        for (let t = -H; t < H; t += .05)
            put(g, t, g ? [ 50, 50, 50 ] : [ 90, 90, 90 ]), put(t, g, g ? [ 50, 50, 50 ] : [ 90, 90, 90 ]);
    for (const t of F) {
        const P = t.map(i => V[i]), q = [];
        for (let e = 0; e < 3; e++) {
            const a = P[e], b = P[(e + 1) % 3];
            if ((a[1] * S < y) !== (b[1] * S < y)) {
                const k = (y / S - a[1]) / (b[1] - a[1]);
                q.push([ (a[0] + (b[0] - a[0]) * k) * S, (a[2] + (b[2] - a[2]) * k) * S ]);
            }
        }
        if (q.length === 2) {
            const m = Math.max(1, Math.ceil(Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) / H * C / 2));
            for (let e = 0; e <= m; e++)
                put(q[0][0] + (q[1][0] - q[0][0]) * e / m, q[0][1] + (q[1][1] - q[0][1]) * e / m,
                    col.get(find(pid[t[0]])));
        }
    }
});
fs.writeFileSync(out, SL.png({w : W, h : HH, rgb : px, a : Buffer.alloc(W * HH, 255)}));
