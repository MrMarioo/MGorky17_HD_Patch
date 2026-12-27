// k: world units of the game in one unit of the result.
// Level camera from .lev (initCamera) and the background .cfg (v, t, tl). Formulas from 0x42d173, 0x4415d0 and 0x41cf89; world scale cameraScale or 0.0057 (0x4216e0).
const fs = require('fs');
// own: {M, T} read from the running game, for cameras with a roll (camBan)
module.exports = (lev, cfg, W, H, k = 1, own = null) => {
    const L = fs.readFileSync(lev, 'latin1'), g = k => +L.match(new RegExp('\\b' + k + '\\s*=\\s*([-\\d.]+)'))[1];
    // the game divides the vertical scale by aspectRatio (1 when the level has none)
    const ar = L.match(/^[ \t]*aspectRatio\s*=\s*([\d.]+)/m), aspect = ar && +ar[1] > 0 ? +ar[1] : 1;
    const cs = L.match(/\bcameraScale\s*=\s*([\d.]+)/), S = (cs && +cs[1] > 0 ? +cs[1] : .0057) * k;
    const C = Object.fromEntries(
        fs.readFileSync(cfg, 'latin1').split(/\r?\n/).filter(Boolean).map(l => l.trim().split(/\s+/)).map(([ k,
            v ]) => [k, +v]));
    const e = [ g('viewX'), g('viewY'), g('viewZ') ], a = [ g('aimX'), g('aimY'), g('aimZ') ], ang = g('angle'),
          back = g('backPlane'), nd = v => {
              const l = Math.hypot(...v);
              return v.map(x => x / l);
          };
    const b = nd(e.map((x, i) => x - a[i])), r = nd([ b[2], 0, -b[0] ]),
          u = [ b[1] * r[2] - b[2] * r[1], b[2] * r[0] - b[0] * r[2], b[0] * r[1] - b[1] * r[0] ];
    const t = Math.tan(ang * Math.PI / 360), sz = 1 / (1 - back), sx = sz * W / (640 * t),
          sy = sz * W / (480 * t * aspect);
    const M = own ? own.M : [...r.map(x => x * sx), ...u.map(x => x * sy), ...b.map(x => x * sz) ],
          T = own ? own.T : [ 0, 1, 2 ].map(i => -(M[i * 3] * e[0] + M[i * 3 + 1] * e[1] + M[i * 3 + 2] * e[2]));
    const D = Math.hypot(C.vx - C.tx, C.vy - C.ty, C.vz - C.tz), sl = 65536 / C.tl * 0.99063, za = sl * (D + C.tl),
          zb = sl / sz, SX = W / 2 - 320, SY = H / 2 - 240;
    const inv = (() => {
        const [a, b, c, d, e, f, g, h, i] = M, A = e * i - f * h, B = -(d * i - f * g), Cc = d * h - e * g,
                                       Dd = a * A + b * B + c * Cc;
        return [
            A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), Cc, -(a * h - b * g), a * e - b * d
        ].map(x => x / Dd);
    })();
    return {
        M,
        T,
        S,
        za,
        zb,
        SX,
        SY,
        eye : e,
        f : W / (2 * t),
        zc : z => (z - za) / zb,
        proj : w => {
            const A = S * w[0], B = S * w[2], Cc = S * w[1], X = A * M[0] + B * M[1] + Cc * M[2] + T[0],
                  Y = A * M[3] + B * M[4] + Cc * M[5] + T[1], Z = A * M[6] + B * M[7] + Cc * M[8] + T[2], k = -1 / Z;
            return [ (k * X + 1) * 320 + SX, (-k * Y + 1) * 240 + SY, Z ];
        },
        unproj : (x0, y0, Z) => {
            const x = x0 - SX, y = y0 - SY, X = -(x / 320 - 1) * Z, Y = -(1 - y / 240) * Z,
                  q = [ X - T[0], Y - T[1], Z - T[2] ],
                  p = [ 0, 1, 2 ].map(r => inv[r * 3] * q[0] + inv[r * 3 + 1] * q[1] + inv[r * 3 + 2] * q[2]);
            return [ p[0] / S, p[2] / S, p[1] / S ];
        }
    };
};
