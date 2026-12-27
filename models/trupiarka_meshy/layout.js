const W = 2048;
// Flat middle of the sheet (units of the game); the skirt starts at its outline and turns down over an edge of radius R.
const X = [ -16.52, 17.96 ], Z = [ -8.16, 8.16 ], R = 1.5, EDGE_Y = 14.4, TOP_Y = 16;
const CORNER = 4, ARC = 2.5, HEM_MIN = 5.52, TOP_MAX = 18.683;
const DX = X[1] - X[0], DZ = Z[1] - Z[0], LOOP = 2 * (DX + DZ) + 4 * CORNER;

// The outline runs front, right, back, left; every corner is a fan of CORNER units around one point.
const PARTS = [
    {len : DX, from : [ X[0], Z[1] ], dir : [ 1, 0 ], n : [ 0, 1 ]}, {len : CORNER, at : [ X[1], Z[1] ], turn : 0},
    {len : DZ, from : [ X[1], Z[1] ], dir : [ 0, -1 ], n : [ 1, 0 ]}, {len : CORNER, at : [ X[1], Z[0] ], turn : 1},
    {len : DX, from : [ X[1], Z[0] ], dir : [ -1, 0 ], n : [ 0, -1 ]}, {len : CORNER, at : [ X[0], Z[0] ], turn : 2},
    {len : DZ, from : [ X[0], Z[0] ], dir : [ 0, 1 ], n : [ -1, 0 ]}, {len : CORNER, at : [ X[0], Z[1] ], turn : 3}
];
let sum = 0;
for (const p of PARTS) {
    p.s = sum;
    sum += p.len;
}
const wrap = s => s - Math.floor(s / LOOP) * LOOP;
const direction = (turn, k) => {
    const w = Math.PI / 2 * (1 - turn - k);
    return [ Math.cos(w), Math.sin(w) ];
};
// Point c of the outline, its outward direction n and the part it belongs to (k = position in the part, 0..1).
const outline = s0 => {
    const s = wrap(s0);
    let i = PARTS.length - 1;
    while (PARTS[i].s > s)
        i--;
    const p = PARTS[i], k = (s - p.s) / p.len;
    if (p.at)
        return {part : i, k, corner : true, c : p.at, n : direction(p.turn, k)};
    return {part : i, k, corner : false, c : p.from.map((x, j) => x + p.dir[j] * k * p.len), n : p.n};
};

// Lower hem of the original sheet as (position on the outline, height).
const front = x => x - X[0], right = z => PARTS[2].s + Z[1] - z, back = x => PARTS[4].s + X[1] - x,
      left = z => PARTS[6].s + z - Z[0];
const HEM = [
    [ front(1.876), 7.331 ], [ front(10.065), 9.18 ], [ PARTS[1].s + CORNER / 2, 11.312 ], [ right(.116), 5.52 ],
    [ right(-4.771), 8.416 ], [ PARTS[3].s + CORNER / 2, 7.624 ], [ back(8.901), 8.016 ], [ back(2.123), 9.12 ],
    [ back(-9.007), 8.463 ], [ PARTS[5].s + CORNER / 2, 12.055 ], [ left(.193), 6.835 ],
    [ PARTS[7].s + CORNER / 2, 11.312 ]
];
const rawHem = s0 => {
    const s = wrap(s0 - HEM[0][0]) + HEM[0][0];
    const i = HEM.findIndex((p, k) => s >= p[0] && s <= (HEM[k + 1] ? HEM[k + 1][0] : HEM[0][0] + LOOP));
    const a = HEM[i], b = HEM[i + 1] || [ HEM[0][0] + LOOP, HEM[0][1] ];
    return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]);
};
const WAVES = [ [ 11, .2, 1 ], [ 19, .15, 2.4 ], [ 31, .1, .6 ] ];
const HS = .05, NH = Math.round(LOOP / HS), SOFT = 1.1;
const hems = Float64Array.from({length : NH}, (_, i) => {
    let a = 0, w = 0;
    for (let d = -3 * SOFT; d <= 3 * SOFT; d += .1) {
        const g = Math.exp(-d * d / 2 / SOFT / SOFT);
        a += g * rawHem(i / NH * LOOP + d);
        w += g;
    }
    return a / w + WAVES.reduce((y, [ n, h, w ]) => y + h * Math.sin(2 * Math.PI * n * i / NH + w), 0);
});
{
    const low = Math.min(...hems), at = hems.indexOf(low) / NH * LOOP;
    hems.forEach((y, i) => {
        const d = Math.abs(i / NH * LOOP - at);
        hems[i] = y + (HEM_MIN - low) * Math.exp(-d * d / 2 / 9);
    });
}
const hem = s => {
    const x = wrap(s) / LOOP * NH, i = Math.floor(x), f = x - i;
    return hems[i % NH] * (1 - f) + hems[(i + 1) % NH] * f;
};
// Length of the cloth from the outline to the hem.
const reach = s => ARC + EDGE_Y - hem(s);

// The sheet is one unfolded piece of cloth in the texture: middle in the centre, skirts around it, corners as fans.
const PAD = 14, LEG = {
    len : 992,
    wide : 172
},
      LEGS_H = 2 * (LEG.wide + 2 * PAD);
const most = i => {
    let m = 0;
    for (let k = 0; k <= 1; k += .01)
        m = Math.max(m, reach(PARTS[i].s + k * PARTS[i].len));
    return m;
};
const cornerReach = (i, axis) => {
    let m = 0;
    for (let k = 0; k <= 1; k += .02)
        m = Math.max(m, reach(PARTS[i].s + k * CORNER) * Math.abs(direction(PARTS[i].turn, k)[axis]));
    return m;
};
const EXT = {
    x : [
        X[0] - Math.max(most(6), cornerReach(5, 0), cornerReach(7, 0)),
        X[1] + Math.max(most(2), cornerReach(1, 0), cornerReach(3, 0))
    ],
    z : [
        Z[0] - Math.max(most(4), cornerReach(3, 1), cornerReach(5, 1)),
        Z[1] + Math.max(most(0), cornerReach(1, 1), cornerReach(7, 1))
    ]
};
const SHEET_H = W - LEGS_H, SX = (W - 2 * PAD) / (EXT.x[1] - EXT.x[0]),
      SZ = (SHEET_H - 2 * PAD) / (EXT.z[1] - EXT.z[0]);
const toPixel = (x, z) => [PAD + (x - EXT.x[0]) * SX, PAD + (z - EXT.z[0]) * SZ];
const toCloth = (px, py) => [EXT.x[0] + (px - PAD) / SX, EXT.z[0] + (py - PAD) / SZ];
const skirtCloth = (s, t) => {
    const o = outline(s);
    return [ o.c[0] + o.n[0] * t, o.c[1] + o.n[1] * t ];
};
// Inverse of skirtCloth: null in the middle of the sheet, otherwise position on the outline and distance from it.
const place = (x, z) => {
    const cx = Math.max(X[0], Math.min(X[1], x)), cz = Math.max(Z[0], Math.min(Z[1], z)), dx = x - cx, dz = z - cz;
    if (!dx && !dz)
        return null;
    if (!dx)
        return dz > 0 ? {s : front(x), t : dz} : {s : back(x), t : -dz};
    if (!dz)
        return dx > 0 ? {s : right(z), t : dx} : {s : left(z), t : -dx};
    const i = dx > 0 ? (dz > 0 ? 1 : 3) : (dz > 0 ? 7 : 5), p = PARTS[i];
    let k = 1 - p.turn - Math.atan2(dz, dx) / (Math.PI / 2);
    k -= 4 * Math.floor((k + 1) / 4);
    return {s : p.s + Math.max(0, Math.min(1, k)) * CORNER, t : Math.hypot(dx, dz)};
};
const clothUv = (x, z) => toPixel(x, z).map(v => v / W);

// Legs: x and z of the middle, half widths of the shaft and of the foot; all four share one field of the texture.
const LEGS =
    [ {x : 15.9215, z : -7.7265}, {x : -15.7855, z : -7.7945}, {x : -15.7855, z : 8.201}, {x : 15.9215, z : 8.201} ];
const legField = side => ({
    x : PAD + (side % 2) * (LEG.len + 2 * PAD),
    y : SHEET_H + PAD + (side >> 1) * (LEG.wide + 2 * PAD),
    w : LEG.len,
    h : LEG.wide
});
module.exports = {
    W,
    X,
    Z,
    R,
    EDGE_Y,
    TOP_Y,
    CORNER,
    ARC,
    HEM_MIN,
    TOP_MAX,
    DX,
    DZ,
    LOOP,
    PARTS,
    PAD,
    SHEET_H,
    SX,
    SZ,
    LEGS,
    LEG,
    wrap,
    outline,
    hem,
    reach,
    toPixel,
    toCloth,
    skirtCloth,
    place,
    clothUv,
    legField
};
