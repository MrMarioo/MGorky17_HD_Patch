const {dot, sub, add, times, cross, len, clamp, ramp} = require('./common.js');
// thinning leaves a few triangles that reach over a foreign texture island and show it as a streak; they get a small piece of the island under their middle
const MAP = 2048;
const clean = (M, F) => {
    const up = M.P.map((_, i) => i), top = x => {
        while (up[x] !== x)
            x = up[x] = up[up[x]];
        return x;
    };
    M.F.forEach(([ a, b, c ]) => {
        up[top(a)] = top(b);
        up[top(b)] = top(c);
    });
    const map = new Int32Array(MAP * MAP).fill(-1);
    const texels = (q, step, visit) => {
        const n = Math.max(2,
            Math.ceil(
                Math.max(...[0, 1, 2].map(k => Math.hypot(q[k][0] - q[(k + 1) % 3][0], q[k][1] - q[(k + 1) % 3][1]))) *
                MAP * step));
        for (let i = 0; i <= n; i++)
            for (let j = 0; j <= n - i; j++) {
                const [x, y] = [ 0, 1 ].map(
                    k => clamp(Math.floor((q[0][k] * i + q[1][k] * j + q[2][k] * (n - i - j)) / n * MAP), 0, MAP - 1));
                visit(y * MAP + x);
            }
    };
    const wall = t => M.wall.has(t[0]), solid = M.F.filter(t => !wall(t)),
          middle = solid.map(t => times(t.reduce((s, i) => add(s, M.P[i]), [ 0, 0, 0 ]), 1 / 3));
    solid.forEach(t => texels(t.map(i => M.T[i]), 1.6, k => map[k] = top(t[0])));
    const foreign = (q, own) => {
        let bad = 0, all = 0;
        texels(q, 1, k => {
            all++;
            for (const d of [0, 1, -1, MAP, -MAP, MAP + 1, MAP - 1, 1 - MAP, -MAP - 1])
                if (map[k + d] === own)
                    return;
            bad++;
        });
        return bad / all;
    };
    let mended = 0;
    const done = F.map(t => {
        const own = top(t[0]);
        if (wall(t) || foreign(t.map(i => M.T[i]), own) < .02)
            return t.map(i => ({i, uv : M.T[i]}));
        mended++;
        const p = t.map(i => M.P[i]), mid = times(add(add(p[0], p[1]), p[2]), 1 / 3),
              n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
        let best = 1e9, f = null;
        solid.forEach((g, e) => {
            const d = Math.hypot(middle[e][0] - mid[0], middle[e][1] - mid[1], middle[e][2] - mid[2]);
            if (d >= best)
                return;
            const [a, b, c] = g.map(i => M.P[i]);
            if (dot(cross(sub(b, a), sub(c, a)), n) >= 0) {
                best = d;
                f = g;
            }
        });
        const uv = [ 0, 1 ].map(k => (M.T[f[0]][k] + M.T[f[1]][k] + M.T[f[2]][k]) / 3), home = top(f[0]),
              x = times(sub(p[1], p[0]), 1 / Math.max(1e-9, len(sub(p[1], p[0])))),
              y = cross(times(n, 1 / Math.max(1e-12, len(n))), x);
        for (let size = .022;; size *= .7) {
            const q = p.map(v => [uv[0] + dot(sub(v, mid), x) * size, uv[1] + dot(sub(v, mid), y) * size]);
            if (size < 1e-4 || foreign(q, home) < .02)
                return t.map((i, k) => ({i, uv : q[k]}));
        }
    });
    console.log('streaks mended', mended);
    return done;
};
const weld = P => {
    const id = new Map();
    return P.map(p => {
        const k = p.join();
        if (!id.has(k))
            id.set(k, id.size);
        return id.get(k);
    });
};
const neighbours = (F, W) => {
    const edge = new Map(), near = F.map(() => []);
    F.forEach((t, f) => {
        for (let k = 0; k < 3; k++) {
            const a = W[t[k]], b = W[t[(k + 1) % 3]], key = a < b ? a * 1e6 + b : b * 1e6 + a, g = edge.get(key);
            if (g === undefined)
                edge.set(key, f);
            else {
                near[f].push(g);
                near[g].push(f);
            }
        }
    });
    return near;
};
const flood = (near, start, allowed) => {
    const seen = new Uint8Array(near.length), stack = [ start ];
    seen[start] = 1;
    while (stack.length)
        for (const g of near[stack.pop()])
            if (!seen[g] && allowed(g)) {
                seen[g] = 1;
                stack.push(g);
            }
    return seen;
};
// a weight field: fixed where the callback gives a value, spread smoothly over the surface between
const spread = (P, F, W, fixed) => {
    const n = Math.max(...W) + 1, near = Array.from({length : n}, () => new Map()),
          value = new Float64Array(n).fill(.5), hold = new Uint8Array(n);
    F.forEach(t => {
        for (let k = 0; k < 3; k++) {
            const i = t[k], j = t[(k + 1) % 3], d = 1 / Math.max(.02, len(sub(P[i], P[j])));
            near[W[i]].set(W[j], d);
            near[W[j]].set(W[i], d);
        }
    });
    P.forEach((p, i) => {
        const v = fixed(p, i);
        if (v !== null) {
            value[W[i]] = v;
            hold[W[i]] = 1;
        }
    });
    const list = near.map(m => [...m]), loose = [...value.keys() ].filter(i => !hold[i] && list[i].length);
    for (let r = 0; r < 4000; r++) {
        let change = 0;
        for (const i of loose) {
            let s = 0, w = 0;
            for (const [j, d] of list[i]) {
                s += value[j] * d;
                w += d;
            }
            const v = value[i] + 1.7 * (s / w - value[i]);
            change = Math.max(change, Math.abs(v - value[i]));
            value[i] = v;
        }
        if (change < 1e-6)
            break;
    }
    return W.map(w => clamp(value[w], 0, 1));
};
// rigid turn of a limb segment with its length fitted along the axis
const segment = (f0, f1, t0, t1) => {
    const a = sub(f1, f0), b = sub(t1, t0), la = len(a), lb = len(b), u = times(a, 1 / la), v = times(b, 1 / lb),
          n = cross(u, v), c = dot(u, v);
    return p => {
        const d = sub(p, f0), s = dot(d, u), q = add(d, times(u, s * (lb / la - 1))), m = cross(n, q),
              k = dot(n, q) / (1 + c);
        return [ 0, 1, 2 ].map(i => t0[i] + q[i] * c + m[i] + n[i] * k);
    };
};
// position across a joint: negative before it, positive behind it
const across = (p, a, j, b) => {
    const u = sub(j, a), v = sub(b, j), n = add(times(u, 1 / len(u)), times(v, 1 / len(v)));
    return dot(sub(p, j), n) / len(n);
};
module.exports = {
    clean,
    weld,
    neighbours,
    flood,
    spread,
    segment,
    across
};
