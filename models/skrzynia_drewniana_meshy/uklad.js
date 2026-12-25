// crate dimensions in game units and the texture layout, shared by atlas.js, detale.js and zloz.js
const H = 2.98, W = 2048, D = 143, B = .66, GAP = .07, N = 7;
const TOP = 8.1268, SIZE = 2 * H;
// panel: x, y of its corner in the texture, height in units, swap = stored with both axes exchanged
const PANELS = {
    A : {x : 8, y : 8, h : TOP},
    B : {x : 869, y : 8, h : TOP},
    C : {x : 869, y : 1179, h : TOP, swap : true},
    L : {x : 8, y : 1179, h : SIZE}
};
// strip for the inner faces of the frame: across = depth, down = along the board
const REVEAL = {
    x : 1740,
    y : 8,
    depth : .34,
    len : 6.95
},
      DARK = {
          x : 1850,
          y : 40,
          size : 120
      };
const px = (name, s, t) => {
    const p = PANELS[name];
    return p.swap ? [ p.x + t * D, p.y + s * D ] : [ p.x + s * D, p.y + t * D ];
};
// top edge and height of plank i inside the frame opening of a panel of height h
const plank = (h, i) => {
    const pitch = (h - 2 * B) / N;
    return [ B + i * pitch + GAP / 2, pitch - GAP ];
};
// nail heads on the two full-length boards, the same places on every panel
const nails = h => [B / 2, h - B / 2].flatMap(
    (t, e) => [.3, SIZE - .3].flatMap(
        (s, k) => [[ s + (k ? .07 : -.05), t - .15 ], [ s + (e ? -.06 : .06), t + .16 ]]));
module.exports = {
    H,
    W,
    D,
    B,
    GAP,
    N,
    TOP,
    SIZE,
    PANELS,
    REVEAL,
    DARK,
    NAIL : .08, px, plank, nails
};
