// Shape of the basin in world units of the original wanna.msh and the texture layout shared by all scripts.
const W = 2048, PAD = 8;
// outer planes of the original walls
const BOX = {
    x : [ -18.0123348, 19.5809841 ],
    y : [ -4.261477, 12.059967 ],
    z : [ -10.8947296, 10.8947296 ]
};
// how far the parts stand out of those planes
const RIM_OUT = .28, BAND_OUT = .09, BOLT_OUT = .28;
const BAND_TOP = BOX.y[0] + 2.35, RIM_LOW = BOX.y[1] - 1.3;
// inner edge of the flat rim, foot of its inner wall and level of the liquid there
const RIM_IN = 1.25, LIP = 1.6, EDGE_Y = 10.5;
const ROWS = 8, BOLT_R = .33, PLATE_BOLTS = 3;
// density of the walls and of the top, px per unit
const D = 32.5, T = 42;

const long = BOX.x[1] - BOX.x[0], short = BOX.z[1] - BOX.z[0], high = BOX.y[1] - BOX.y[0];
// h: axis and direction of "to the right" for a viewer standing in front of the wall, n: direction of the wall
const WALLS = {
    front : {h : [ 0, 1 ], n : [ 2, 1 ], len : long, cols : 24, plates : 5},
    right : {h : [ 2, -1 ], n : [ 0, 1 ], len : short, cols : 14, plates : 3},
    back : {h : [ 0, -1 ], n : [ 2, -1 ], len : long, cols : 24, plates : 5},
    left : {h : [ 2, 1 ], n : [ 0, -1 ], len : short, cols : 14, plates : 3}
};
const size = u => Math.round(u);
const topH = size((short + 2 * RIM_OUT) * T) + 2 * PAD, wallH = size(high * D) + 2 * PAD;
const place = {
    front : [ 0, topH ],
    right : [ size((long + 2 * RIM_OUT) * D) + 2 * PAD, topH ],
    back : [ 0, topH + wallH ],
    left : [ size((long + 2 * RIM_OUT) * D) + 2 * PAD, topH + wallH ]
};
for (const [name, f] of Object.entries(WALLS)) {
    f.x = place[name][0] + PAD;
    f.y = place[name][1] + PAD;
    f.w = size((f.len + 2 * RIM_OUT) * D);
    f.hgt = size(high * D);
}
const TOP = {
    x : PAD,
    y : PAD,
    w : size((long + 2 * RIM_OUT) * T),
    hgt : size((short + 2 * RIM_OUT) * T)
};
const side = TOP.x + TOP.w + 2 * PAD;
const BOTTOM = {
    x : side,
    y : PAD,
    w : 400,
    hgt : 240
};
const BOLTS = [ 0, 1, 2, 3 ].map(i => ({x : side + i * 100, y : 280, w : 84, hgt : 84}));

const axis = [ 'x', 'y', 'z' ];
// distance from the left end of a wall
const along = (f, p) => f.h[1] > 0 ? p[f.h[0]] - BOX[axis[f.h[0]]][0] : BOX[axis[f.h[0]]][1] - p[f.h[0]];
const wallUv = (f, p) => [(f.x + (along(f, p) + RIM_OUT) / (f.len + 2 * RIM_OUT) * f.w) / W,
    (f.y + (BOX.y[1] - p[1]) / high * f.hgt) / W];
// The top is seen straight from above, but the steep inner wall of the rim gets STEEP px, as if it were unfolded.
// span: world length and pixels of the whole axis; toPx and toWorld count from the outer edge of the rim.
const FLAT = 57, STEEP = 46, RIM = RIM_OUT + RIM_IN, FOOT = RIM_OUT + LIP;
const span = {
    x : [ long + 2 * RIM_OUT, TOP.w ],
    z : [ short + 2 * RIM_OUT, TOP.hgt ]
};
const toPx = ([ len, px ], a) => {
    const d = Math.min(a, len - a), k = (px / 2 - FLAT - STEEP) / (len / 2 - FOOT);
    const p = d < RIM    ? d / RIM * FLAT
              : d < FOOT ? FLAT + (d - RIM) / (FOOT - RIM) * STEEP
                         : FLAT + STEEP + (d - FOOT) * k;
    return a <= len / 2 ? p : px - p;
};
const toWorld = ([ len, px ], p) => {
    const e = Math.min(p, px - p), k = (px / 2 - FLAT - STEEP) / (len / 2 - FOOT);
    const d = e < FLAT           ? e / FLAT * RIM
              : e < FLAT + STEEP ? RIM + (e - FLAT) / STEEP * (FOOT - RIM)
                                 : FOOT + (e - FLAT - STEEP) / k;
    return p <= px / 2 ? d : len - d;
};
const topUv =
    p => [(TOP.x + toPx(span.x, p[0] - BOX.x[0] + RIM_OUT)) / W, (TOP.y + toPx(span.z, p[2] - BOX.z[0] + RIM_OUT)) / W];

module.exports = {
    W,
    PAD,
    BOX,
    RIM_OUT,
    BAND_OUT,
    BOLT_OUT,
    BAND_TOP,
    RIM_LOW,
    RIM_IN,
    LIP,
    EDGE_Y,
    ROWS,
    BOLT_R,
    PLATE_BOLTS,
    D,
    T,
    WALLS,
    TOP,
    BOTTOM,
    BOLTS,
    long,
    short,
    high,
    along,
    wallUv,
    topUv,
    FLAT,
    STEEP,
    span,
    toWorld
};
