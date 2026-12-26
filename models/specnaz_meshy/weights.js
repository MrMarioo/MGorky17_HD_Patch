// node weights.js in.msh original.msh out.msh : rigid hands as in the original, upper arm bones kept off the chest (the shoulder bone takes over)
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      A = require('../../tools/anim_lib.js');
const [inp, origF, out] = process.argv.slice(2), ch = readChunks(fs.readFileSync(inp));
const i = ch.findIndex(c => c.type === 4), o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
const om = A.load(origF).sort((a, b) => b.verts.length - a.verts.length)[0];
const sm = (x, a, c) => {
    const t = Math.min(1, Math.max(0, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
const CHAIN = {
    '1' : {sho : 17, up : 18, fore : 19, hand : 20},
    '-1' : {sho : 22, up : 23, fore : 24, hand : 25}
};
const only = b => om.verts.filter(v => v.w.some(([ q, w ]) => q === b && w > 99)).map(v => Math.abs(v.p[0]));
const HAND = Math.min(...only(CHAIN[1].hand)), CUFF = Math.max(...only(CHAIN[1].fore));
let nh = 0, na = 0;

// the wrist bends by 75 degrees: long triangles around it are split, so that the skin follows the weights
const LONG = .4, dist = (a, b) => Math.hypot(...a.p.map((x, k) => x - b.p[k])), before = o.faces.length;
const wrist = v => Math.abs(v.p[0]) > CUFF && Math.abs(v.p[0]) < HAND + 1.1 && v.p[1] > 8;
for (let pass = 0; pass < 4; pass++) {
    const mids = new Map(), next = [];
    const mid = (a, b) => {
        const [i, j] = a < b ? [ a, b ] : [ b, a ], p = o.verts[i], q = o.verts[j], k = i + '_' + j;
        if (dist(p, q) < LONG || !wrist(p) && !wrist(q))
            return -1;
        if (!mids.has(k)) {
            mids.set(k, o.verts.length);
            o.verts.push({
                p : p.p.map((x, m) => (x + q.p[m]) / 2),
                uv : p.uv.map((x, m) => (x + q.uv[m]) / 2),
                w : (p.w[0][1] > q.w[0][1] ? p : q).w
            });
        }
        return mids.get(k);
    };
    for (const [a, b, c] of o.faces) {
        const m = [ mid(a, b), mid(b, c), mid(c, a) ], n = m.filter(x => x >= 0).length, r = m.findIndex(x => x >= 0),
              V = [ a, b, c ];
        if (n === 0)
            next.push([ a, b, c ]);
        else if (n === 3)
            next.push([ a, m[0], m[2] ], [ m[0], b, m[1] ], [ m[2], m[1], c ], [ m[0], m[1], m[2] ]);
        else if (n === 1) {
            const [p, q, t] = [ V[r], V[(r + 1) % 3], V[(r + 2) % 3] ];
            next.push([ p, m[r], t ], [ m[r], q, t ]);
        } else {
            const z = m.findIndex(x => x < 0), p = V[z], q = V[(z + 1) % 3], t = V[(z + 2) % 3], u = m[(z + 1) % 3],
                  v = m[(z + 2) % 3];
            next.push([ u, t, v ]);
            if (dist(o.verts[p], o.verts[u]) < dist(o.verts[q], o.verts[v]))
                next.push([ p, q, u ], [ p, u, v ]);
            else
                next.push([ p, q, v ], [ q, u, v ]);
        }
    }
    o.faces = next;
    if (!mids.size)
        break;
}
for (const v of o.verts) {
    const x = Math.abs(v.p[0]), C = CHAIN[v.p[0] < 0 ? -1 : 1], m = new Map(v.w);
    const move = (from, to, w) => {
        m.set(from, m.get(from) - w);
        m.set(to, (m.get(to) || 0) + w);
    };
    if (x > CUFF - .6 && v.p[1] > 8) {
        // the forearm keeps the sleeve, the hand is rigid from the wrist on
        const h = 100 * sm(x, HAND - .45, HAND + .7);
        m.clear();
        m.set(C.fore, 100 - h);
        m.set(C.hand, h);
        nh++;
    } else if (x < 5) {
        const arm = (m.get(C.up) || 0) + (m.get(C.fore) || 0), cap = 100 * sm(x, 2.5, 4.7);
        if (arm > cap) {
            for (const b of [C.up, C.fore])
                if (m.get(b))
                    move(b, C.sho, m.get(b) * (1 - cap / arm));
            na++;
        }
    }
    const L = [...m ].filter(e => e[1] > .5).sort((a, b) => b[1] - a[1]).slice(0, 4),
          s = L.reduce((t, e) => t + e[1], 0);
    v.w = L.map(([ b, w ]) => [b, w * 100 / s]);
}
const r = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((c, k) => k >= i && k < i + 4 ? r[4 + k - i] : c.raw)));
console.log('dlon od', HAND.toFixed(2), 'mankiet do', CUFF.toFixed(2), 'punktow dloni', nh, 'piersi', na, 'trojkaty',
    before, '->', o.faces.length);
