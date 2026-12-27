// Atlas of the pipes: OUTER, INNER and BREAK give the rows of each strip (pixels, one entry per object); PAD columns at both ends of a strip repeat its other end
const W = 2048, PAD = 12, GUT = 8;
const rows = (y, h) => ({y0 : y, y1 : y + h});
const OUTER = [ rows(8, 742), rows(766, 646) ];
const BREAK = [ rows(1428, 60), rows(1504, 60) ];
const INNER = [ rows(1580, 456), rows(1580, 397) ];
OUTER.forEach(s => Object.assign(s, {x0 : PAD, x1 : W - PAD}));
BREAK.forEach(s => Object.assign(s, {x0 : PAD, x1 : W - PAD}));
INNER.forEach((s, i) => Object.assign(s, {x0 : i * W / 2 + PAD, x1 : (i + 1) * W / 2 - PAD}));
// width of the unrolled Meshy wall in pixels
const WALL = 2048;
module.exports = {
    W,
    PAD,
    GUT,
    WALL,
    OUTER,
    INNER,
    BREAK
};
