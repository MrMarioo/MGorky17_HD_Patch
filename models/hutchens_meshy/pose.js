// node pose.js out.json : spec for repose.js; puts the mirrored Meshy model on the limb axes of the original (from = model units, to = game units)
const fs = require('fs');
const unit = v => v.map(x => x / Math.hypot(...v)), add = (a, b, k) => a.map((x, i) => x + b[i] * k);
const X = (p, s) => [p[0] * s, p[1], p[2]], G = y => (y + .951) * 13.62 - .09;
const segs = [];
const seg = (name, from, to, r, more = {}) => segs.push({name, from, to, r, ...more});
seg('pelvis', [ [ 0, .04, -.03 ], [ 0, .22, -.02 ] ], [ [ -.08, G(.04), -.25 ], [ -.03, G(.22), -.27 ] ], .19, {
    twist : 5,
    th : .94,
    extra : [ [ [ -.08, .06, -.03 ], [ .08, .06, -.03 ], .13 ] ],
});
seg('chest', [ [ 0, .3, -.013 ], [ 0, .56, -.04 ] ], [ [ 0, G(.3), -.25 ], [ 0, G(.56), -.65 ] ], .135, {
    twist : -9,
    th : .95,
    extra : [ [ [ -.07, .5, -.04 ], [ .07, .5, -.04 ], .11 ], [ [ 0, .24, -.02 ], [ 0, .3, -.02 ], .13 ] ],
});
seg('head', [ [ 0, .66, -.02 ], [ 0, .94, -.03 ] ], [ [ -.05, G(.66), -.62 ], [ -.05, G(.94), -.75 ] ], .1, {
    extra : [
        [ [ 0, .72, -.1 ], [ 0, .84, -.06 ], .14 ], [ [ 0, .5, -.19 ], [ 0, .7, -.13 ], .07 ],
        [ [ -.07, .56, .1 ], [ -.08, .72, 0 ], .05 ], [ [ .07, .56, .1 ], [ .08, .72, 0 ], .05 ]
    ],
});
const arm = {
    L : {
        s : 1,
        S : [ 2.5, 20.2, -.55 ],
        E : [ 2.9, 16.4, -.5 ],
        W : [ 3.07, 13.55, .4 ],
        hand : [ .06, -.9, .35 ],
        curl : [ [ -.45, -.88, .1 ], [ -.95, -.05, .05 ], [ -.5, .85, 0 ] ],
        palm : 1.12,
        t : -20
    },
    R : {
        s : -1,
        S : [ -2.45, 20.0, -1.5 ],
        E : [ -2.86, 16.35, -1.96 ],
        W : [ -3.27, 13.5, -1.2 ],
        hand : [ -.2, -.9, .34 ],
        curl : [ [ .4, -.9, .15 ], [ .95, -.1, .1 ], [ .5, .85, .05 ] ],
        palm : 1.36,
        t : 28
    },
};
for (const [n, a] of Object.entries(arm)) {
    const m = p => X(p, a.s), K = add(a.W, unit(a.hand), a.palm), th = .8;
    const from = [ [ .348, -.06, -.11 ], [ .35, -.092, -.109 ], [ .342, -.125, -.105 ], [ .325, -.158, -.1 ] ].map(m),
          to = [ K ];
    a.curl.forEach((d, i) => to.push(add(to[i], unit(d), .36)));
    seg(n + 'upper', [ m([ .165, .54, -.044 ]), m([ .243, .27, -.119 ]) ], [ a.S, a.E ], .062);
    seg(n + 'fore', [ m([ .243, .27, -.119 ]), m([ .327, .04, -.115 ]) ], [ a.E, a.W ], .055,
        {th : .95, twist : a.t * .35});
    seg(n + 'hand', [ m([ .327, .04, -.115 ]), m([ .348, -.06, -.11 ]) ], [ a.W, K ], .045,
        {th, twist : a.t, extra : [ [ m([ .322, .01, -.085 ]), m([ .309, -.1, -.07 ]), .02 ] ]});
    ['finger', 'middle', 'tip'].forEach(
        (name, i) => seg(n + name, [ from[i], from[i + 1] ], [ to[i], to[i + 1] ], .04, {th, twist : a.t}));
}
const leg = {
    L : {
        hip : [ [ .1, .128, 0 ], [ 1.15, 14.6, -.3 ] ],
        knee : [ [ .134, -.41, -.12 ], [ 1.03, 7.35, .1 ] ],
        ankle : [ [ .166, -.8, -.31 ], [ 1.12, 1.7, -2.33 ] ],
        heel : [ [ .164, -.93, -.41 ], [ .745, .16, -3.43 ] ],
        toe : [ [ .202, -.93, -.113 ], [ 1.92, .16, -.13 ] ]
    },
    R : {
        hip : [ [ -.1, .128, -.07 ], [ -1.15, 14.6, -.3 ] ],
        knee : [ [ -.124, -.385, .118 ], [ -2.04, 7.6, 1.4 ] ],
        ankle : [ [ -.144, -.8, .18 ], [ -2.54, 1.74, 1.42 ] ],
        heel : [ [ -.138, -.93, .121 ], [ -2.12, .17, .87 ] ],
        toe : [ [ -.186, -.93, .408 ], [ -4.19, .17, 3.57 ] ]
    },
};
for (const [n, l] of Object.entries(leg)) {
    const pair = (a, b) => [[ a[0], b[0] ], [ a[1], b[1] ]];
    seg(n + 'thigh', ...pair(l.hip, l.knee), .1);
    seg(n + 'shin', ...pair(l.knee, l.ankle), .08);
    seg(n + 'foot', ...pair(l.heel, l.toe), .06, {th : .87});
}
segs.forEach(s => s.bones = [ 0 ]);
fs.writeFileSync(process.argv[2], JSON.stringify({
    scale : 13.62,
    smooth : 60,
    less : {n : 6, segs : [ 'L', 'R' ].flatMap(s => ['hand', 'finger', 'middle', 'tip'].map(n => s + n))},
    more : {n : 500, segs : [ 'pelvis', 'chest', 'Lupper', 'Rupper', 'Lthigh', 'Rthigh' ]},
    weights : true,
    segs
}));
