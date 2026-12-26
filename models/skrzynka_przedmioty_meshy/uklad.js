// box dimensions in game units and the texture layout, shared by atlas.js, detale.js, zloz.js and kontrola.js
const W = 2048, D = 132, PAD = 6;
// base and lid in the closed pose, the same extremes as the original
const BASE = {
    x : [ -4.439, 2.611 ],
    y : [ -3, -.003 ],
    z : [ -2.116, 2.246 ]
},
      LID = {
          x : [ -4.689, 2.88 ],
          y : [ -.183, .948 ],
          z : [ -2.284, 2.416 ]
      };
const TX = .317, TZ = .392, FLOOR = -2.78, RAIL = .5, BRACE = .44;
const len = r => r[1] - r[0], BL = len(BASE.x), BW = len(BASE.z), BH = len(BASE.y), LL = len(LID.x), LW = len(LID.z),
      LH = len(LID.y), LF = .56, LIP = .285;
// panel: corner in the texture, size in units, widths of the frame boards, first plank edge, plank pitch, plank count
const PANELS = {
    lidout : {x : 8, y : 8, w : LL, h : LW, rail : LF, post : LF, first : LF, pitch : (LW - 2 * LF) / 6, n : 6},
    lidin : {x : 8, y : 644, w : LL, h : LW, rail : .64, post : .62, first : LF, pitch : (LW - 2 * LF) / 6, n : 6},
    front :
        {x : 8, y : 1280, w : BL, h : BH, rail : RAIL, post : .52, first : RAIL, pitch : (BH - 2 * RAIL) / 4, n : 4},
    edge1 : {x : 8, y : 1692, w : LL, h : LH},
    edge2 : {x : 8, y : 1858, w : LL, h : LH},
    back : {x : 1028, y : 8, w : BL, h : BH, rail : RAIL, post : .52, first : RAIL, pitch : (BH - 2 * RAIL) / 4, n : 4},
    right :
        {x : 1028, y : 420, w : BW, h : BH, rail : RAIL, post : TZ, first : RAIL, pitch : (BH - 2 * RAIL) / 4, n : 4},
    left :
        {x : 1028, y : 832, w : BW, h : BH, rail : RAIL, post : TZ, first : RAIL, pitch : (BH - 2 * RAIL) / 4, n : 4},
    floor : {
        x : 1028,
        y : 1244,
        w : BL - 2 * TX,
        h : BW - 2 * TZ,
        rail : 0,
        post : 0,
        first : 0,
        pitch : (BW - 2 * TZ) / 5,
        n : 5
    },
    // light and dark wood for the edges of the boards
    rim : {x : 1028, y : 1734, w : 7.5, h : .66},
    dark : {x : 1028, y : 1838, w : 7.5, h : .66}
};
const px = (name, s, t) => {
    const p = PANELS[name];
    return [ p.x + s * D, p.y + t * D ];
};
// centre of a brace at s and half of its height; upper runs from the lower left to the upper right corner of the opening
const brace = (p, s, upper) => {
    const w = p.w - 2 * p.post, h = p.h - 2 * p.rail, a = (s - p.post) / w;
    return {mid : p.rail + (upper ? 1 - a : a) * h, half : BRACE / 2 * Math.hypot(w, h) / w};
};
module.exports = {
    W,
    D,
    PAD,
    BASE,
    LID,
    TX,
    TZ,
    FLOOR,
    RAIL,
    LF,
    LIP,
    PANELS,
    px,
    brace
};
