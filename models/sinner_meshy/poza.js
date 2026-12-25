// node poza.js : glb_pose.js specs poza_<part>.json; "from" = joints of the Meshy parts in frame 476 (the sheet was drawn in it), "to" = joints of the original in that frame, taken back to the rest pose with the bone matrices, including the roll
const fs = require('fs'), A = require('../../tools/anim_lib.js'), B = A.bfr('../_test_anim/pliki/sinner3.bfr'),
      FRAME = 476;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, k) => x - b[k]),
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      un = a => a.map(x => x / Math.hypot(...a));
const back = (b, v) => {
    const m = B.mat(FRAME, b);
    return [ 0, 1, 2 ].map(i => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
}, rest = (b, p) => back(b, sub(p, B.mat(FRAME, b).slice(9, 12)));
// shortest rotation that takes direction a to c
const turn = (a, c, v) => {
    const x = cr(a, c), o = dot(a, c), s = cr(x, v), d = dot(x, v);
    return v.map((e, k) => e * o + s[k] + x[k] * d / (1 + o));
};
const S = {
    cialo : [],
    rekaL : [],
    rekaP : []
};
const add = (part, name, bone, from, to, r, o = {}) => {
    const a = un(sub(from[1], from[0])), c = un(sub(to[1], to[0])), e = un(back(bone, c)),
          u = un(cr(a, Math.abs(a[1]) < .8 ? [ 0, 1, 0 ] : [ 1, 0, 0 ])), want = back(bone, turn(a, c, u)),
          have = turn(a, e, u), twist = Math.atan2(dot(cr(have, want), e), dot(have, want)) * 180 / Math.PI;
    S[part].push({name, bones : [ bone ], from, to : to.map(p => rest(bone, p)), r, twist : +twist.toFixed(3), ...o});
};
const mirror = p => [-p[0], p[1], p[2]];

const T = (...a) => add('cialo', ...a);
T('tulow', 5, [ [ 0, -6.5, 2.6 ], [ 0, 3.6, 2.6 ] ], [ [ .1, -5.9, 2.6 ], [ .1, 2.2, 2.6 ] ], 3.2, {
    th : .9,
    extra : [
        [ [ 0, -5, 1.5 ], [ 0, 0, 1.5 ], 2.9 ], [ [ -2.6, .5, 1 ], [ -2.6, .5, 6 ], 2.6 ],
        [ [ 2.6, .5, 1 ], [ 2.6, .5, 6 ], 2.6 ]
    ]
});
for (const [h, m] of [[ 'L', p => p ], [ 'P', mirror ]])
    T('dziob ' + h, 5, [ [ 2.1, .3, 6 ], [ 1, -5, 9.1 ] ].map(m), [ [ 1.95, -.45, 5.65 ], [ 1, -4, 7.1 ] ].map(m), 1.1,
        {th : .85});
T('nasada', 4, [ [ 0, -3.2, -.4 ], [ 0, -5.2, -1.4 ] ], [ [ 0, -3.2, -.3 ], [ .3, -5.2, -1 ] ], 1.9);
T('ogon 1', 0, [ [ 0, -5.2, -1.4 ], [ 0, -6, -4.5 ] ], [ [ .3, -5.2, -1 ], [ 1.1, -5.65, -4.5 ] ], 1.9, {th : .88});
T('ogon 2', 1, [ [ 0, -6, -4.5 ], [ 0, -6.1, -8 ] ], [ [ 1.1, -5.65, -4.5 ], [ 1.2, -5.8, -8 ] ], 1.6, {th : .88});
T('ogon 3', 2, [ [ 0, -6.1, -8 ], [ 0, -6.2, -10.6 ] ], [ [ 1.2, -5.8, -8 ], [ 1, -6.45, -10.6 ] ], 1.3);
T('szpic', 3, [ [ 0, -6.2, -10.6 ], [ 0, -6.6, -14.6 ] ], [ [ 1, -6.45, -10.6 ], [ .25, -7.1, -14.9 ] ], 1.1);

const ARM = [ [ 3.13, -3.54, 1.93 ], [ 5.1, -4.8, 1.6 ], [ 5.75, -6.05, 4.2 ], [ 5.9, -7.1, 5.9 ], [ 5.2, -8.6, 7.2 ] ],
      TO = {
          L : [
              [ 7, 8, 9, 11 ],
              [ [ 2.85, -2.3, 4.1 ], [ 3.3, -4.7, 1.8 ], [ 4.4, -5.9, 4.3 ], [ 5.9, -6.3, 5.3 ], [ 5.7, -7.6, 6.3 ] ]
          ],
          P : [
              [ 12, 13, 14, 16 ],
              [ [ -2.2, -3, 4.5 ], [ -5.1, -4.3, 3.7 ], [ -4.8, -6, 6.3 ], [ -5.1, -6.5, 8.2 ], [ -4.7, -7.8, 9 ] ]
          ]
      };
for (const [h, m] of [[ 'L', p => p ], [ 'P', mirror ]])
    ['ramie', 'przedramie', 'dlon', 'szpony'].forEach(
        (n, k) => add('reka' + h, n, TO[h][0][k], [ ARM[k], ARM[k + 1] ].map(m), [ TO[h][1][k], TO[h][1][k + 1] ],
            [ 1.2, .9, .9, .9 ][k], {th : [ 1.15, 1, .9, .85 ][k]}));
for (const g in S)
    fs.writeFileSync('poza_' + g + '.json',
        JSON.stringify({scale : 1, smooth : g === 'cialo' ? 500 : 25, weights : true, segs : S[g]})
            .replace(/\{"name"/g, '\n{"name"'));
