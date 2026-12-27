// Shared by wypal.js, tekstura.js, zloz.js and barwa.js: sizes of the machine in game units, the texture layout and the lines measured on the Meshy model.
// Front looks towards -x. Every wall owns one flat field of the texture, D pixels per unit in both directions; a runs right and b down when the wall is seen from outside.
const {clamp, mix} = require('./lib.js');
const HW = 9.02, Y0 = -4, YC = 12.13, Y1 = 31.16, ROOF = {
    x : .54,
    z : 6.76
},
      A = Math.atan2(HW + ROOF.x, Y1 - YC), LEAN = (HW - ROOF.z) / (Y1 - YC);
const W = 2048, D = 37, YT = 29.75, SLOPE = 19.92, STRETCH = Math.hypot(1, LEAN), WIDE = 2 * HW;
const FIELDS = {
    front : {x : 8, y : 8, w : WIDE, h : SLOPE + YC - Y0},
    right : {x : 692, y : 8, w : WIDE, h : (YT - YC) * STRETCH + YC - Y0, turned : true},
    back : {x : 1372, y : 706, w : WIDE, h : YT - Y0},
    left : {x : 8, y : 1372, w : WIDE, h : (YT - YC) * STRETCH + YC - Y0, turned : true},
    roof : {x : 698, y : 698, w : 16.4, h : 11.65},
    dark : {x : 698, y : 1150, w : 17.4, h : 2.6},
    bottom : {x : 698, y : 1266, w : 17.4, h : 2.1}
};
const pixel = (f, a, b) => {
    const r = FIELDS[f];
    return r.turned ? [ r.x + b * D, r.y + (r.w - a) * D ] : [ r.x + a * D, r.y + b * D ];
};
const uv = (f, a, b) => pixel(f, a, b).map(x => x / W);

const halfWidth = q => HW - q * (HW - ROOF.z) / Math.hypot(HW + ROOF.x, Y1 - YC);
const drop = y => y > YC ? (YT - y) * STRETCH : (YT - YC) * STRETCH + YC - y;
const height = b => b < (YT - YC) * STRETCH ? YT - b / STRETCH : YC - (b - (YT - YC) * STRETCH);

// pictures of wypal.js; the measurements below are in pixels of a 720x1400 picture with 700 pixels per GLB unit
const VIEW = {
    W : 1240,
    H : 2400,
    Z : 1200,
    A
};
const inView = (x, y) => [VIEW.W / 2 + (x - 360) * VIEW.Z / 700, VIEW.H / 2 + (y - 700) * VIEW.Z / 700];
const table = T => x => {
    let i = 1;
    while (i < T.length - 1 && x > T[i][0])
        i++;
    const [a, b] = [ T[i - 1], T[i] ];
    return mix(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0])));
};
// distance up the slope and the picture row that belongs there
const RAIL = 1, ROWS = {
    lip : 0,
    glass0 : .76,
    disc0 : 3.28,
    disc1 : 12.58,
    glass1 : 13.66,
    sign0 : 14.6,
    sign1 : 18.5,
    cap : 19.44
};
const slopeRow = table([
    [ ROWS.lip, 913 ], [ ROWS.glass0, 884 ], [ ROWS.disc0, 769 ], [ ROWS.disc1, 424 ], [ ROWS.glass1, 375 ],
    [ ROWS.sign0, 340 ], [ ROWS.sign1, 195 ], [ ROWS.cap, 161 ]
]);
const outerPx = row => 212.5 + .125 * row;
const innerPx = row => row > 357 ? 227.5 + (row - 390) * .1138 : 201 + (row - 195) * .131;
const slopePx = (z, q) => {
    const row = slopeRow(q), w = halfWidth(q), s = Math.abs(z), o = outerPx(row) - 2, i = innerPx(row);
    return [ 360 + Math.sign(z) * (s < w - RAIL ? s / (w - RAIL) * i : mix(i, o, clamp((s - w + RAIL) / RAIL))), row ];
};
// lower front: one scale in both directions
const FLAT = {
    x : 8.97 / 320,
    y : (YC - .04 - Y0) / 580
};
const flatPx = (z, y) => [360 + clamp(z / FLAT.x, -317, 317), clamp(785 + (YC - .04 - y) / FLAT.y, 790, 1361)];
const flatAt = (x, y) => [(x - 360) * FLAT.x, YC - .04 - (y - 785) * FLAT.y];
const box = (x0, y0, x1, y1) => {
    const p = flatAt(x0, y0), q = flatAt(x1, y1);
    return {z0 : p[0], z1 : q[0], y1 : p[1], y0 : q[1]};
};
const FRONT = {
    plate : box(79, 815, 661, 1041),
    slot : box(108, 842, 242, 1010),
    pocket : box(133, 866, 219, 990),
    flap : 907,
    niche : box(349, 845, 651, 1010),
    hole : box(366, 861, 636, 994)
};
FRONT.flapY = flatAt(0, FRONT.flap)[1];

// layout of the side walls, measured on the flat right wall of the original; x runs from the front to the back
const SIDE = {
    rim : .36,
    stripe : [
        [ -2.22, Y0 - 1 ], [ -1.17, Y0 - 1 ], [ -1.17, 9.33 ], [ 12, 26.83 ], [ 12, 28.57 ], [ -1.25, 10.92 ],
        [ -2.22, 15.25 ], [ -6.72, 14.98 ], [ 5.48, 29.05 ], [ -6, 29.05 ], [ -12, 12.3 ], [ -9.02, 11.28 ],
        [ -2.22, 8.92 ]
    ],
    // lower edge of the yellow triangle and the middle of the text
    triangle : {x : -6.72, y : 14.98, k : 1.153},
    text : {cx : 2.29, cy : 21.3, angle : 51 * Math.PI / 180}
};
// the body stands a little inside the outline of the original, the screen frame and the roof reach it
const SINK = .35, HULL = {
    x0 : SINK - HW,
    x1 : HW - .05,
    z : HW - .05,
    yc : YC - .04
};
const hullFront = y => HULL.x0 + Math.max(0, y - HULL.yc) * Math.tan(A);
const hullSide = y => HULL.z - Math.max(0, y - HULL.yc) * LEAN;
// groove along the back edge of the yellow stripe: left and right border from the floor to the back edge
const groove = (x, side) => {
    const k = 1.328, line = 9.6 + .97 * k, off = Math.hypot(1, k) * (side ? 1.286 : .22);
    return line + k * x - off;
};
const GROOVE = [ -.94, .08 ].map((x, i) => ({x, y : groove(x, i), at : X => groove(X, i)}));

// screws: on the front where Meshy has them, on the other walls in the corners of the panels; d = depth of the wall below the outline
const slopeAt = (x, row) => {
    let a = 0, b = ROWS.cap;
    for (let i = 0; i < 40; i++)
        slopeRow((a + b) / 2) > row ? a = (a + b) / 2 : b = (a + b) / 2;
    const w = halfWidth(a), s = Math.abs(x - 360), i = innerPx(row), o = outerPx(row) - 2;
    return [ Math.sign(x - 360) * (s < i ? s / i * (w - RAIL) : w - RAIL + (s - i) / (o - i) * RAIL), a ];
};
const SCREWS = [
    ...[[ 152, 387 ], [ 568, 387 ], [ 124, 569 ], [ 597, 573 ], [ 97, 859 ], [ 355, 859 ], [ 622, 859 ]].map(
        p => [...p, SINK, .21]),
    ...[[ 143, 362 ], [ 576, 362 ], [ 69, 896 ], [ 654, 893 ], [ 158, 175 ], [ 562, 175 ]].map(p => [...p, 0, .19])
].map(([ x, row, d, r ]) => {
    const [u, v] = slopeAt(x, row);
    return {wall : 'slope', u, v, d, r};
});
for (const [x, y] of [[ 64, 810 ], [ 64, 1337 ], [ 657, 1337 ]]) {
    const [u, v] = flatAt(x, y);
    SCREWS.push({wall : 'front', u, v, d : SINK, r : .17});
}
for (const v of [-2.95, 10.9, 28.45]) {
    for (const g of [-1, 1])
        SCREWS.push({wall : 'back', u : g * (hullSide(v) - .95), v, d : .12, r : .21});
    for (const wall of ['right', 'left'])
        SCREWS.push({wall, u : hullFront(v) + 1.02, v, d : .2, r : .21}, {wall, u : HULL.x1 - .95, v, d : .2, r : .21});
}

module.exports = {
    SCREWS,
    STRAIGHT : FLAT.y,
    SINK,
    HULL,
    hullFront,
    hullSide,
    GROOVE,
    HW,
    Y0,
    YC,
    Y1,
    ROOF,
    A,
    LEAN,
    W,
    D,
    YT,
    SLOPE,
    FIELDS,
    VIEW,
    RAIL,
    ROWS,
    FRONT,
    SIDE,
    pixel,
    uv,
    halfWidth,
    drop,
    height,
    inView,
    slopeRow,
    slopePx,
    flatPx,
    flatAt
};
