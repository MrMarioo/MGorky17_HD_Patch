// node weights.js in.msh out.msh hands.json texture.png labels.json : bones of the hands, head, neck and collar; labels.json lists the uv of the collar vertices for assemble.js
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {readPng} = require('../../tools/pngread.js');
const [inp, out, handsF, texF, labelsF] = process.argv.slice(2), ch = readChunks(fs.readFileSync(inp)),
                               H = JSON.parse(fs.readFileSync(handsF)), tex = readPng(texF), CH = tex.ch || 3;
const at = ch.reduce((m, c, i) => c.type === 4 ? i : m, 0),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const sm = (x, a, c) => {
    const t = Math.min(1, Math.max(0, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
const mix = (a, c, t) => {
    const m = new Map();
    for (const [b, x] of a)
        m.set(b, (m.get(b) || 0) + x * (1 - t));
    for (const [b, x] of c)
        m.set(b, (m.get(b) || 0) + x * t);
    const q = [...m ].filter(e => e[1] > .5).sort((x, y) => y[1] - x[1]).slice(0, 4),
          s = q.reduce((x, e) => x + e[1], 0);
    return q.map(([ b, x ]) => [b, x * 100 / s]);
};

// neighbours over the welded surface
const id = new Map(), w = o.verts.map(v => {
    const k = v.p.join();
    if (!id.has(k))
        id.set(k, id.size);
    return id.get(k);
}),
      near = Array.from({length : id.size}, () => new Set());
for (const f of o.faces)
    for (let k = 0; k < 3; k++) {
        near[w[f[k]]].add(w[f[(k + 1) % 3]]);
        near[w[f[(k + 1) % 3]]].add(w[f[k]]);
    }

// skin and hair of the head and neck against the green cloth and the blue shirt
let bare = new Float32Array(id.size);
o.verts.forEach((v, i) => {
    const [x, y, z] = v.p;
    if (y < 22 || Math.abs(x) > 1.6 || Math.hypot(x, z + 1) > 2.7)
        return;
    const c = (Math.min(tex.h - 1, v.uv[1] * tex.h | 0) * tex.w + Math.min(tex.w - 1, v.uv[0] * tex.w | 0)) * CH,
          [ R, G, B ] = tex.px.subarray(c, c + 3);
    const skin = R > G * 1.18 && R - B > 25 && G > B, hair = Math.abs(R - G) < 9 && B > G - 5 && B < 130;
    if (y > 25.1 || skin || hair && y > 24)
        bare[w[i]] = 1;
});
for (let n = 0; n < 4; n++)
    bare = bare.map((b, i) => {
        let s = b, c = 1;
        for (const k of near[i]) {
            s += bare[k];
            c++;
        }
        return s / c > .5 ? 1 : 0;
    });

const ARM = new Set([ 17, 18, 19, 22, 23, 24 ]), VEST = [], collar = new Set(), count = {
    hand : 0,
    head : 0,
    cloth : 0
};
o.verts.forEach((v, i) => {
    const [x, y, z] = v.p, ax = Math.abs(x), h = H[v.uv.map(Math.fround).join()];
    if (h) {
        const [arm, hand, fin] = x < 0 ? [ 25, 26, 27 ] : [ 19, 20, 21 ], [ d, thumb ] = h,
                          f = thumb ? 0 : sm(d, 12.85, 13.45), g = sm(d, 10.9, 11.75);
        const own = [ [ arm, 100 * (1 - g) ], [ hand, 100 * g * (1 - f) ], [ fin, 100 * g * f ] ];
        v.w = mix(v.w, own.filter(e => e[1] > 0), sm(d, 10, 10.8));
        count.hand++;
        return;
    }
    if (bare[w[i]]) {
        const t = sm(y + (z + 1.2) * .2, 22.5, 24);
        v.w =
            mix([ [ 13, 60 * (1 - t) ], [ 16, 40 * (1 - t) ], [ 14, 100 * t * (1 - t) ], [ 15, 100 * t * t ] ], [], 0);
        count.head++;
        return;
    }
    if (y > 14 && y < 20.6 && ax < 4) {
        const arm = v.w.reduce((t, [ b, q ]) => t + (ARM.has(b) ? q : 0), 0) / 100,
              keep = Math.min(arm, Math.max(sm(y, 19, 21), sm(ax, 3.3, 4))), rest = v.w.filter(([ b ]) => !ARM.has(b));
        if (arm > keep)
            v.w = mix(rest.length ? rest : [ [ 12, 100 ] ], v.w.filter(([ b ]) => ARM.has(b)), keep);
    }
    if (y > 16.2 && y < 21.6 && ax < 3.6 && z > -.4) {
        const arm = v.w.reduce((t, [ b, q ]) => t + (ARM.has(b) ? q : 0), 0) / 100,
              keep = Math.min(arm, sm(ax, 2.1, 3.6)), rest = v.w.filter(([ b ]) => !ARM.has(b));
        if (arm > keep)
            v.w = mix(rest.length ? rest : [ [ 13, 100 ] ], v.w.filter(([ b ]) => ARM.has(b)), keep);
        VEST.push(v);
    }
    if (y < 20.6 || ax > 4.6)
        return;
    // cloth around the neck: the arms let go towards the collar, the collar stands on the chest and its back edge gives way to the head
    const arm = v.w.reduce((t, [ b, q ]) => t + (ARM.has(b) ? q : 0), 0) / 100,
          cap = Math.min(arm, Math.max(sm(ax, 1.5, 4.6), 1 - sm(y, 20.6, 22)));
    const rise = y - (22.95 - .16 * (z + .5)), back = sm(-z, .6, 2.6), top = ax < 2.7 ? sm(rise, .15, 1.6) : 0;
    const head = 35 * top * back + 12 * top * (1 - back), hood = 20 * top * back,
          front = 30 * sm(z, -.4, .6) * (1 - sm(ax, 1.5, 2.8));
    const ring =
        [ [ 13, 100 - head - hood - front - 20 * back ], [ 16, 20 * back ], [ 15, head ], [ 32, hood ], [ 31, front ] ];
    const rest = v.w.filter(([ b ]) => !ARM.has(b)), own = rest.reduce((t, e) => t + e[1], 0) / 100,
          k = sm(y, 20.6, 22.2) * (1 - sm(ax, 2.4, 4.6));
    const base = mix(rest.length ? rest : ring, ring, own ? k : 1);
    v.w = mix(base, v.w.filter(([ b ]) => ARM.has(b)), arm ? cap : 0);
    count.cloth++;
    if (rise > 0 && ax < 2.7)
        collar.add(w[i]);
});
// front of the vest: one weight field smooth in space, and a single value of it for each of the six stiff buckles
const REACH = 1.1, old = VEST.map(v => v.w),
      BUCKLES = [ -1.72, 1.72 ].flatMap(x => [17.35, 18.84, 20.35].map(y => [x, y]));
const field = (x, y) => {
    const m = new Map();
    let s = 0;
    VEST.forEach((q, i) => {
        const d = Math.hypot(q.p[0] - x, q.p[1] - y) / REACH;
        if (d >= 1)
            return;
        const g = (1 - d * d) ** 2;
        s += g;
        for (const [b, x] of old[i])
            m.set(b, (m.get(b) || 0) + x * g);
    });
    return [...m ].map(([ b, x ]) => [b, x / s]);
};
const stiff = BUCKLES.map(([ x, y ]) => field(x, y));
VEST.forEach(v => {
    const [x, y, z] = v.p, edge = sm(v.p[2], -.4, .5) * sm(v.p[1], 16.2, 16.8) * (1 - sm(v.p[1], 21, 21.6)) *
                                  (1 - sm(Math.abs(v.p[0]), 2.9, 3.6));
    v.w = mix(v.w, field(x, y), edge);
    BUCKLES.forEach(([ bx, by ], i) => {
        const d = Math.max(Math.abs(x - bx), Math.abs(y - by));
        v.w = mix(v.w, stiff[i], (1 - sm(d, .62, .85)) * sm(z, .9, 1.2));
    });
});

// belt: carried by the hips as in the original, otherwise the legs pull its back into a zigzag
o.verts.forEach(v => {
    const [x, y] = v.p, t = sm(y, 12.9, 15.3) * (1 - sm(y, 16.3, 17)), leg = 10 * sm(Math.abs(x), .3, 2),
              side = 26 * sm(Math.abs(x), 1.6, 3);
    if (t > 0)
        v.w = mix(v.w, [ [ 0, 62 - leg - side ], [ 11, 38 + side ], [ x > 0 ? 2 : 7, leg ] ], t);
});

fs.writeFileSync(
    labelsF, JSON.stringify(o.verts.filter((_, i) => collar.has(w[i])).map(v => v.uv.map(Math.fround).join())));
const r = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((c, k) => k >= at && k < at + 4 ? r[4 + k - at] : c.raw)));
console.log('dlonie', count.hand, 'glowa i szyja', count.head, 'ubranie', count.cloth, 'kolnierz', collar.size);
