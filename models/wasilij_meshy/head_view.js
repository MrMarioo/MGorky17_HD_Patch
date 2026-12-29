// Head of bt.msh: loading, view with a position buffer, position of every texel. Used by shave.js.
const fs = require('fs'), A = require('../../tools/anim_lib.js'),
      s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8');
exports.readPng = new Function('require',
    s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
exports.png = require('../../tools/spr_lib.js').png;
exports.load = f => A.load(f)[0];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => {
    const l = Math.hypot(...a) || 1;
    return a.map(x => x / l);
};
const fill = (P, w, h, put) => {
    const [a, b, c] = P, D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(D) < 1e-9)
        return;
    const e = 1e-6;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(h - 1, Math.max(a[1], b[1], c[1]));
         y++)
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
             x <= Math.min(w - 1, Math.max(a[0], b[0], c[0])); x++) {
            const r = ((b[1] - c[1]) * (x + .5 - c[0]) + (c[0] - b[0]) * (y + .5 - c[1])) / D,
                  t = ((c[1] - a[1]) * (x + .5 - c[0]) + (a[0] - c[0]) * (y + .5 - c[1])) / D;
            if (r >= -e && t >= -e && r + t <= 1 + e)
                put(y * w + x, r, t, 1 - r - t);
        }
};
// smooth vertex normals, shared by vertices at the same place
exports.normals = o => {
    const m = new Map(), key = p => p.map(x => Math.round(x * 1e4)).join();
    for (const f of o.faces) {
        const p = f.map(i => o.verts[i].p), n = cross(p[1].map((x, i) => x - p[0][i]), p[2].map((x, i) => x - p[0][i]));
        for (const q of p) {
            const k = key(q), v = m.get(k) || [ 0, 0, 0 ];
            m.set(k, v.map((x, i) => x + n[i]));
        }
    }
    return o.verts.map(v => unit(m.get(key(v.p)) || [ 0, 1, 0 ]));
};
exports.texels = (o, S, low) => {
    const N = exports.normals(o), pos = new Float32Array(S * S * 3), nrm = new Float32Array(S * S * 3),
          on = new Uint8Array(S * S);
    for (const f of o.faces) {
        const v = f.map(i => o.verts[i]);
        if (v.every(q => q.p[1] < low))
            continue;
        fill(v.map(q => [q.uv[0] * S, q.uv[1] * S]), S, S, (i, r, t, w) => {
            on[i] = 1;
            for (let k = 0; k < 3; k++) {
                pos[i * 3 + k] = r * v[0].p[k] + t * v[1].p[k] + w * v[2].p[k];
                nrm[i * 3 + k] = r * N[f[0]][k] + t * N[f[1]][k] + w * N[f[2]][k];
            }
        });
    }
    return {pos, nrm, on};
};
// light = 0 : texture as it is; light = 1 : soft light from the upper left
exports.view = (o, t, yaw, pitch, at, half, C, light) => {
    const F = [ Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch) ],
          R = [ Math.cos(yaw), 0, -Math.sin(yaw) ], U = cross(F, R),
          dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], z = C / 2 / half,
          N = light ? exports.normals(o) : null, dir = unit(F.map((x, i) => x + R[i] * -.5 + U[i] * .7));
    const zb = new Float32Array(C * C).fill(-1e9), rgb = Buffer.alloc(C * C * 3, 50), pos = new Float32Array(C * C * 3);
    const P = o.verts.map(v => {
        const d = v.p.map((x, i) => x - at[i]);
        return [ C / 2 + dt(d, R) * z, C / 2 - dt(d, U) * z, dt(d, F) ];
    });
    for (const f of o.faces) {
        const v = f.map(i => o.verts[i]), p = f.map(i => P[i]);
        fill(p, C, C, (i, r, q, w) => {
            const Z = r * p[0][2] + q * p[1][2] + w * p[2][2];
            if (Z <= zb[i])
                return;
            zb[i] = Z;
            const u = (r * v[0].uv[0] + q * v[1].uv[0] + w * v[2].uv[0]) * t.w - .5,
                  y = (r * v[0].uv[1] + q * v[1].uv[1] + w * v[2].uv[1]) * t.h - .5,
                  a = Math.max(0, Math.min(t.w - 2, Math.floor(u))), b = Math.max(0, Math.min(t.h - 2, Math.floor(y))),
                  fx = Math.max(0, Math.min(1, u - a)), fy = Math.max(0, Math.min(1, y - b)), j = (b * t.w + a) * 3;
            let l = 1;
            if (light) {
                const n = unit([ 0, 1, 2 ].map(k => r * N[f[0]][k] + q * N[f[1]][k] + w * N[f[2]][k]));
                l = .45 + .85 * Math.max(0, dt(n, dir));
            }
            for (let k = 0; k < 3; k++) {
                const c = (t.rgb[j + k] * (1 - fx) + t.rgb[j + 3 + k] * fx) * (1 - fy) +
                          (t.rgb[j + t.w * 3 + k] * (1 - fx) + t.rgb[j + t.w * 3 + 3 + k] * fx) * fy;
                rgb[i * 3 + k] = Math.min(255, c * l);
                pos[i * 3 + k] = r * v[0].p[k] + q * v[1].p[k] + w * v[2].p[k];
            }
        });
    }
    return {rgb, pos, zb, C};
};
exports.save = (f, views) => {
    const C = views[0].C, W = C * views.length, O = Buffer.alloc(W * C * 3);
    views.forEach((v, q) => {
        for (let y = 0; y < C; y++)
            v.rgb.copy(O, (y * W + q * C) * 3, y * C * 3, (y + 1) * C * 3);
    });
    fs.writeFileSync(f, exports.png({w : W, h : C, rgb : O, a : Buffer.alloc(W * C, 255)}));
};
// faces of the head without the collar: flood from the chin, bounded by the lower edge of the jaw
exports.jaw = z => 14.27 + (-.33 - z) * .42;
exports.headFaces = o => {
    const id = new Map(), key = p => p.map(x => Math.round(x * 1e4)).join(), w = o.verts.map(v => {
        const k = key(v.p);
        if (!id.has(k))
            id.set(k, id.size);
        return id.get(k);
    });
    const F = o.faces.map(f => {
        const p = f.map(i => o.verts[i].p),
              n = unit(cross(p[1].map((x, i) => x - p[0][i]), p[2].map((x, i) => x - p[0][i])));
        const c = [ 0, 1, 2 ].map(k => (p[0][k] + p[1][k] + p[2][k]) / 3), d = c[1] - exports.jaw(c[2]);
        return {
            n,
            c,
            ok : c[1] > 13.9 && c[2] > -2.3 && Math.abs(c[0]) < 1.45 &&
                     (d > .02 || (d > -.2 && n[1] < -.3 && c[1] > 14.22))
        };
    });
    const E = new Map(), set = new Set();
    o.faces.forEach((f, i) => {
        for (let k = 0; k < 3; k++) {
            const q = [ w[f[k]], w[f[(k + 1) % 3]] ].sort((a, b) => a - b).join();
            (E.get(q) || E.set(q, []).get(q)).push(i);
        }
    });
    const nb = F.map(() => []);
    for (const l of E.values())
        for (const a of l)
            for (const b of l)
                if (a !== b)
                    nb[a].push(b);
    let s = -1, best = 1e9;
    F.forEach((f, i) => {
        const d = Math.hypot(f.c[0], f.c[1] - 14.6, f.c[2] + .05);
        if (f.n[2] > .3 && d < best) {
            best = d;
            s = i;
        }
    });
    set.add(s);
    for (const st = [ s ]; st.length;)
        for (const j of nb[st.pop()])
            if (F[j].ok && !set.has(j)) {
                set.add(j);
                st.push(j);
            }
    return set;
};
