// texture layout shared by wypal.js and zloz.js: every baked face fills one CELL x CELL field with a PAD border; BOX is the outer frame of the Meshy crate
module.exports = {
    W : 2048,
    CELL : 1024,
    PAD : 10,
    BOX : {x : .937, y0 : -.939, y1 : .905},
    // u and v run right and down when the face is seen from outside
    FACES : {
        front : {at : [ 0, 0 ], U : [ 1, 0, 0 ], V : [ 0, -1, 0 ], D : [ 0, 0, 1 ]},
        right : {at : [ 1, 0 ], U : [ 0, 0, -1 ], V : [ 0, -1, 0 ], D : [ 1, 0, 0 ]},
        back : {at : [ 0, 1 ], U : [ -1, 0, 0 ], V : [ 0, -1, 0 ], D : [ 0, 0, -1 ]},
        lid : {at : [ 1, 1 ], U : [ 1, 0, 0 ], V : [ 0, 0, 1 ], D : [ 0, 1, 0 ]}
    }
};
