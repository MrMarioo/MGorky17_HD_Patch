// node face_bake.js name_glowa.png new.png masks.json out.png [points.json] - projects a face image (3 views from face_view.js) onto the texture
// masks.json: 3 skin polygons in render pixels, null = mirror of the first. points.json: 3 lists of [xOld,yOld,xNew,yNew].
const fs = require('fs'), {readChunks, parseObject} = require('./msh_smooth.js'), L = require('./spr_lib.js');
const s = fs.readFileSync(__dirname + '/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [rf, nf, mk, out, lm] = process.argv.slice(2), J = JSON.parse(fs.readFileSync(rf + '.json')), old = readPng(rf),
                        nw = readPng(nf), tex = readPng(J.tex), A = old.rgb, B = nw.rgb, T = tex.rgb;
if (old.w !== nw.w || old.h !== nw.h)
    throw Error(`rozmiar ${nw.w}x${nw.h}, ma byc ${old.w}x${old.h}`);
const W = 1536, H = 1024, c = J.c, k = H / 2 / J.H;
let M = JSON.parse(fs.readFileSync(mk));
M = M.map(p => p || M[0].map(([ x, y ]) => [W - x, y]));
const ch = readChunks(fs.readFileSync(J.model)), V = [], F = [];
ch.forEach((x, i) => {
    if (x.type === 4) {
        const o = parseObject(x.raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw), n = V.length;
        V.push(...o.verts);
        for (const f of o.faces)
            F.push(f.map(q => q + n));
    }
});
const blur = (a, r) => {
    for (let pass = 0; pass < 2; pass++)
        for (const [n, m, sn, sm] of [[ H, W, W, 1 ], [ W, H, 1, W ]])
            for (let i = 0; i < n; i++) {
                const t = new Float32Array(m + 1);
                for (let j = 0; j < m; j++)
                    t[j + 1] = t[j] + a[i * sn + j * sm];
                for (let j = 0; j < m; j++) {
                    const p = Math.max(0, j - r), q = Math.min(m, j + r + 1);
                    a[i * sn + j * sm] = (t[q] - t[p]) / (q - p);
                }
            }
    return a;
};
const lum = P => {
    const o = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++)
        o[i] = .3 * P[i * 3] + .59 * P[i * 3 + 1] + .11 * P[i * 3 + 2];
    return o;
};
const hp = P => {
    const a = blur(lum(P), 3), b = blur(Float32Array.from(a), 20);
    return a.map((v, i) => v - b[i]);
};
const HA = hp(A), HB = hp(B);
const smp = (P, x, y, n, e) => {
    x = Math.max(0, Math.min(W - 2, x));
    y = Math.max(0, Math.min(H - 2, y));
    const a = x | 0, b = y | 0, f = x - a, g = y - b, i = (b * W + a) * n + e;
    return (P[i] * (1 - f) + P[i + n] * f) * (1 - g) + (P[i + W * n] * (1 - f) + P[i + W * n + n] * f) * g;
};
const PT = lm ? JSON.parse(fs.readFileSync(lm)) : null;
const tps = P => {
    const n = P.length, S = 100, U = r2 => r2 < 1e-9 ? 0 : r2 * Math.log(r2) * .5, X = P.map(p => [p[0] / S, p[1] / S]),
          A = [];
    for (let i = 0; i < n + 3; i++) {
        A.push(new Float64Array(n + 5));
    }
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++)
            A[i][j] = U((X[i][0] - X[j][0]) ** 2 + (X[i][1] - X[j][1]) ** 2) + (i === j ? .02 : 0);
        A[i][n] = 1;
        A[i][n + 1] = X[i][0];
        A[i][n + 2] = X[i][1];
        A[n][i] = 1;
        A[n + 1][i] = X[i][0];
        A[n + 2][i] = X[i][1];
        A[i][n + 3] = P[i][2] - P[i][0];
        A[i][n + 4] = P[i][3] - P[i][1];
    }
    const N = n + 3;
    for (let c = 0; c < N; c++) {
        let b = c;
        for (let i = c + 1; i < N; i++)
            if (Math.abs(A[i][c]) > Math.abs(A[b][c]))
                b = i;
        [A[c], A[b]] = [ A[b], A[c] ];
        for (let i = 0; i < N; i++)
            if (i !== c) {
                const f = A[i][c] / A[c][c];
                if (f)
                    for (let j = c; j < N + 2; j++)
                        A[i][j] -= f * A[c][j];
            }
    }
    const w = A.map((r, i) => [r[N] / r[i], r[N + 1] / r[i]]), f = (x, y) => {
        x /= S;
        y /= S;
        const o = [ 0, 1 ].map(e => w[n][e] + w[n + 1][e] * x + w[n + 2][e] * y);
        for (let i = 0; i < n; i++) {
            const u = U((x - X[i][0]) ** 2 + (y - X[i][1]) ** 2);
            o[0] += w[i][0] * u;
            o[1] += w[i][1] * u;
        }
        return [ x * S + o[0], y * S + o[1] ];
    };
    const er = P.map(p => {
        const q = f(p[0], p[1]);
        return Math.hypot(q[0] - p[2], q[1] - p[3]);
    });
    console.log('punkty', n, 'najwiekszy blad px', Math.max(...er).toFixed(1));
    return f;
};
const views = J.ang.map((a, q) => {
    const poly = M[q], m = new Float32Array(W * H), x0 = q * 512;
    for (let y = 0; y < H; y++)
        for (let x = x0; x < x0 + 512; x++) {
            let on = false;
            for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
                const [p, r] = poly[i], [ u, v ] = poly[j];
                if ((r > y) !== (v > y) && x < (u - p) * (y - r) / (v - r) + p)
                    on = !on;
            }
            if (on)
                m[y * W + x] = 1;
        }
    const pts = [];
    for (let y = 0; y < H; y += 4)
        for (let x = x0; x < x0 + 512; x += 4)
            if (m[y * W + x])
                pts.push([ x, y, HA[y * W + x] ]);
    const cx = x0 + 256, cy = 512;
    const sc = (tx, ty, sx, sy) => {
        let ab = 0, aa = 0, bb = 0;
        for (const [x, y, v] of pts) {
            const xx = cx + (x - cx) * sx + tx, yy = cy + (y - cy) * sy + ty;
            const b = smp(HB, xx, yy, 1, 0);
            ab += v * b;
            aa += v * v;
            bb += b * b;
        }
        return ab / Math.sqrt(aa * bb + 1e-9);
    };
    let b = [ 0, 0, 1, 1 ], bs = -1;
    if (!PT)
        for (let ty = -100; ty <= 100; ty += 4)
            for (let tx = -40; tx <= 40; tx += 4) {
                const z = sc(tx, ty, 1, 1);
                if (z > bs) {
                    bs = z;
                    b = [ tx, ty, 1, 1 ];
                }
            }
    if (!PT)
        for (const st of [[ 2, 2, .01, .01 ], [ 1, 1, .005, .005 ], [ .5, .5, .002, .002 ]])
            for (let it = 0; it < 12; it++) {
                let imp = false;
                for (let e = 0; e < 4; e++)
                    for (const d of [-1, 1]) {
                        const n = [...b ];
                        n[e] += d * st[e];
                        if (Math.abs(n[2] - 1) > .06 || Math.abs(n[3] - 1) > .06)
                            continue;
                        const z = sc(...n);
                        if (z > bs + 1e-6) {
                            bs = z;
                            b = n;
                            imp = true;
                        }
                    }
                if (!imp)
                    break;
            }
    if (!PT)
        console.log('ujecie', q + 1, 'przesuniecie', b[0].toFixed(1), b[1].toFixed(1), 'skala', b[2].toFixed(3),
            b[3].toFixed(3), 'zgodnosc', bs.toFixed(2));
    const ca = Math.cos(a), sa = Math.sin(a), proj = p => {
        const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2];
        return [ cx + (x * ca - z * sa) * k, cy - y * k, x * sa + z * ca ];
    };
    const zb = new Float32Array(W * H).fill(-1e9), P = V.map(v => proj(v.p));
    for (const f of F) {
        const [A, b, d] = f.map(i => P[i]), den = (b[1] - d[1]) * (A[0] - d[0]) + (d[0] - b[0]) * (A[1] - d[1]);
        if (Math.abs(den) < 1e-9)
            continue;
        for (let y = Math.max(0, Math.floor(Math.min(A[1], b[1], d[1])));
             y <= Math.min(H - 1, Math.max(A[1], b[1], d[1])); y++)
            for (let x = Math.max(x0, Math.floor(Math.min(A[0], b[0], d[0])));
                 x <= Math.min(x0 + 511, Math.max(A[0], b[0], d[0])); x++) {
                const r = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / den,
                      t = ((d[1] - A[1]) * (x - d[0]) + (A[0] - d[0]) * (y - d[1])) / den;
                if (r < 0 || t < 0 || r + t > 1)
                    continue;
                const z = r * A[2] + t * b[2] + (1 - r - t) * d[2];
                if (z > zb[y * W + x])
                    zb[y * W + x] = z;
            }
    }
    return {
        proj,
        zb,
        m : blur(m, 3),
        dir : [ sa, 0, ca ],
        map : PT ? tps(PT[q]) : (x, y) => [cx + (x - cx) * b[2] + b[0], cy + (y - cy) * b[3] + b[1]],
        x0,
        front : Math.abs(a) < .1
    };
});
const key = p => p.map(z => z.toFixed(3)).join(), N = new Map();
for (const f of F) {
    const [a, b, d] = f.map(i => V[i].p), u = b.map((z, e) => z - a[e]), v = d.map((z, e) => z - a[e]),
                 n = [ u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0] ];
    for (const i of f) {
        const q = key(V[i].p), o = N.get(q) || [ 0, 0, 0 ];
        N.set(q, o.map((z, e) => z + n[e]));
    }
}
const VN = V.map(v => {
    const n = N.get(key(v.p)), l = Math.hypot(...n) || 1;
    return n.map(z => z / l);
});
let sg = 0;
V.forEach((v, i) => {
    const q = views[1].proj(v.p), x = Math.round(q[0]), y = Math.round(q[1]);
    if (x >= 512 && x < 1024 && y >= 0 && y < H && Math.abs(views[1].zb[y * W + x] - q[2]) < .03)
        sg += VN[i][2];
});
sg = Math.sign(sg) || 1;
const tw = tex.w, th = tex.h, O = Buffer.from(T), bd = new Float32Array(tw * th).fill(-1);
let cov = 0;
const occ = new Uint8Array(tw * th);
for (const f of F) {
    const [a, b, d] = f.map(i => V[i].p), u = b.map((z, e) => z - a[e]), v = d.map((z, e) => z - a[e]);
    if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) < 1e-6)
        continue;
    const U = f.map(i => [V[i].uv[0] * tw, V[i].uv[1] * th]),
          den = (U[1][1] - U[2][1]) * (U[0][0] - U[2][0]) + (U[2][0] - U[1][0]) * (U[0][1] - U[2][1]);
    if (Math.abs(den) < 1e-9)
        continue;
    for (let y = Math.max(0, Math.floor(Math.min(...U.map(u => u[1]))));
         y <= Math.min(th - 1, Math.max(...U.map(u => u[1]))); y++)
        for (let x = Math.max(0, Math.floor(Math.min(...U.map(u => u[0]))));
             x <= Math.min(tw - 1, Math.max(...U.map(u => u[0]))); x++) {
            const r = ((U[1][1] - U[2][1]) * (x + .5 - U[2][0]) + (U[2][0] - U[1][0]) * (y + .5 - U[2][1])) / den,
                  t = ((U[2][1] - U[0][1]) * (x + .5 - U[2][0]) + (U[0][0] - U[2][0]) * (y + .5 - U[2][1])) / den;
            if (r >= 0 && t >= 0 && r + t <= 1)
                occ[y * tw + x] = 1;
        }
}
for (const f of F) {
    const U = f.map(i => [V[i].uv[0] * tw, V[i].uv[1] * th]),
          den = (U[1][1] - U[2][1]) * (U[0][0] - U[2][0]) + (U[2][0] - U[1][0]) * (U[0][1] - U[2][1]);
    if (Math.abs(den) < 1e-9)
        continue;
    const ar = Math.abs(den), mg = [ 0, 1, 2 ].map(e => {
        const a = U[(e + 1) % 3], b = U[(e + 2) % 3];
        return 3 * Math.hypot(a[0] - b[0], a[1] - b[1]) / ar;
    });
    for (let y = Math.max(0, Math.floor(Math.min(...U.map(u => u[1])) - 3));
         y <= Math.min(th - 1, Math.max(...U.map(u => u[1])) + 3); y++)
        for (let x = Math.max(0, Math.floor(Math.min(...U.map(u => u[0])) - 3));
             x <= Math.min(tw - 1, Math.max(...U.map(u => u[0])) + 3); x++) {
            let r = ((U[1][1] - U[2][1]) * (x + .5 - U[2][0]) + (U[2][0] - U[1][0]) * (y + .5 - U[2][1])) / den,
                t = ((U[2][1] - U[0][1]) * (x + .5 - U[2][0]) + (U[0][0] - U[2][0]) * (y + .5 - U[2][1])) / den,
                w = 1 - r - t;
            if (r < -mg[0] || t < -mg[1] || w < -mg[2])
                continue;
            const ins = Math.min(r, t, w) >= 0 ? 2 : 1 + Math.min(r, t, w);
            if (ins <= bd[y * tw + x] || (ins < 2 && occ[y * tw + x]))
                continue;
            r = Math.max(0, r);
            t = Math.max(0, t);
            w = Math.max(0, w);
            const ss = r + t + w;
            r /= ss;
            t /= ss;
            w /= ss;
            const mix = (a, b, d) => [0, 1, 2].map(e => r * a[e] + t * b[e] + w * d[e]), p = mix(...f.map(i => V[i].p)),
                  n = mix(...f.map(i => VN[i])), nl = Math.hypot(...n) || 1;
            let sw = 0, al = 0, C = [ 0, 0, 0 ];
            for (const v of views) {
                const q = v.proj(p);
                if (q[0] < v.x0 + 1 || q[0] > v.x0 + 510 || q[1] < 1 || q[1] > H - 2)
                    continue;
                const zi = Math.round(q[1]) * W + Math.round(q[0]);
                if (q[2] < v.zb[zi] - .06)
                    continue;
                let za = false;
                for (const [ax, ay] of [[ 7, 0 ], [ -7, 0 ], [ 0, 7 ], [ 0, -7 ], [ 14, 0 ], [ -14, 0 ], [ 5, 5 ],
                         [ -5, 5 ], [ 5, -5 ], [ -5, -5 ]]) {
                    const z = v.zb[zi + ay * W + ax];
                    if (z > q[2] + .3) {
                        za = true;
                        break;
                    }
                }
                if (za)
                    continue;
                const g = sg * (n[0] * v.dir[0] + n[1] * v.dir[1] + n[2] * v.dir[2]) / nl;
                if (g < .2)
                    continue;
                const m = smp(v.m, q[0], q[1], 1, 0);
                if (m < .01)
                    continue;
                const e = Math.pow(g, 8) * (v.front ? 1.6 : 1) * m, [ mx, my ] = v.map(q[0], q[1]);
                for (let h = 0; h < 3; h++)
                    C[h] += e * smp(B, mx, my, 3, h);
                sw += e;
                al = Math.max(al, m * Math.min(1, (g - .2) / .25));
            }
            if (sw <= 0)
                continue;
            if (bd[y * tw + x] < 0)
                cov++;
            bd[y * tw + x] = ins;
            const i = (y * tw + x) * 3;
            for (let h = 0; h < 3; h++)
                O[i + h] = Math.round(T[i + h] * (1 - al) + C[h] / sw * al);
        }
}
fs.writeFileSync(out, L.png({w : tw, h : th, rgb : O, a : Buffer.alloc(tw * th, 255)}));
console.log('zmienione piksele tekstury', cov);
