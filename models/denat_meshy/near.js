// closest place on a mesh whose surface faces the same way as the asking point
const {ramp} = require('./mesh.js');

const closest = (p, a, b, c, out) => {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], acx = c[0] - a[0], acy = c[1] - a[1],
          acz = c[2] - a[2];
    const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    const set = (v, w) => {
        out[0] = 1 - v - w;
        out[1] = v;
        out[2] = w;
        const x = apx - abx * v - acx * w, y = apy - aby * v - acy * w, z = apz - abz * v - acz * w;
        return x * x + y * y + z * z;
    };
    if (d1 <= 0 && d2 <= 0)
        return set(0, 0);
    const bpx = p[0] - b[0], bpy = p[1] - b[1], bpz = p[2] - b[2];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3)
        return set(1, 0);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0)
        return set(d1 / (d1 - d3), 0);
    const cpx = p[0] - c[0], cpy = p[1] - c[1], cpz = p[2] - c[2];
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6)
        return set(0, 1);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0)
        return set(0, d2 / (d2 - d6));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
        const w = (d4 - d3) / (d4 - d3 + d5 - d6);
        return set(1 - w, w);
    }
    const k = 1 / (va + vb + vc);
    return set(vb * k, vc * k);
};

exports.Near = class {
    constructor(P, I, size) {
        this.P = P;
        this.I = I;
        this.size = size;
        const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
        for (let i = 0; i < P.length; i++) {
            lo[i % 3] = Math.min(lo[i % 3], P[i]);
            hi[i % 3] = Math.max(hi[i % 3], P[i]);
        }
        this.lo = lo;
        this.n = lo.map((v, e) => Math.floor((hi[e] - v) / size) + 1);
        const n = I.length / 3, count = new Uint32Array(this.n[0] * this.n[1] * this.n[2] + 1);
        this.N = new Float32Array(n * 3);
        const each = f => {
            for (let t = 0; t < n; t++) {
                const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, r = [];
                for (let e = 0; e < 3; e++)
                    r.push(Math.floor((Math.min(P[a + e], P[b + e], P[c + e]) - lo[e]) / size),
                        Math.floor((Math.max(P[a + e], P[b + e], P[c + e]) - lo[e]) / size));
                for (let z = r[4]; z <= r[5]; z++)
                    for (let y = r[2]; y <= r[3]; y++)
                        for (let x = r[0]; x <= r[1]; x++)
                            f((z * this.n[1] + y) * this.n[0] + x, t);
            }
        };
        for (let t = 0; t < n; t++) {
            const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
            const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
            const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
            const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
            this.N[t * 3] = x / l;
            this.N[t * 3 + 1] = y / l;
            this.N[t * 3 + 2] = z / l;
        }
        each(k => count[k + 1]++);
        for (let i = 1; i < count.length; i++)
            count[i] += count[i - 1];
        this.start = count;
        this.list = new Uint32Array(count[count.length - 1]);
        const at = count.slice();
        each((k, t) => this.list[at[k]++] = t);
        this.mark = new Uint32Array(n);
        this.turn = 0;
    }

    // {t, w, d} of the closest triangle; one that faces away counts as if it lay `penalty` farther
    find(p, normal, far = 3, penalty = .6) {
        const {P, I, N, size, lo, n} = this, c = [ 0, 1, 2 ].map(e => Math.floor((p[e] - lo[e]) / size));
        const w = [ 0, 0, 0 ], best = {t : -1, w : [ 1, 0, 0 ], d : far};
        const turn = ++this.turn, look = (x, y, z) => {
            if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2])
                return;
            const k = (z * n[1] + y) * n[0] + x;
            for (let i = this.start[k]; i < this.start[k + 1]; i++) {
                const t = this.list[i];
                if (this.mark[t] === turn)
                    continue;
                this.mark[t] = turn;
                const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, g = I[t * 3 + 2] * 3;
                const same = N[t * 3] * normal[0] + N[t * 3 + 1] * normal[1] + N[t * 3 + 2] * normal[2];
                const extra = penalty * ramp((.35 - same) / .5);
                const d =
                    Math.sqrt(closest(p, P.subarray(a, a + 3), P.subarray(b, b + 3), P.subarray(g, g + 3), w)) + extra;
                if (d < best.d) {
                    best.d = d;
                    best.t = t;
                    best.w = [ w[0], w[1], w[2] ];
                }
            }
        };
        for (let r = 0; (r - 1) * size < best.d; r++)
            for (let z = -r; z <= r; z++)
                for (let y = -r; y <= r; y++) {
                    const edge = Math.abs(z) === r || Math.abs(y) === r;
                    for (let x = -r; x <= r; x += edge ? 1 : 2 * r || 1)
                        look(c[0] + x, c[1] + y, c[2] + z);
                }
        return best;
    }
};
