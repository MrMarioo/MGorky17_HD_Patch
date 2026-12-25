// node pose.js : writes the glb_pose.js specs pose_body.json and pose_tanks.json and hoses.json (hose axes with the original ring positions); joints are read in sheet units, targets are the game pose
const fs = require('fs');
const FIT = {
    body : [ 20.66, [ -.58, 10.4, 1.7 ] ],
    tanks : [ 24.6, [ -.8, 19.15, -5.1 ] ]
};
const segs = {
    body : [],
    tanks : []
};
const add = (part, name, bone, from, to, r, o = {}) => {
    const [s, d] = FIT[part], raw = p => p.map((x, k) => (x - d[k]) / s);
    segs[part].push({
        name,
        bones : [ bone ],
        from : from.map(raw),
        to,
        r : r / s,
        ...o,
        ...(o.extra ? {extra : o.extra.map(([ a, b, e ]) => [raw(a), raw(b), e / s])} : {})
    });
};

const trunk = [ [ -.6, -8, 0 ], [ -.6, 17, 0 ] ];
add('body', 'trunk', 5, trunk, trunk, 7);
add('body', 'head', 6, [ [ -.6, 22.7, -.4 ], [ -.6, 28, 1 ] ], [ [ -.6, 22.7, -.9 ], [ -.6, 28, .5 ] ], 4.5, {
    extra : [
        [ [ -.6, 24, 4 ], [ -.6, 28, 4 ], 3 ], [ [ -.6, 26, 1.5 ], [ 8.3, 29.8, 9 ], 1.8 ],
        [ [ -.6, 26, 1.5 ], [ -9.4, 29.8, 9 ], 1.8 ]
    ]
});
// the sheet lifted the arms by 32 degrees, the targets are the game joints
const ARMS = [
    [
        'L', 21, [ [ 5.4, 19.8, -.3 ], [ 9.8, 16.9, 1 ], [ 10.1, 13.6, 6.2 ], [ 9.65, 12.6, 7.9 ] ],
        [ [ 5.5, 19.4, -.7 ], [ 7.3, 14.4, 1.3 ], [ 4.9, 12.3, 5.7 ], [ 4.1, 11.7, 7.6 ] ]
    ],
    [
        'R', 25, [ [ -6.6, 19.8, -.3 ], [ -11, 16.9, 1 ], [ -11.3, 13.6, 6.3 ], [ -10.8, 12.7, 8 ] ],
        [ [ -7, 19.7, -.6 ], [ -9.1, 14.9, 1.7 ], [ -6.6, 12.7, 6.1 ], [ -5.6, 12, 7.9 ] ]
    ]
];
for (const [n, b, f, t] of ARMS) {
    add('body', 'upper arm ' + n, b, [ f[0], f[1] ], [ t[0], t[1] ], 2.2);
    add('body', 'forearm ' + n, b + 1, [ f[1], f[2] ], [ t[1], t[2] ], 2);
    add('body', 'hand ' + n, b + 2, [ f[2], f[3] ], [ t[2], t[3] ], 1.8);
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
      mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
const curve = P => {
    const R = [];
    for (let i = 0; i < P.length - 1; i++) {
        const a = P[i - 1] || P[i], b = P[i], c = P[i + 1], d = P[i + 2] || P[i + 1];
        for (let k = 0; k < 40; k++) {
            const t = k / 40;
            R.push(b.map((x, e) => .5 * (2 * x + (c[e] - a[e]) * t + (2 * a[e] - 5 * x + 4 * c[e] - d[e]) * t * t +
                                            (3 * x - a[e] - 3 * c[e] + d[e]) * t * t * t)));
        }
    }
    R.push(P[P.length - 1]);
    return R;
};
const resample = (P, n) => {
    const L = [ 0 ];
    for (let i = 1; i < P.length; i++)
        L.push(L[i - 1] + dist(P[i], P[i - 1]));
    return Array.from({length : n + 1}, (_, k) => {
        const s = L[L.length - 1] * k / n;
        let i = 1;
        while (i < P.length - 1 && L[i] < s)
            i++;
        return mix(P[i - 1], P[i], (s - L[i - 1]) / (L[i] - L[i - 1]));
    });
};
const frame = [ [ -.8, 16, -5 ], [ -.8, 40, -5 ] ];
add('tanks', 'frame', 8, frame, frame, 9.5, {extra : [ [ [ -10, 20.5, -5 ], [ 8.4, 20.5, -5 ], 5 ] ]});
const Y = [ 18.6, 16.8, 15.35, 13.85, 12.35, 10.85, 9.35, 7.85, 6.35, 4.85, 3.35, 1.85, .35, -1.15, -2.65, -4.25 ],
      XL = [ 10.35, 10.8, 11.45, 12.1, 12.75, 13.25, 13.75, 14.15, 14.5, 14.95, 15.2, 15.55, 15.8, 16.05, 16.3, 16.4 ],
      XR =
          [
              -11.95, -12.45, -13.05, -13.7, -14.35, -14.85, -15.3, -15.75, -16.1, -16.55, -16.8, -17.15, -17.4, -17.65,
              -17.9, -17.95
          ],
      rings = JSON.parse(fs.readFileSync('weze.json', 'utf8')), hoses = [];
[[ 'L', 9, XL, rings.lewy.os, [ [ 6.9, 8.9, 8.5 ], [ 2.4, 9.9, 8.4 ] ] ],
    [ 'R', 14, XR, rings.prawy.os, [ [ -9.1, 9.1, 8.7 ], [ -4.1, 10, 8.6 ] ] ]]
    .forEach(([ n, b, X, O, end ]) => {
        const N = 20, F = resample(X.map((x, i) => [x, Y[i], -5.75]), N), start = mix(O[0], O[1], .5),
              path = curve([ start, ...O.slice(1, 5), ...end ]), T = resample(path, N);
        for (let i = 0; i < N; i++)
            add('tanks', 'hose ' + n + i, b, [ F[i], F[i + 1] ], [ T[i], T[i + 1] ], 2, {th : .84});
        hoses.push({root : 8, bone : b, rings : O, path : T});
    });
fs.writeFileSync('hoses.json', JSON.stringify(hoses));
[[ 'body', 45 ], [ 'tanks', 14 ]].forEach(
    ([ g, smooth ]) => fs.writeFileSync('pose_' + g + '.json',
        JSON.stringify({scale : FIT[g][0], smooth, weights : true, segs : segs[g]}).replace(/\{"name"/g, '\n{"name"')));
