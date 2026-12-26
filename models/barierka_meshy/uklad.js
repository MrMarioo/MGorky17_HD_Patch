// Texture layout of the barrier: every wall of every part has its own flat field.
const W = 2048, D = 63.5, PAD = 6;
// heads of the rivets above the front and the sides of a post; with them the post fills the box of the original
const RIVET = {
    z : .14,
    x : .1
};
const post = (x0, x1) =>
    ({box : [ [ x0 + RIVET.x, x1 - RIVET.x ], [ -8.88, 9.682 ], [ RIVET.z - .698, .698 - RIVET.z ] ]});
// boxes of the visible walls [min, max] per axis, by object number of the original
const PARTS = {
    0 : post(15.471, 17.987),
    3 : post(-17.996, -15.48),
    1 : {box : [ [ -19.202, -14.202 ], [ -10.334, -8.88 ], [ -3.812, 3.812 ] ]},
    2 : {box : [ [ 14.134, 19.134 ], [ -10.334, -8.88 ], [ -3.812, 3.812 ] ]},
    4 : {box : [ [ -20.991, 20.991 ], [ 9.079, 14.036 ], [ -.35, .35 ] ]}
};
// [axis, sign] of: to the right, down, towards the viewer
const VIEW = {
    front : [ [ 0, 1 ], [ 1, -1 ], [ 2, 1 ] ],
    back : [ [ 0, -1 ], [ 1, -1 ], [ 2, -1 ] ],
    right : [ [ 2, -1 ], [ 1, -1 ], [ 0, 1 ] ],
    left : [ [ 2, 1 ], [ 1, -1 ], [ 0, -1 ] ],
    top : [ [ 0, 1 ], [ 2, 1 ], [ 1, 1 ] ]
};
// x, y, turned by 90 degrees
const PLACE = {
    post0_front : [ 0, 0, 1 ],
    post3_front : [ 0, 173, 1 ],
    foot2_front : [ 1191, 0, 0 ],
    foot2_top : [ 1521, 0, 1 ],
    board4_frontL : [ 0, 346, 0 ],
    foot2_left : [ 1345, 105, 1 ],
    board4_frontR : [ 0, 673, 0 ],
    board4_backL : [ 1450, 330, 1 ],
    foot1_left : [ 1777, 330, 1 ],
    board4_backR : [ 0, 1000, 0 ],
    post0_back : [ 0, 1327, 1 ],
    board4_topR : [ 0, 1500, 0 ],
    board4_topL : [ 1882, 330, 1 ],
    foot1_front : [ 1939, 330, 1 ],
    board4_left : [ 1345, 601, 0 ],
    post3_left : [ 1939, 660, 0 ],
    post0_right : [ 1777, 826, 0 ],
    foot2_right : [ 0, 1557, 0 ],
    foot2_back : [ 496, 1557, 0 ],
    foot1_right : [ 826, 1557, 0 ],
    post0_left : [ 0, 1662, 1 ],
    board4_right : [ 1345, 928, 0 ],
    foot1_back : [ 1345, 1255, 1 ],
    post3_right : [ 0, 1763, 1 ],
    foot1_top : [ 1191, 1675, 1 ],
    post3_back : [ 0, 1864, 1 ]
};
const FIELDS = {};
for (const [name, [ x, y, swap ]] of Object.entries(PLACE)) {
    const [, kind, part, side, half] = /^([a-z]+)(\d)_([a-z]+)([LR]?)$/.exec(name);
    const box = PARTS[part].box.map(b => b.slice());
    if (half)
        box[0][half === 'L' ? 1 : 0] = 0;
    const [U, V, N] = VIEW[side], size = [ U, V ].map(([ a ]) => box[a][1] - box[a][0]);
    FIELDS[name] = {name, kind, part, side, half, x, y, swap, box, U, V, N, w : size[0] * D, h : size[1] * D};
}
// place of a point on a field in 0..1, in any box with the same meaning
const across = (box, [ a, s ], p) => (s > 0 ? p[a] - box[a][0] : box[a][1] - p[a]) / (box[a][1] - box[a][0]);
// pixel of the atlas for a place on a field
const pixel = (f, s, t) =>
    f.swap ? [ f.x + PAD + t * f.h, f.y + PAD + s * f.w ] : [ f.x + PAD + s * f.w, f.y + PAD + t * f.h ];
module.exports = {
    W,
    D,
    PAD,
    RIVET,
    PARTS,
    FIELDS,
    across,
    pixel
};
