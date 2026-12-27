const A = require('../../tools/anim_lib.js');

// Pieces of the original dinghy that hang together, sorted into its five parts.
const pieces = () => {
    const o = A.load('../orig_all/ponton.msh')[0], up = new Map(),
          key = i => o.verts[i].p.map(x => x.toFixed(4)).join();
    const root = k => {
        while (up.get(k) !== k)
            k = up.get(k);
        return k;
    };
    o.verts.forEach((_, i) => up.set(key(i), key(i)));
    o.faces.forEach(f => f.forEach(i => up.set(root(key(i)), root(key(f[0])))));
    const all = new Map();
    for (const f of o.faces) {
        const r = root(key(f[0]));
        all.set(r, (all.get(r) || []).concat([ f ]));
    }
    return [...all.values() ].map(faces => {
        const p = faces.flat().map(i => o.verts[i].p),
              range = [ 0, 1, 2 ].map(k => [Math.min(...p.map(q => q[k])), Math.max(...p.map(q => q[k]))]);
        const flat = faces.length === 2, wide = range[0][1] - range[0][0];
        const part = flat                                  ? (range[1][0] < -9 ? 'podloga' : 'deski')
                     : wide > 20                           ? 'burta'
                     : range[2][1] > 18 && range[0][1] < 2 ? 'silnik'
                                                           : 'pasy';
        return {part, faces, range};
    });
};

// Pixels of a w x h texture covered by triangles.
const cover = (verts, faces, w, h, mask = new Uint8Array(w * h)) => {
    for (const f of faces) {
        const p = f.map(i => [verts[i].uv[0] * w, verts[i].uv[1] * h]);
        const D = (p[1][1] - p[2][1]) * (p[0][0] - p[2][0]) + (p[2][0] - p[1][0]) * (p[0][1] - p[2][1]);
        if (Math.abs(D) < 1e-9)
            continue;
        const lo = [ 0, 1 ].map(k => Math.max(0, Math.floor(Math.min(...p.map(q => q[k])))));
        const hi = [ w, h ].map((s, k) => Math.min(s - 1, Math.ceil(Math.max(...p.map(q => q[k])))));
        for (let y = lo[1]; y <= hi[1]; y++)
            for (let x = lo[0]; x <= hi[0]; x++) {
                const X = x + .5 - p[2][0], Y = y + .5 - p[2][1];
                const a = ((p[1][1] - p[2][1]) * X + (p[2][0] - p[1][0]) * Y) / D,
                      b = ((p[2][1] - p[0][1]) * X + (p[0][0] - p[2][0]) * Y) / D;
                if (a >= 0 && b >= 0 && a + b <= 1)
                    mask[y * w + x] = 1;
            }
    }
    return mask;
};
// Masks of the parts on the texture used in the game; the tube without the places that lie under bands and benches.
const masks = (w, h) => {
    const o = A.load('../orig_all/ponton.msh')[0], m = {};
    for (const p of pieces())
        m[p.part] = cover(o.verts, p.faces, w, h, m[p.part]);
    m.burta = m.burta.map((v, i) => v && !m.pasy[i] && !m.deski[i] && !m.silnik[i] ? 1 : 0);
    return m;
};
const stats = (t, mask) => {
    const s = [ 0, 0, 0 ];
    let n = 0, burnt = 0, top = 0;
    for (let i = 0; i < mask.length; i++) {
        if (!mask[i])
            continue;
        const l = .299 * t.rgb[i * 3] + .587 * t.rgb[i * 3 + 1] + .114 * t.rgb[i * 3 + 2];
        n++;
        burnt += l >= 250;
        top = Math.max(top, l);
        for (let k = 0; k < 3; k++)
            s[k] += t.rgb[i * 3 + k];
    }
    const rgb = s.map(x => x / n);
    return {rgb, l : .299 * rgb[0] + .587 * rgb[1] + .114 * rgb[2], burnt : burnt / n, top};
};
module.exports = {
    pieces,
    cover,
    masks,
    stats
};
