// node pose.js out.json : glb_pose.js spec; "from" = joints of the mirrored Meshy model, "to" = joints of the original in frame 3529, the pose of the reference sheet
const fs = require('fs'), S = 13.57;
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      un = a => a.map(x => x / Math.hypot(...a));
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
const turn = (a, c, v) => {
    const x = cr(a, c), o = dot(a, c), s = cr(x, v), d = dot(x, v);
    return v.map((e, k) => e * o + s[k] + x[k] * d / (1 + o));
};
const segs = [];
// side = [direction in the source, the same direction in the target], fixes the roll of the part
const seg = (name, bones, from, to, r, th, side, extra) => {
    const a = un(sub(from[1], from[0])), c = un(sub(to[1], to[0])),
          flat = (v, n) => un(v.map((x, k) => x - n[k] * dot(v, n)));
    const have = turn(a, c, flat(side[0], a)), want = flat(side[1], c);
    const twist = Math.atan2(dot(cr(have, want), c), dot(have, want)) * 180 / Math.PI;
    segs.push({name, bones, from, to, r, th, twist : +twist.toFixed(3), ...(extra ? {extra} : {})});
};
const yaw = (deg, roll = 0) => [Math.cos(deg / 57.3), roll, -Math.sin(deg / 57.3)], X = [ 1, 0, 0 ];

seg('miednica', [ 6 ], [ [ 0, 0, -.077 ], [ 0, .2, -.058 ] ], [ [ 0, 12.9, .4 ], [ 0, 15.75, .45 ] ], .17, .9,
    [ X, yaw(6) ], [ [ [ -.09, .03, -.07 ], [ .09, .03, -.07 ], .13 ] ]);
seg('brzuch', [ 6, 7 ], [ [ 0, .2, -.058 ], [ 0, .4, -.01 ] ], [ [ 0, 15.75, .45 ], [ -.1, 18.4, .8 ] ], .17, .9,
    [ X, yaw(11, .05) ], [ [ [ -.07, .3, -.03 ], [ .07, .3, -.03 ], .13 ] ]);
seg('klatka', [ 7 ], [ [ 0, .4, -.01 ], [ 0, .62, -.006 ] ], [ [ -.1, 18.4, .8 ], [ -.33, 21.25, .55 ] ], .17, .9,
    [ X, yaw(17, .1) ], [ [ [ -.09, .5, -.01 ], [ .09, .5, -.01 ], .13 ] ]);
seg('glowa', [ 26 ], [ [ 0, .67, .02 ], [ 0, .84, .078 ] ], [ [ -.36, 21.8, .8 ], [ -.27, 24.13, 1.06 ] ], .11, .97,
    [ X, yaw(3, -.04) ], [ [ [ 0, .74, -.09 ], [ 0, .68, -.1 ], .06 ] ]);

const ARM =
          [
              [ -.175, .555, -.02 ], [ -.283, .275, -.105 ], [ -.395, .03, -.058 ], [ -.413, -.07, -.053 ],
              [ -.395, -.158, -.048 ]
          ],
      TO = {
          P : [
              [ -2.77, 20.24, 1.15 ], [ -3.51, 16.14, 2.67 ], [ -3.41, 13.81, 4.79 ], [ -3.53, 13.02, 5.1 ],
              [ -3.23, 12.27, 4.97 ]
          ],
          L : [
              [ 2.12, 20.76, -.36 ], [ 2.38, 16.89, -2.48 ], [ 3.27, 13.87, -2.41 ], [ 3.51, 13.08, -2.39 ],
              [ 3.02, 12.36, -2.26 ]
          ]
      },
      BONE = {
          P : [ 17, 18, 19, 20 ],
          L : [ 9, 10, 11, 12 ]
      };
for (const [h, s] of [[ 'P', 1 ], [ 'L', -1 ]]) {
    const F = ARM.map(p => [p[0] * s, p[1], p[2]]), T = TO[h].map(p => p);
    // the cuff ends slightly above the wrist, otherwise the palm would have to be squeezed
    T[2] = mix(T[2], T[1], .06);
    T[4] = mix(T[3], T[4], 1.12);
    const wide = [ .333 * s, 0, .943 ], hand = h === 'P' ? [ .42, .13, .9 ] : [ .37, .06, .93 ],
          arm = [ Math.sin(17 / 57.3), 0, Math.cos(17 / 57.3) ], Z = [ 0, 0, 1 ];
    seg('ramie ' + h, [ BONE[h][0] ], [ F[0], F[1] ], [ T[0], T[1] ], .075, .82, [ Z, arm ]);
    seg('przedramie ' + h, [ BONE[h][1] ], [ F[1], F[2] ], [ T[1], T[2] ], .065, .8,
        [ mix(Z, wide, .5), mix(arm, hand, .5) ]);
    seg('dlon ' + h, [ BONE[h][2] ], [ F[2], F[3] ], [ T[2], T[3] ], .055, .74, [ wide, hand ]);
    seg('palce ' + h, [ BONE[h][3] ], [ F[3], F[4] ], [ T[3], T[4] ], .055, .74, [ wide, hand ]);
}

const toe = deg => [Math.sin(deg / 57.3), 0, Math.cos(deg / 57.3)];
const LEG = {
    P : {
        bones : [ 30, 31, 32 ],
        from : [ [ -.11, .1176, -.07 ], [ -.15, -.39, .065 ], [ -.197, -.81, .085 ] ],
        to : [ [ -1.94, 14.51, .13 ], [ -1.35, 7.55, 2.51 ], [ -1.35, 1.93, .95 ] ],
        sole : [ [ -.216, .158 ], -9.7 ],
        dst : [ [ -1.87, 1.83 ], -33.1 ],
        roll : [ -8, -22 ]
    },
    L : {
        bones : [ 1, 2, 3 ],
        from : [ [ .117, .1176, -.07 ], [ .16, -.41, -.11 ], [ .195, -.815, -.222 ] ],
        to : [ [ 1.91, 14.52, -.25 ], [ 1.24, 7.18, -.36 ], [ 1.16, 1.82, -2.67 ] ],
        sole : [ [ .2115, -.1606 ], 12 ],
        dst : [ [ 1.57, -1.73 ], 18.5 ],
        roll : [ 2, 6 ]
    }
};
for (const h in LEG) {
    const g = LEG[h], a = toe(g.sole[1]), b = toe(g.dst[1]), y = -.93, H = .13;
    seg('udo ' + h, [ g.bones[0] ], [ g.from[0], g.from[1] ], [ g.to[0], g.to[1] ], .1, .86, [ X, yaw(g.roll[0]) ]);
    seg('lydka ' + h, [ g.bones[1] ], [ g.from[1], g.from[2] ], [ g.to[1], g.to[2] ], .085, .88,
        [ X, yaw(g.roll[1]) ]);
    seg('stopa ' + h, [ g.bones[2] ], [ -1, 1 ].map(k => [g.sole[0][0] + a[0] * H * k, y, g.sole[0][1] + a[2] * H * k]),
        [ -1, 1 ].map(
            k => [g.dst[0][0] + b[0] * H * k * S * .85, (y + .9517) * S * .9, g.dst[0][1] + b[2] * H * k * S * .85]),
        .06, .9, [ [ 0, 1, 0 ], [ 0, 1, 0 ] ]);
}
fs.writeFileSync(process.argv[2], JSON.stringify({scale : S, smooth : 220, weights : true, segs}, null, 1));
