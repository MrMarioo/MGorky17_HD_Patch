// Lamps of the museum, city and laboratory battles for level2.js. One field of the battle grid is 47 units here, a hero is about 120 tall.
// post, head: background pixels of the foot of a street lamp and of its shade, the lamp hangs just below the shade;
// at: background pixel where the lamp is seen; over: background pixel of the floor below it (one of the two); up: height above the floor;
// to: background pixel of the floor it is aimed at, straight down when missing; inn, out: angles of the bright core and of the edge from the axis in degrees, without them it shines everywhere.
const col = {
    sodium : [ 1, .66, .30 ],
    warm : [ 1, .80, .50 ],
    bulb : [ 1, .88, .68 ],
    white : [ 1, .97, .90 ],
    cold : [ .78, .90, 1 ],
    teal : [ .35, .92, 1 ],
    red : [ 1, .25, .15 ]
};
// on: background pixel of a painted lamp, its place comes from the depth map, a little in front of the surface.
// wall: two background pixels on the floor, a vertical wall through them cuts the light off on the side away from the lamp.
// z, tz: height of the floor under the lamp and at the place it is aimed at, for the maps with several storeys; without them it comes from the depth map.
// flicker: 'faulty' or 'dying', a broken lamp, see flicker.h.
// flat: background rectangles where low things (coils of cable, up to 60 units) are laid on the floor, otherwise they drop black blots.
// hole: background rectangles where wrong depth far below the floor is replaced with the floor.
const lamps = list => (at, off, nd, ray, T) => list.map(l => {
    let h = 0, best = 1e9;
    const foot = l.post || l.over || l.on,
          fz = l.z !== undefined ? l.z
               : foot            ? T.ground(foot[0], foot[1])
                                 : T.GZ,
          tz = l.tz !== undefined ? l.tz
               : l.to             ? T.ground(l.to[0], l.to[1])
                                  : fz;
    for (let H = 40; l.post && H < 700; H += 2) {
        const b = ray(l.post[0], l.post[1], fz), e = Math.abs(T.K.proj([ b[0], b[1], fz + H ])[1] - l.head[1]);
        if (e < best) {
            best = e;
            h = H;
        }
    }
    // From the shade down and towards the lit place until the background no longer covers the lamp, a covered lamp would be in its own shadow.
    const under = () => {
        const a = ray(l.head[0], l.head[1], fz + h), b = ray(l.to[0], l.to[1], tz),
              n = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let s = 10;; s += 4) {
            const p = [ a[0] + (b[0] - a[0]) / n * s * .8, a[1] + (b[1] - a[1]) / n * s * .8, a[2] - s ],
                  q = T.K.proj(p);
            let clear = true;
            for (let y = -5; y <= 5; y++)
                for (let x = -5; x <= 5; x++) {
                    const X = Math.max(0, Math.min(T.w - 1, Math.round(q[0]) + x)),
                          Y = Math.max(0, Math.min(T.h - 1, Math.round(q[1]) + y));
                    clear = clear && T.K.zc(T.v[Y * T.w + X]) < q[2];
                }
            if (clear || s > 90)
                return p;
        }
    };
    // The camera of a room stands low: a lamp outside the picture would be hidden by whatever is at its edge.
    const inView = q => {
        for (; T.G.camera && q[2] > T.GZ + 60; q[2] -= 4) {
            const e = T.K.proj(q);
            if (e[2] < 0 && e[0] > 4 && e[1] > (l.high ? -900 : 4) && e[0] < T.w - 4 && e[1] < T.h - 4)
                break;
        }
        return q;
    };
    const p = l.post ? under()
              : l.on ? at(l.on[0], l.on[1], off(0, -6, l.front || 16))
              : l.at ? ray(l.at[0], l.at[1], T.GZ + l.up)
                     : inView(ray(l.over[0], l.over[1], fz).map((c, i) => i === 2 ? fz + l.up : c)),
          t = l.inn && (l.to ? ray(l.to[0], l.to[1], tz) : [ p[0], p[1], fz ]), c = a => Math.cos(a * Math.PI / 180);
    return {
        n : l.n,
        ...(T.G && T.G.map ? {fz : tz} : {}),
        p,
        c : col[l.c] || l.c,
        m : l.m,
        r : l.r || 850,
        s : l.s || 4,
        cien : l.shadow || .75,
        g : l.glow || 0,
        ...(l.wall ? {sciana : l.wall} : {}),
        ...(l.flicker ? {mruga : l.flicker === 'dying' ? 2 : 1} : {}),
        ...(t ? {d : nd(t.map((x, i) => x - p[i])), c0 : c(l.out), c1 : c(l.inn)} : {})
    };
});
// fill: light of the characters outside the lamps, the port battles have .16 to .22
const place = {
    street : {otocz : .455, fill : .133, podloga : .5},
    museum : {otocz : .85, fill : .29, podloga : .65},
    roof : {otocz : .75, fill : .26, podloga : .55},
    lab : {otocz : .75, fill : .24, podloga : .6},
    room : {otocz : .65, fill : .19, podloga : .5}
};
// Museum and laboratory battles, as dark as the city: how much is left of the lamps and of the surroundings, by the brightness of the background.
const dim = {
    '03__museum_child' : .5,
    '03__museum_chopper' : .9,
    '03__museum_corner' : .7,
    '03__museum_fatman' : .9,
    '03__museum_guard' : .9,
    '03__museum_lumber' : .6,
    '03__museum_medusa\'sdeath' : .9,
    '03__museum_monitor' : .75,
    '03__museum_monuments' : .6,
    '03__museum_orangecard' : .65,
    '03__museum_osdn' : .65,
    '03__museum_redcard' : .75,
    '03__museum_stairs' : .7,
    '03__museum_stinger' : .55,
    '05__lab_generatorentrance' : .4,
    '05__lab_group3' : .6,
    '05__lab_incubus' : .45,
    '05__lab_lamare' : .45,
    '05__lab_rightlowercorner' : .4,
    '05__lab_thelastbattle' : .45
};
const P = {};
const add = (name, kind, list, o) => {
    const p = {grid : 1, ...place[kind], ...o}, k = dim[name], x = (a, b) => +(a * b).toFixed(3);
    if (k) {
        p.otocz = x(p.otocz, Math.min(k, .7));
        p.fill = x(p.fill, .7);
        p.podloga = .5;
        list = list.map(l => ({...l, m : x(l.m, k)}));
    }
    P[name] = {...p, lampy : lamps(list), list};
};

// clang-format off
add('03__museum_child', 'museum', [
    {n : 'przed gablotami', over : [ 285, 180 ], up : 245, to : [ 190, 160 ], c : 'white', m : 8.5, inn : 22, out : 46, shadow : 0.45},
    {n : 'pomarańczowe z lewej', over : [ 20, 342 ], up : 235, to : [ 92, 348 ], c : [ 1, 0.9, 0.72 ], m : 6.5, inn : 16, out : 49},
    {n : 'z lewej na schody i zbroję', over : [ 40, 318 ], up : 175, to : [ 760, 142 ], c : 'bulb', m : 7, r : 1800, inn : 10, out : 26},
    {n : 'szare z góry z prawej', over : [ 715, 420 ], up : 360, c : 'white', m : 4.8, inn : 18, out : 52, shadow : 0.4}
]);
add('03__museum_chopper', 'roof', [
    {n : 'nad prawą skrzynią', over : [ 1124, 704 ], up : 260, to : [ 1040, 729 ], inn : 16, out : 30, c : [ 0.98, 0.99, 1 ], m : 6, shadow : 0.75},
    {n : 'nad lewą skrzynią', over : [ 17, 783 ], up : 260, to : [ 140, 762 ], inn : 12, out : 33, c : [ 0.98, 0.99, 1 ], m : 5.3, shadow : 0.75},
    {n : 'nad kręgiem u góry', over : [ 680, 100 ], up : 390, to : [ 790, 235 ], inn : 28, out : 64, c : [ 0.95, 1, 0.98 ], m : 7.5},
    {n : 'przy lewym brzegu', over : [ 0, 270 ], up : 300, to : [ 50, 290 ], inn : 13, out : 34, c : [ 0.98, 1, 0.99 ], m : 6},
    {n : 'w gablocie', over : [ 1208, 676 ], up : 185, inn : 18, out : 38, c : 'warm', m : 4.3, r : 200}
]);
add('03__museum_corner', 'museum', [
    {n : 'sufit nad posadzką', over : [ 615, 425 ], up : 480, c : [ 1, 0.97, 0.91 ], m : 9.5, r : 980, inn : 12, out : 66},
    {n : 'zza posągu na eksponat', over : [ 810, 12 ], up : 400, to : [ 835, 145 ], c : [ 1, 0.96, 0.87 ], m : 8.5, inn : 16, out : 52, shadow : 0.5}
]);
add('03__museum_guard', 'museum', [
    {n : 'hala, lewa strona i dół', over : [ 198, 574 ], up : 371, to : [ -57, 460 ], inn : 32, out : 60, c : [ 1, 0.93, 0.8 ], m : 5},
    {n : 'hala, środek i prawo', over : [ 628, 429 ], up : 355, to : [ 563, 391 ], inn : 6, out : 62, c : [ 1, 0.93, 0.8 ], m : 4.7},
    {n : 'z góry pod lewą i środkową arkadę', over : [ 270, 315 ], up : 590, to : [ 275, -126 ], inn : 40, out : 54, c : [ 1, 0.92, 0.78 ], m : 2.5, r : 1400},
    {n : 'z góry pod prawą arkadę', over : [ 760, 312 ], up : 590, to : [ 712, 60 ], inn : 18, out : 28, c : [ 1, 0.92, 0.78 ], m : 2.1, r : 1400},
    {n : 'na posąg, znad maszyny', over : [ 631, 419 ], up : 140, to : [ 534, -581 ], inn : 10, out : 30, c : [ 1, 0.84, 0.6 ], m : 3, r : 620},
    {n : 'w prawej gablocie', over : [ 918, 620 ], up : 173, to : [ 896, 486 ], inn : 6, out : 13, c : [ 1, 0.95, 0.82 ], m : 8, r : 250},
    {n : 'w głębi arkad, za filarem', over : [ 310, 150 ], up : 170, inn : 60, out : 80, c : 'warm', m : 1.4, r : 600, wall : [ [ 0, 190 ], [ 960, 190 ] ]}
]);
add('03__museum_lumber', 'museum', [
    {n : 'bursztynowe z prawej', over : [ 960, 475 ], up : 470, to : [ 912, 458 ], c : [ 1, 0.9, 0.6 ], m : 5.6, r : 1300, inn : 32, out : 70},
    {n : 'na stertę po lewej', over : [ 330, 560 ], up : 380, to : [ 20, 340 ], c : [ 1, 0.86, 0.58 ], m : 7.8, r : 1000, inn : 24, out : 50},
    {n : 'nad torami', over : [ 200, 930 ], up : 150, c : [ 1, 0.97, 0.9 ], m : 2.8, r : 1400, inn : 40, out : 78},
    {n : 'szare z góry', over : [ 690, 265 ], up : 260, to : [ 455, 175 ], c : [ 0.92, 0.97, 1 ], m : 4.4, inn : 22, out : 46}
]);
add('03__museum_medusa\'sdeath', 'museum', [
    {n : 'zielonkawe z góry', over : [ 440, 590 ], up : 400, inn : 14, out : 44, c : [ 0.87, 1, 0.93 ], m : 4.6, r : 1400, shadow : 0.6},
    {n : 'z lewej z góry', over : [ -164, 180 ], up : 177, to : [ 80, 118 ], inn : 18, out : 32, c : [ 0.95, 1, 0.98 ], m : 6.2, wall : [ [ 0, 198 ], [ 330, 152 ] ]},
    {n : 'w klatce z maszyną', over : [ 340, 133 ], up : 210, to : [ 415, 140 ], inn : 28, out : 70, c : [ 1, 0.95, 0.74 ], m : 7.2, shadow : 0.6, wall : [ [ 125, 128 ], [ 590, 166 ] ]},
    {n : 'na rzeźbę z prawej', over : [ 850, 318 ], up : 210, to : [ 757, 92 ], inn : 17, out : 42, c : [ 1, 0.97, 0.88 ], m : 4.4}
], {fill : 0.38});
add('03__museum_monitor', 'museum', [
    {n : 'nad salą z prawej', over : [ 852, 429 ], up : 600, to : [ 330, 470 ], c : [ 0.97, 0.97, 1 ], m : 1.85, r : 5000, inn : 6, out : 54},
    {n : 'nad piętrem', over : [ 166, 378 ], up : 560, to : [ 50, 335 ], c : [ 1, 0.88, 0.7 ], m : 7, r : 650, inn : 16, out : 36},
    {n : 'na filar i łuk', over : [ 600, 384 ], up : 300, to : [ 897, -106 ], c : [ 1, 0.86, 0.64 ], m : 1.9, r : 1500, inn : 14, out : 40},
    {n : 'lampka we wnęce', at : [ 117, 160 ], up : 95, c : 'warm', m : 2.5, r : 340}
]);
add('03__museum_monuments', 'museum', [
    {n : 'biała z prawej na pomniki', over : [ 1500, 295 ], to : [ 790, 430 ], up : 600, inn : 14, out : 38, c : [ 0.95, 0.98, 1 ], m : 7.5, r : 1700, shadow : 0.85},
    {n : 'biała z prawej na arras', over : [ 1500, 295 ], to : [ 425, 1300 ], up : 600, inn : 7, out : 22, c : [ 0.97, 0.99, 1 ], m : 11.5, r : 2600, shadow : 0.85},
    {n : 'pomarańczowa nad deskami', over : [ 787, 551 ], to : [ 455, 720 ], up : 300, inn : 27, out : 38, c : [ 1, 0.74, 0.47 ], m : 7.2, r : 720},
    {n : 'biała nad wykopem', over : [ 425, -35 ], to : [ 200, 162 ], up : 450, inn : 6, out : 39, c : [ 0.95, 0.98, 1 ], m : 8.6, r : 1600, flicker : 'faulty'},
    {n : 'biała na schody i ścianę', over : [ 496, 230 ], to : [ -285, 480 ], up : 480, inn : 13, out : 35, c : [ 0.95, 0.98, 1 ], m : 13, r : 1850, shadow : 0.35}
]);
add('03__museum_orangecard', 'museum', [
    {n : 'ciepłe nad makietą', over : [ 440, 280 ], up : 330, to : [ 490, 335 ], inn : 16, out : 42, c : [ 1, 0.85, 0.69 ], m : 6.8, r : 950},
    {n : 'białe na eksponaty po prawej', over : [ 590, 290 ], up : 230, to : [ 890, 165 ], inn : 16, out : 50, c : 'white', m : 6.2, r : 1300},
    {n : 'ciepłe na wóz i gablotę', over : [ 130, 250 ], up : 300, to : [ 185, 165 ], inn : 22, out : 48, c : [ 1, 0.9, 0.76 ], m : 6.3, r : 1000},
    {n : 'z lewej spoza kadru', over : [ -40, 740 ], up : 320, to : [ 60, 740 ], inn : 18, out : 54, c : [ 1, 0.93, 0.82 ], m : 4.2, r : 950},
    {n : 'białe z prawego dołu', over : [ 840, 800 ], up : 330, to : [ 770, 740 ], inn : 18, out : 54, c : 'white', m : 4.8, r : 950},
    {n : 'słabe w korytarzu', over : [ 440, 50 ], up : 300, to : [ 500, 80 ], inn : 16, out : 46, c : 'white', m : 5, r : 900}
]);
add('03__museum_osdn', 'museum', [
    {n : 'jasna plama przy armatach', over : [ 370, 1010 ], up : 380, to : [ 290, 920 ], inn : 20, out : 56, c : [ 1, 0.99, 0.9 ], m : 11, shadow : 0.6},
    {n : 'pas przed schodami', over : [ 875, 245 ], up : 480, to : [ 640, 305 ], inn : 28, out : 62, c : [ 1, 0.97, 0.85 ], m : 10.5, shadow : 0.3},
    {n : 'z lewej góry', over : [ -60, 330 ], up : 280, to : [ 360, 480 ], inn : 20, out : 50, c : [ 1, 0.9, 0.72 ], m : 3.2, r : 1200},
    {n : 'bursztyn z prawego dołu', over : [ 1300, 1150 ], up : 220, to : [ 1190, 1090 ], inn : 15, out : 44, c : [ 1, 0.84, 0.55 ], m : 1.9},
    {n : 'słabe z góry na środek', over : [ 660, 590 ], up : 480, inn : 8, out : 46, c : [ 1, 0.9, 0.74 ], m : 9, shadow : 0.4}
]);
add('03__museum_redcard', 'roof', [
    {n : 'żółty pas z dołu, lewy', over : [ 165, 610 ], up : 250, c : [ 1, 0.92, 0.68 ], m : 5, inn : 13, out : 40, wall : [ [ 108, 560 ], [ 200, 405 ] ]},
    {n : 'żółty pas z dołu, prawy', over : [ 570, 650 ], up : 250, c : [ 1, 0.92, 0.68 ], m : 5.5, inn : 10, out : 36},
    {n : 'przed arkadą', over : [ 190, 300 ], up : 300, to : [ 35, 300 ], c : [ 1, 0.83, 0.58 ], m : 6.5, inn : 18, out : 36, wall : [ [ 232, 250 ], [ 140, 450 ] ]},
    {n : 'zimne z góry', over : [ 760, 0 ], up : 400, to : [ 510, 100 ], c : [ 0.88, 0.95, 1 ], m : 7.6, r : 1150, inn : 20, out : 46},
    {n : 'nad szybami świetlika', over : [ 885, 270 ], up : 300, c : [ 1, 0.76, 0.5 ], m : 10.5, r : 450, inn : 22, out : 40, wall : [ [ 832, 130 ], [ 824, 414 ] ]},
    {n : 'zimne przy świetliku', over : [ 828, 410 ], up : 230, c : [ 0.88, 0.95, 1 ], m : 2.5, inn : 16, out : 29}
], {fill : 0.35});
add('03__museum_stairs', 'museum', [
    {n : 'ciepłe na schody', over : [ 520, 380 ], up : 430, to : [ 520, 120 ], c : 'warm', m : 7, inn : 24, out : 44},
    {n : 'dół sali z góry', over : [ 620, 690 ], up : 500, c : [ 1, 0.95, 0.8 ], m : 10.5, inn : 30, out : 64},
    {n : 'z lewej u góry', over : [ 200, 210 ], up : 470, to : [ 110, 420 ], c : [ 1, 0.94, 0.8 ], m : 13, inn : 30, out : 56, shadow : 0.6},
    {n : 'nad wystawą z lewej', over : [ -30, 760 ], up : 330, to : [ 70, 750 ], c : [ 1, 0.96, 0.78 ], m : 5.6, inn : 24, out : 52},
    {n : 'z prawej', over : [ 975, 350 ], up : 430, to : [ 850, 300 ], c : [ 1, 0.86, 0.7 ], m : 7.5, inn : 30, out : 62}
]);
add('03__museum_fatman', 'museum', [
    {n : 'zimne z góry', over : [ 330, 290 ], up : 330, c : 'cold', m : 8, inn : 20, out : 48},
    {n : 'środek', over : [ 420, 510 ], up : 330, c : 'white', m : 5, inn : 18, out : 44},
    {n : 'nad wagonikiem', over : [ 310, 170 ], up : 330, c : 'cold', m : 9, inn : 24, out : 52}
]);
add('03__museum_stinger', 'roof', [
    {n : 'glowna nad plytami', over : [ 685, 469 ], to : [ 487, 453 ], up : 340, inn : 14, out : 34, c : [ 1, 0.97, 0.91 ], m : 4.7, r : 1200},
    {n : 'z prawej, przy klatce', over : [ 859, 412 ], to : [ 480, 207 ], up : 365, inn : 12, out : 33, c : [ 1, 0.98, 0.94 ], m : 6, r : 1500, shadow : 0.3},
    {n : 'beton przy beczkach', over : [ 598, 170 ], to : [ 546, 87 ], up : 300, inn : 8, out : 28, c : [ 0.93, 0.97, 1 ], m : 4.6, r : 1200},
    {n : 'zolta przy scianie', over : [ 445, 80 ], to : [ 265, 105 ], up : 180, inn : 16, out : 44, c : [ 1, 0.88, 0.52 ], m : 4.5, shadow : 0.6},
    {n : 'zbiorniki z lewej', over : [ 272, 304 ], to : [ 25, 160 ], up : 260, inn : 12, out : 26, c : [ 0.85, 0.95, 1 ], m : 2.5, shadow : 0.6}
]);
add('04__city_backofvideoshop', 'street', [
    {n : 'bursztynowa przy fasadzie', over : [ 600, 240 ], up : 260, to : [ 580, 265 ], c : [ 1, 0.87, 0.5 ], m : 3.15, r : 900, inn : 16, out : 44},
    {n : 'biala na srodku z prawej', over : [ 660, 575 ], up : 290, to : [ 785, 545 ], c : [ 0.95, 1, 0.95 ], m : 3.08, inn : 14, out : 37},
    {n : 'morska przy przejsciu w murze', over : [ 805, 335 ], up : 200, to : [ 925, 335 ], c : [ 0.78, 1, 1 ], m : 1.4, inn : 10, out : 34},
    {n : 'z ulicy', over : [ 900, 80 ], up : 320, c : [ 1, 0.97, 0.9 ], m : 3.36, inn : 18, out : 40},
    {n : 'slaba z lewego dolnego rogu', over : [ 200, 850 ], up : 250, c : [ 1, 0.93, 0.65 ], m : 1.26, inn : 14, out : 40}
]);
add('04__city_crossing', 'street', [
    {n : 'żółta w głębi ulicy', over : [ 250, 155 ], up : 330, c : [ 1, 0.95, 0.8 ], m : 3.22, inn : 9, out : 33},
    {n : 'zimna po prawej stronie ulicy', over : [ 510, 178 ], up : 350, c : [ 0.86, 0.94, 1 ], m : 3.78, inn : 12, out : 40},
    {n : 'z lewej na przejście', over : [ 118, 441 ], up : 340, to : [ 388, 408 ], c : [ 1, 0.98, 0.9 ], m : 6.3, inn : 4, out : 28},
    {n : 'żółta z lewej na dole', over : [ 100, 795 ], up : 330, c : [ 1, 0.96, 0.84 ], m : 3.36, inn : 6, out : 40},
    {n : 'środek na dole', over : [ 885, 650 ], up : 400, to : [ 905, 940 ], c : [ 1, 0.98, 0.92 ], m : 5.88, inn : 5, out : 42}
]);
add('04__city_factoryentrance', 'street', [
    {n : 'latarnia prawa przy przejsciu', at : [ 331, 244 ], up : 192, to : [ 192, 370 ], c : 'cold', m : 3.08, inn : 24, out : 56, shadow : 0.5},
    {n : 'latarnia prawa w glebi', at : [ 382, 65 ], up : 193, to : [ 210, 214 ], c : 'cold', m : 2.66, inn : 24, out : 56, shadow : 0.6},
    {n : 'latarnia na dole', at : [ 121, 559 ], up : 225, to : [ 165, 690 ], c : 'cold', m : 2.1, inn : 22, out : 56, shadow : 0.3},
    {n : 'ciepla zza rogu po prawej', over : [ 470, 40 ], up : 300, to : [ 395, 75 ], c : 'warm', m : 3.5, inn : 28, out : 54, wall : [ [ 479, 128 ], [ 430, 200 ] ]},
    {n : 'sodowa w hali', over : [ 600, 155 ], up : 230, c : 'sodium', m : 3.64, inn : 26, out : 56, r : 750, wall : [ [ 488, 0 ], [ 482, 500 ] ]},
    {n : 'biala nad podworzem', over : [ 650, 510 ], up : 250, c : [ 1, 0.95, 0.82 ], m : 3.08, inn : 24, out : 52, r : 750, wall : [ [ 470, 300 ], [ 425, 640 ] ]}
]);
add('04__city_highway', 'street', [
    {n : 'latarnia za lewą krawędzią', over : [ 62, 646 ], up : 320, inn : 12, out : 33, c : [ 1, 0.9, 0.7 ], m : 5.25},
    {n : 'latarnia z lewej', over : [ 279, 341 ], up : 320, to : [ 281, 328 ], inn : 12, out : 36, c : [ 1, 0.9, 0.7 ], m : 4.9},
    {n : 'latarnia z prawej', over : [ 735, 353 ], up : 320, inn : 12, out : 30, c : [ 1, 0.96, 0.86 ], m : 3.85},
    {n : 'latarnia środkowa, słaba', over : [ 404, 817 ], up : 290, inn : 20, out : 56, c : [ 1, 0.9, 0.7 ], m : 2.38}
]);
add('04__city_hotelentrance', 'street', [
    {n : 'latarnia przy narożniku hotelu', over : [ 411, 145 ], up : 335, to : [ 255, 130 ], c : [ 1, 0.93, 0.74 ], m : 4.62, r : 780, inn : 12, out : 44},
    {n : 'z lewej u dołu', over : [ -200, 590 ], up : 240, c : [ 1, 0.92, 0.72 ], m : 2.94, r : 560},
    {n : 'kule przy słupie', over : [ 394, 203 ], up : 48, c : [ 0.93, 1, 0.93 ], m : 2.8, r : 220, shadow : 0.5},
    {n : 'kule środkowe', over : [ 501, 373 ], up : 46, c : [ 0.93, 1, 0.93 ], m : 2.66, r : 275, shadow : 0.5},
    {n : 'kula przy zjeździe', over : [ 620, 560 ], up : 46, c : [ 0.93, 1, 0.93 ], m : 2.24, r : 270, shadow : 0.5},
    {n : 'kula w prawym dolnym rogu', over : [ 662, 723 ], up : 44, c : [ 0.93, 1, 0.93 ], m : 2.52, r : 220, shadow : 0.5},
    {n : 'pomarańczowa pod daszkiem wejścia', over : [ 485, 310 ], up : 220, c : [ 1, 0.84, 0.55 ], m : 5.6, r : 198}
], {field : 1.5});
add('04__city_hotelroof', 'street', [
    {n : 'kinkiet przy murku', at : [ 411, 293 ], up : 48, c : [ 1, 1, 0.94 ], m : 2.03, r : 440},
    {n : 'nad posadzka przed slupem', over : [ 296, 345 ], up : 215, to : [ 246, 300 ], inn : 22, out : 60, c : [ 0.98, 1, 0.97 ], m : 6.65, r : 370},
    {n : 'z lewej spoza dachu', over : [ 10, 560 ], up : 130, to : [ 48, 375 ], inn : 26, out : 60, c : [ 1, 1, 0.98 ], m : 2.66, r : 750},
    {n : 'na prawy murek', over : [ 640, 455 ], up : 75, to : [ 565, 335 ], inn : 14, out : 36, c : [ 1, 1, 0.94 ], m : 2.1, r : 560},
    {n : 'uliczne z dolu', over : [ 640, 580 ], up : 10, inn : 36, out : 66, c : [ 1, 0.95, 0.72 ], m : 3.85, r : 700}
]);
add('04__city_mfd', 'street', [
    {n : 'latarnia nad ulicą z lewej', over : [ 105, 330 ], up : 420, c : [ 1, 0.97, 0.87 ], m : 3.08, r : 1200, inn : 10, out : 36},
    {n : 'przy bramie z prawej', over : [ 533, 242 ], up : 300, to : [ 552, 214 ], c : [ 1, 0.97, 0.87 ], m : 2.03, inn : 14, out : 42},
    {n : 'niska za bramą', over : [ 367, 179 ], up : 45, c : [ 0.9, 1, 0.96 ], m : 2.24, r : 800, shadow : 0.5},
    {n : 'podwórko z lewej', over : [ 135, 195 ], up : 210, to : [ 130, 217 ], c : [ 0.93, 1, 0.97 ], m : 4.55, r : 600, inn : 22, out : 52, wall : [ [ 3, 303 ], [ 351, 237 ] ]}
]);
add('04__city_passing', 'street', [
    {n : 'zimna pod łukiem', over : [ 328, 238 ], up : 180, to : [ 265, 232 ], inn : 18, out : 52, c : [ 0.8, 0.96, 1 ], m : 3.15, r : 440},
    {n : 'nad ulicą z prawej, spoza kadru', over : [ 575, 440 ], up : 370, to : [ 560, 455 ], inn : 8, out : 30, c : [ 1, 0.97, 0.84 ], m : 2.24, r : 1400},
    {n : 'wysoko na ścianie nad łukiem', over : [ 408, 355 ], up : 330, c : [ 1, 0.84, 0.62 ], m : 2.52, r : 430},
    {n : 'na ścianie za lewą krawędzią', over : [ -62, 305 ], up : 175, to : [ 525, 160 ], inn : 35, out : 78, c : [ 1, 1, 0.9 ], m : 2.45, r : 260}
]);
add('04__city_streentotenenment', 'street', [
    {n : 'zza lewej krawędzi', over : [ -143, 324 ], up : 290, to : [ 260, 327 ], inn : 4, out : 36, c : [ 1, 0.92, 0.6 ], m : 3.08, r : 1900, shadow : 0.4},
    {n : 'słup przy witrynie', over : [ 872, 266 ], up : 270, to : [ 925, 298 ], inn : 18, out : 44, c : [ 1, 0.92, 0.6 ], m : 3.78, r : 620},
    {n : 'słup z przodu po prawej', over : [ 1375, 430 ], up : 270, to : [ 1440, 410 ], inn : 10, out : 34, c : [ 1, 0.92, 0.6 ], m : 2.52, r : 1300},
    {n : 'za strzałką', over : [ 1287, 213 ], up : 33, c : 'white', m : 2.38, r : 200, shadow : 0.35},
    {n : 'zerwany neon', over : [ 1590, 220 ], up : 160, c : [ 0.72, 1, 0.68 ], m : 2.8, r : 420, flicker : 'faulty'}
]);
add('04__city_trapatthetruck', 'street', [
    {n : 'latarnia lewa na jezdnię', post : [ 66, 672 ], head : [ 84, 326 ], to : [ 395, 488 ], c : [ 1, 0.98, 0.94 ], m : 5.6, inn : 10, out : 38},
    {n : 'przy lewym murze', over : [ 89, 541 ], up : 215, to : [ -120, 420 ], c : [ 1, 0.88, 0.68 ], m : 3.85, r : 700, inn : 18, out : 50, shadow : 0.35, wall : [ [ 99, 300 ], [ 99, 620 ] ]},
    {n : 'chłodna z góry zza ciężarówki', over : [ 557, 272 ], up : 600, to : [ 470, 340 ], c : [ 0.9, 0.96, 1 ], m : 2.52, r : 2000, inn : 8, out : 27, shadow : 0.5},
    {n : 'z dołu na skrzyżowanie', over : [ 468, 950 ], up : 320, to : [ 445, 885 ], c : [ 1, 0.985, 0.91 ], m : 3.5, inn : 8, out : 32},
    {n : 'z dołu z lewej', over : [ -200, 820 ], up : 280, to : [ 0, 770 ], c : [ 1, 0.985, 0.91 ], m : 3.22, inn : 10, out : 29}
], {hole : [ [ 140, 180, 200, 470 ] ]});
add('04__elevator_messiah', 'street', [
    {n : 'nad posadzką', over : [ 370, 612 ], up : 416, inn : 18, out : 42, c : [ 0.98, 1, 0.95 ], m : 3.36, r : 1200, shadow : 0.55},
    {n : 'na słupie po lewej', at : [ 45, 170 ], up : 187, c : [ 1, 0.99, 0.95 ], m : 1.61, r : 800},
    {n : 'kinkiet na ścianie', over : [ 1106, 663 ], up : 200, to : [ 1299, 641 ], inn : 18, out : 48, c : [ 1, 0.97, 0.92 ], m : 2.03, r : 700},
    {n : 'nad kratami z prawej', over : [ 1216, 991 ], up : 330, inn : 16, out : 38, c : [ 1, 1, 0.96 ], m : 3.5, r : 900}
]);
add('05__lab_generatorentrance', 'lab', [
    {n : 'główne z góry', over : [ 170, 470 ], up : 600, to : [ 350, 370 ], c : [ 0.86, 0.97, 1 ], m : 7, r : 1900, inn : 10, out : 50, shadow : 0.55}
], {flat : [ [ 0, 460, 130, 600 ] ]});
add('05__lab_group3', 'lab', [
    {n : 'oprawa na ścianie WR 34', at : [ 268, 66 ], up : 170, c : 'white', m : 8, r : 420},
    {n : 'druga oprawa przy górnej krawędzi', at : [ 490, 12 ], up : 146, to : [ 690, 75 ], inn : 34, out : 72, c : 'white', m : 5.5, r : 900, wall : [ [ 600, 205 ], [ 850, 103 ] ]},
    {n : 'nad pasem blach', over : [ 455, 410 ], up : 250, inn : 24, out : 55, c : 'white', m : 6.3},
    {n : 'nad mostkiem, ku parowozowi', over : [ 1137, 422 ], up : 205, to : [ 1150, 245 ], inn : 28, out : 58, c : [ 0.97, 1, 0.94 ], m : 6.2, r : 1300, shadow : 0.4},
    {n : 'wzdłuż prawej barierki', over : [ 1120, 492 ], up : 250, to : [ 1202, 567 ], inn : 18, out : 52, c : [ 0.97, 1, 0.94 ], m : 4.3, r : 1250, shadow : 0.55}
]);
add('05__lab_incubus', 'lab', [
    {n : 'nad podłużnym basenem', over : [ 330, 318 ], to : [ 385, 275 ], up : 240, c : 'white', m : 7.5, r : 1000, inn : 32, out : 74},
    {n : 'środek', over : [ 465, 600 ], to : [ 460, 650 ], up : 235, c : 'white', m : 6.3, r : 1250, inn : 38, out : 70},
    {n : 'nad okrągłym basenem', over : [ 1085, 525 ], to : [ 965, 385 ], up : 240, c : 'white', m : 5.6, r : 1700, inn : 36, out : 78},
    {n : 'nad okrągłą budowlą', over : [ 734, 20 ], to : [ 734, -5 ], up : 405, c : 'white', m : 9.5, r : 1300, inn : 34, out : 43},
    {n : 'z lewej na dole', over : [ 140, 885 ], to : [ 120, 950 ], up : 240, c : 'white', m : 5, r : 900, inn : 25, out : 64},
    {n : 'nad rurami z prawej', over : [ 1245, 685 ], to : [ 1215, 930 ], up : 240, c : 'white', m : 5.6, r : 1000, inn : 22, out : 58}
], {fill : 0.28, flat : [ [ 460, 250, 625, 410 ], [ 540, 390, 692, 530 ] ]});
add('05__lab_lamare', 'lab', [
    {n : 'z prawej zza furtki', over : [ 985, 585 ], up : 400, to : [ 640, 560 ], inn : 10, out : 46, c : [ 1, 1, 0.99 ], m : 4.4, r : 1400, shadow : 0.6},
    {n : 'z lewej nad kratą', over : [ 90, 450 ], up : 420, c : [ 1, 0.99, 0.97 ], m : 6.3, r : 1080, shadow : 0.6},
    {n : 'między regałem a drzwiami', over : [ 464, 172 ], up : 320, to : [ 570, 112 ], inn : 13, out : 29, c : [ 0.96, 1, 0.99 ], m : 4.8},
    {n : 'na pulpit i szafy', over : [ 602, 335 ], up : 236, to : [ 864, 119 ], inn : 22, out : 35, c : [ 1, 1, 0.97 ], m : 8.6},
    {n : 'za regałem po lewej', over : [ 92, 115 ], up : 290, to : [ 70, 108 ], inn : 9, out : 31, c : [ 0.96, 1, 0.99 ], m : 3}
]);
add('05__lab_thelastbattle', 'lab', [
    {n : 'z prawej zza furtki', over : [ 985, 585 ], up : 400, to : [ 640, 560 ], inn : 10, out : 46, c : [ 1, 1, 0.99 ], m : 4.4, r : 1400, shadow : 0.6},
    {n : 'z lewej nad kratą', over : [ 90, 450 ], up : 420, c : [ 1, 0.99, 0.97 ], m : 6.3, r : 1080, shadow : 0.6},
    {n : 'między regałem a drzwiami', over : [ 464, 172 ], up : 320, to : [ 570, 112 ], inn : 13, out : 29, c : [ 0.96, 1, 0.99 ], m : 4.8},
    {n : 'na pulpit i szafy', over : [ 602, 335 ], up : 236, to : [ 864, 119 ], inn : 22, out : 35, c : [ 1, 1, 0.97 ], m : 8.6},
    {n : 'za regałem po lewej', over : [ 92, 115 ], up : 290, to : [ 70, 108 ], inn : 9, out : 31, c : [ 0.96, 1, 0.99 ], m : 3}
]);
add('05__lab_rightlowercorner', 'lab', [
    {n : 'nad płytami po lewej od torów', over : [ 140, 470 ], up : 350, to : [ 75, 515 ], c : [ 1, 0.99, 0.97 ], m : 6.3, inn : 25, out : 47},
    {n : 'nad chodnikiem w głębi', over : [ 135, 205 ], up : 310, to : [ 205, 200 ], c : [ 1, 1, 1 ], m : 6.7, inn : 24, out : 62},
    {n : 'ciepła z góry', over : [ 150, 960 ], up : 460, to : [ 300, 800 ], c : [ 1, 0.96, 0.9 ], m : 4.8, r : 1500, shadow : 0.55, inn : 18, out : 46},
    {n : 'słaba z góry nad pomostem', over : [ 435, 330 ], up : 470, to : [ 440, 310 ], c : [ 1, 0.96, 0.9 ], m : 7.4, inn : 17, out : 39}
]);
// walking rooms, files from rooms\
add('01_port_castle', 'room', [
    {n : 'z góry na posadzkę', over : [ 260, 420 ], up : 165, inn : 26, out : 72, c : [ 0.94, 1, 0.92 ], m : 5.4, r : 1500},
    {n : 'na ścianę z prawej', over : [ 540, 430 ], up : 150, to : [ 580, 380 ], inn : 24, out : 68, c : [ 1, 0.98, 0.86 ], m : 5, r : 1300, shadow : 0.5}
], {room : 1});
add('01_port_chief', 'room', [
    {n : 'żarówka', on : [ 292, 78 ], c : 'bulb', m : 5, r : 700, shadow : 0.6},
    {n : 'lampka na biurku', on : [ 124, 268 ], c : 'warm', m : 1.6, r : 190, shadow : 0.4}
], {room : 1});
add('01_port_citadel', 'room', [
    {n : 'lampa na ścianie', on : [ 458, 40 ], c : 'warm', m : 5.6, r : 950},
    {n : 'z góry na posadzkę', over : [ 280, 345 ], up : 200, inn : 22, out : 62, c : [ 1, 0.95, 0.78 ], m : 2.4, r : 1000, shadow : 0.5}
], {room : 1, otocz : .8, podloga : .7});
add('01_port_silos', 'room', [
    {n : 'nad klapą', over : [ 335, 395 ], up : 400, inn : 18, out : 48, c : [ 1, 0.93, 0.84 ], m : 8, r : 1300}
], {room : 1});
add('01_port_store', 'room', [
    {n : 'klosz 1', on : [ 108, 41 ], down : 1, c : [ 1, 0.97, 0.78 ], m : 3.4, r : 1000, inn : 24, out : 66, shadow : 0.5},
    {n : 'klosz 2', on : [ 217, 48 ], down : 1, c : [ 1, 0.97, 0.78 ], m : 3.4, r : 1000, inn : 24, out : 66, shadow : 0.5},
    {n : 'klosz 3', on : [ 400, 61 ], down : 1, c : [ 1, 0.97, 0.78 ], m : 3.4, r : 1000, inn : 24, out : 66, shadow : 0.5},
    {n : 'klosz 4', on : [ 466, 33 ], down : 1, c : [ 1, 0.97, 0.78 ], m : 3.4, r : 1000, inn : 24, out : 66, shadow : 0.5},
    {n : 'z góry na przód hali', over : [ 330, 400 ], up : 230, inn : 24, out : 66, c : [ 1, 0.97, 0.8 ], m : 3, r : 1000}
], {room : 1, otocz : .8, podloga : .7});
add('01_port_tunnel', 'room', [
    {n : 'żarówka bliżej', on : [ 330, 97 ], c : 'bulb', m : 5, r : 800, shadow : 0.6},
    {n : 'żarówka dalej', on : [ 284, 128 ], c : 'bulb', m : 3, r : 520, shadow : 0.5},
    {n : 'z góry na tory', over : [ 370, 400 ], up : 180, inn : 22, out : 64, c : [ 1, 0.95, 0.86 ], m : 3.4, r : 900}
], {room : 1, otocz : .8});
add('01_port_worker', 'room', [
    {n : 'żarówka pod sufitem', on : [ 408, 92 ], c : 'bulb', m : 4.2, r : 620, shadow : 0.6},
    {n : 'żar z pieca', over : [ 628, 352 ], up : 42, to : [ 470, 430 ], inn : 22, out : 44, c : 'red', m : 4.5, r : 620, shadow : 0.6}
], {room : 1});
add('04_city_elevator', 'street', [
    {n : 'kinkiet na dole', on : [ 240, 613 ], c : 'white', m : 2.4, r : 900, shadow : 0.6},
    {n : 'kinkiet na pierwszym piętrze', on : [ 240, 437 ], c : 'white', m : 2.04, r : 800, shadow : 0.5},
    {n : 'kinkiet na drugim piętrze', on : [ 240, 245 ], c : 'white', m : 2.04, r : 800, shadow : 0.5},
    {n : 'nad skrzyniami z prawej', over : [ 470, 760 ], up : 230, inn : 24, out : 66, c : [ 1, 0.97, 0.9 ], m : 2.4, r : 1000},
    {n : 'z góry przed windą', over : [ 170, 800 ], up : 230, inn : 22, out : 60, c : [ 1, 0.97, 0.9 ], m : 2.04, r : 900}
], {room : 1, otocz : .6, fill : .16});
add('04_city_entrance', 'street', [
    {n : 'światło z ulicy', over : [ 560, 215 ], up : 330, to : [ 440, 330 ], inn : 24, out : 70, c : [ 1, 0.9, 0.7 ], m : 4, r : 1500},
    {n : 'czerwony neon', over : [ 200, 225 ], up : 95, c : 'red', m : 2.6, r : 420, shadow : 0.4},
    {n : 'lampki nad kontuarem', on : [ 86, 200 ], c : [ 0.86, 1, 0.92 ], m : 1.3, r : 330, shadow : 0.4}
], {room : 1});
add('04_city_factory', 'street', [
    {n : 'nad tylną halą', over : [ 385, 170 ], up : 300, high : 1, inn : 18, out : 56, c : [ 1, 0.8, 0.3 ], m : 3.6, r : 1300},
    {n : 'nad kablami', over : [ 200, 330 ], up : 200, high : 1, inn : 22, out : 62, c : [ 1, 0.82, 0.36 ], m : 2.6, r : 1000, shadow : 0.6}
], {room : 1});
add('04_city_garage', 'street', [
    {n : 'świetlówka na słupie', on : [ 385, 155 ], c : 'cold', m : 3.4, r : 850, flicker : 'faulty', shadow : 0.6},
    {n : 'z góry na parking', over : [ 210, 300 ], up : 300, high : 1, inn : 16, out : 48, c : [ 0.92, 0.97, 1 ], m : 3.4, r : 1200},
    {n : 'żółta tablica', on : [ 45, 158 ], c : [ 1, 0.9, 0.2 ], m : 1.2, r : 260, shadow : 0.3}
], {room : 1, otocz : .85, podloga : .8, fill : .16});
add('04_city_shop', 'street', [
    {n : 'świetlówka bliżej', on : [ 330, 40 ], down : 1, c : 'white', m : 3.8, r : 760, inn : 30, out : 74, shadow : 0.6},
    {n : 'świetlówka dalej', on : [ 280, 70 ], down : 1, c : 'white', m : 2.4, r : 620, inn : 30, out : 74, flicker : 'faulty', shadow : 0.5}
], {room : 1, otocz : .72});
add('04_city_tenement', 'street', [
    {n : 'świetlik w dachu', over : [ 470, 290 ], up : 330, high : 1, inn : 14, out : 36, c : [ 0.95, 1, 0.95 ], m : 4.2, r : 1300},
    {n : 'kinkiet przy drzwiach', on : [ 333, 142 ], c : 'warm', m : 3, r : 480, shadow : 0.4}
], {room : 1, otocz : .8, podloga : .8, fill : .16});
add('05_laboratory_duty', 'lab', [
    {n : 'nad papierami', over : [ 240, 410 ], up : 320, inn : 24, out : 60, c : [ 0.86, 1, 0.94 ], m : 5.6, r : 1100},
    {n : 'zza szyby', over : [ 172, 264 ], up : 92, to : [ 225, 320 ], inn : 24, out : 56, c : [ 1, 0.82, 0.45 ], m : 2.4, r : 520, shadow : 0.4}
], {room : 1});
add('05_laboratory_reactor', 'lab', [
    {n : 'z góry po lewej', over : [ 170, 300 ], up : 260, inn : 28, out : 70, c : [ 1, 0.98, 0.94 ], m : 3.8, r : 1200},
    {n : 'z góry po prawej', over : [ 470, 380 ], up : 260, inn : 28, out : 70, c : [ 1, 0.98, 0.94 ], m : 3.6, r : 1200},
    {n : 'czerwony sygnał', on : [ 400, 112 ], c : 'red', m : 2.6, r : 420, shadow : 0.4}
], {room : 1});
add('01_port', 'room', [
    {n : 'przy wózku widłowym', over : [ 75, 355 ], up : 330, inn : 14, out : 38, c : [ 1, 0.93, 0.78 ], m : 5.8},
    {n : 'maszt z lewej', post : [ 70, 915 ], head : [ 60, 640 ], to : [ 110, 870 ], inn : 14, out : 40, c : [ 0.92, 0.96, 1 ], m : 6.9, r : 950},
    {n : 'nad nabrzeżem', over : [ 770, 815 ], up : 320, inn : 16, out : 42, c : [ 1, 0.93, 0.78 ], m : 6.9},
    {n : 'przy betonowych rurach', over : [ 620, 1100 ], up : 330, inn : 14, out : 40, c : 'white', m : 6.3},
    {n : 'na ścianie baraku', over : [ 965, 1405 ], z : 0, up : 130, inn : 28, out : 70, c : [ 0.92, 0.97, 1 ], m : 5.1, r : 520},
    {n : 'nad bramą cytadeli', over : [ 1560, 1150 ], up : 150, inn : 30, out : 70, c : [ 1, 0.93, 0.6 ], m : 5.8, r : 520},
    {n : 'pomarańczowa za murem', over : [ 1830, 1150 ], up : 220, inn : 20, out : 56, c : 'sodium', m : 4.1, r : 600},
    {n : 'nad podwórkiem z lewej', over : [ 260, 1480 ], up : 300, inn : 16, out : 42, c : 'white', m : 5.8},
    {n : 'żółtawa przy torach', over : [ 120, 1640 ], up : 250, inn : 16, out : 50, c : [ 1, 0.9, 0.6 ], m : 3.9},
    {n : 'reflektory ciężarówki', over : [ 1045, 1590 ], z : 0, up : 45, to : [ 930, 1650 ], tz : 0, inn : 14, out : 40, c : 'sodium', m : 3.4, r : 700},
    {n : 'przy drzewie', over : [ 1610, 1440 ], z : 0, up : 150, inn : 28, out : 70, c : 'white', m : 5, r : 620, shadow : 0.6},
    {n : 'przy murze cmentarza', over : [ 1300, 1725 ], up : 300, inn : 16, out : 44, c : 'warm', m : 4.4},
    {n : 'nad ładowarką', over : [ 1110, 690 ], z : 0, up : 330, inn : 14, out : 40, c : [ 1, 0.85, 0.75 ], m : 4.6},
    {n : 'nad gruzem przy pontonie', over : [ 1450, 230 ], z : 0, up : 380, inn : 18, out : 48, c : 'white', m : 5.8, r : 1000},
    {n : 'dziedziniec', over : [ 1740, 760 ], up : 320, inn : 16, out : 46, c : 'cold', m : 3.7},
    {n : 'czerwona przy studni', over : [ 1870, 1850 ], up : 60, c : 'red', m : 2.9, r : 260}
], {room : 1, otocz : .8, podloga : .65});
add('02_serwers', 'room', [
    {n : 'żarówka nad drzwiami', on : [ 1113, 34 ], c : 'bulb', m : 6, r : 700},
    {n : 'żarówka przy zbiorniku', on : [ 820, 228 ], c : 'bulb', m : 6.3, r : 560},
    {n : 'żółta w lewym tunelu', over : [ 215, 265 ], up : 260, inn : 14, out : 42, c : [ 1, 0.9, 0.55 ], m : 5.4},
    {n : 'żarówka w dole', on : [ 172, 486 ], c : 'warm', m : 5.1, r : 300},
    {n : 'żółta przy rurach z prawej', over : [ 1090, 500 ], up : 260, inn : 16, out : 40, c : [ 1, 0.9, 0.55 ], m : 5.4},
    {n : 'żarówka na dolnej ścianie', on : [ 233, 794 ], c : 'bulb', m : 5.4, r : 400},
    {n : 'słaba nad maszyną', over : [ 760, 690 ], z : 0, up : 330, inn : 14, out : 46, c : [ 1, 0.9, 0.6 ], m : 5.5},
    {n : 'słaba przy rozwidleniu', over : [ 540, 470 ], z : 0, up : 260, inn : 14, out : 42, c : [ 1, 0.9, 0.6 ], m : 4.5}
], {room : 1, otocz : 1, podloga : .85, fill : .24});
add('03_museum', 'museum', [
    {n : 'kinkiet 1', on : [ 645, 196 ], c : 'white', m : 4.4, r : 480},
    {n : 'kinkiet 2', on : [ 447, 327 ], c : 'white', m : 4, r : 440},
    {n : 'kinkiet 3', on : [ 248, 457 ], c : 'white', m : 4, r : 440},
    {n : 'kinkiet 4', on : [ 52, 587 ], c : 'white', m : 4, r : 440},
    {n : 'środek holu', over : [ 640, 580 ], up : 500, inn : 14, out : 46, c : [ 1, 0.96, 0.9 ], m : 5.5, r : 1300},
    {n : 'nad dinozaurem', over : [ 420, 1080 ], z : -290, up : 480, inn : 14, out : 44, c : 'white', m : 5.5, r : 1200, shadow : 0.5},
    {n : 'nad tyranozaurem', over : [ 980, 1070 ], z : -290, up : 480, inn : 12, out : 38, c : [ 1, 0.9, 0.75 ], m : 5.1, r : 1200},
    {n : 'nad schodami', over : [ 950, 610 ], z : -170, up : 380, inn : 14, out : 42, c : 'warm', m : 4.4, r : 1000},
    {n : 'pomarańczowa z prawej', over : [ 1230, 1090 ], up : 260, inn : 16, out : 46, c : 'sodium', m : 3.7},
    {n : 'galeria u góry', over : [ 560, 100 ], z : -70, up : 240, inn : 20, out : 56, c : 'warm', m : 3.3},
    {n : 'galeria z prawej', over : [ 960, 235 ], z : -70, up : 240, inn : 20, out : 56, c : 'warm', m : 3.3}
], {room : 1, otocz : .95, podloga : .75});
add('03_museum_forgotten', 'museum', [
    {n : 'żółta nad składem', over : [ 1010, 330 ], up : 420, inn : 14, out : 46, c : [ 1, 0.86, 0.6 ], m : 5.4, r : 1100},
    {n : 'biała nad dłonią', over : [ 770, 560 ], z : 0, up : 420, inn : 12, out : 38, c : 'white', m : 5, r : 1000},
    {n : 'nad zwłokami', over : [ 230, 880 ], z : 0, up : 400, inn : 14, out : 42, c : [ 1, 0.9, 0.8 ], m : 5.4, r : 1000},
    {n : 'przy schodach', over : [ 330, 640 ], z : 0, up : 300, inn : 16, out : 46, c : [ 0.95, 0.98, 1 ], m : 4},
    {n : 'żółta na dole', over : [ 900, 950 ], z : 0, up : 360, inn : 16, out : 46, c : [ 1, 0.88, 0.6 ], m : 4},
    {n : 'nad obrotnicą', over : [ 1150, 830 ], z : 0, up : 400, inn : 12, out : 38, c : 'white', m : 4, r : 1000}
], {room : 1});
add('03_museum_observator', 'museum', [
    {n : 'nad globusem', over : [ 700, 130 ], z : -230, up : 380, inn : 14, out : 44, c : 'white', m : 5.4, r : 1000},
    {n : 'nad podestem', over : [ 470, 420 ], z : -230, up : 420, inn : 16, out : 46, c : 'white', m : 5, r : 1050, shadow : 0.5},
    {n : 'pomarańczowa z lewej', over : [ 225, 200 ], z : -230, up : 200, inn : 16, out : 50, c : 'sodium', m : 4, r : 520},
    {n : 'nad biurkiem', over : [ 880, 290 ], z : -230, up : 320, inn : 14, out : 40, c : 'white', m : 5},
    {n : 'przy wejściu', over : [ 500, 130 ], z : -230, up : 330, inn : 14, out : 42, c : 'white', m : 3.6},
    {n : 'zimna na dachu', over : [ 1160, 540 ], z : 0, up : 380, inn : 10, out : 32, c : 'cold', m : 5, r : 950},
    {n : 'żółta na lewym dachu', over : [ 290, 690 ], z : 0, up : 300, inn : 12, out : 38, c : 'warm', m : 4},
    {n : 'przy beczkach', over : [ 240, 880 ], z : 0, up : 300, inn : 14, out : 40, c : [ 1, 0.85, 0.5 ], m : 4},
    {n : 'przy złomie', over : [ 560, 640 ], z : 0, up : 330, inn : 12, out : 38, c : 'cold', m : 3.2},
    {n : 'nad maszyną za siatką', over : [ 1540, 270 ], z : 0, up : 320, inn : 14, out : 42, c : [ 1, 0.92, 0.6 ], m : 3.6},
    {n : 'na wieży', over : [ 1700, 700 ], z : 0, up : 320, inn : 14, out : 40, c : 'white', m : 4},
    {n : 'zimna z prawej', over : [ 1880, 590 ], z : 0, up : 260, inn : 14, out : 36, c : 'cold', m : 4}
], {room : 1});
add('03_museum_oldship', 'museum', [
    {n : 'na rycerza', over : [ 520, 275 ], z : 0, up : 380, inn : 8, out : 22, c : 'white', m : 6.9, r : 950},
    {n : 'nad makietą', over : [ 560, 650 ], z : 0, up : 170, inn : 24, out : 66, c : 'warm', m : 5.3, r : 650},
    {n : 'żółta przy schodach', over : [ 1050, 400 ], z : 0, up : 130, inn : 28, out : 70, c : [ 1, 0.85, 0.5 ], m : 5.1, r : 560},
    {n : 'nad katapultą', over : [ 260, 720 ], z : 0, up : 210, inn : 20, out : 60, c : 'sodium', m : 4.6, r : 700},
    {n : 'nad posadzką', over : [ 700, 640 ], z : 0, up : 400, inn : 12, out : 40, c : 'white', m : 4.1, r : 950},
    {n : 'nad armatami', over : [ 1130, 870 ], z : 0, up : 380, inn : 14, out : 42, c : [ 1, 0.93, 0.7 ], m : 5.3, r : 950},
    {n : 'przy krętych schodach', over : [ 1070, 1090 ], z : 0, up : 340, inn : 12, out : 34, c : 'white', m : 5.1},
    {n : 'balkon z lewej', over : [ 75, 1090 ], z : 330, up : 260, inn : 18, out : 52, c : 'warm', m : 4.1}
], {room : 1, otocz : 1, podloga : .8});
add('04_city', 'street', [
    {n : 'latarnia przy skrzyżowaniu', post : [ 905, 1055 ], head : [ 884, 861 ], to : [ 850, 1130 ], inn : 12, out : 42, c : [ 1, 0.95, 0.82 ], m : 5.5},
    {n : 'latarnia przy hotelu', over : [ 1740, 900 ], z : 0, up : 290, inn : 12, out : 38, c : [ 1, 0.93, 0.74 ], m : 4.9},
    {n : 'pod daszkiem hotelu', over : [ 2080, 1060 ], z : 5, up : 230, inn : 22, out : 60, c : [ 1, 0.93, 0.74 ], m : 5.7, r : 700},
    {n : 'kula przy hotelu', over : [ 1935, 1030 ], z : 5, up : 48, c : [ 0.93, 1, 0.93 ], m : 3.4, r : 180, shadow : 0.5},
    {n : 'kula przy parkingu', over : [ 2198, 1212 ], z : 5, up : 48, c : [ 0.93, 1, 0.93 ], m : 3.4, r : 180, shadow : 0.5},
    {n : 'latarnia przy markecie', post : [ 1841, 1336 ], head : [ 1862, 1122 ], to : [ 1970, 1270 ], inn : 12, out : 38, c : [ 1, 0.93, 0.74 ], m : 4.2, flicker : 'faulty'},
    {n : 'latarnia z prawej na dole', over : [ 2400, 1560 ], z : 0, up : 290, inn : 14, out : 42, c : [ 1, 0.93, 0.74 ], m : 4.4},
    {n : 'latarnia przy wideo', post : [ 447, 1572 ], head : [ 464, 1380 ], to : [ 570, 1640 ], inn : 12, out : 42, c : [ 1, 0.92, 0.72 ], m : 4.9},
    {n : 'latarnia z lewej na dole', post : [ 176, 1758 ], head : [ 195, 1572 ], to : [ 310, 1800 ], inn : 12, out : 40, c : [ 1, 0.92, 0.72 ], m : 4.2},
    {n : 'zimna w zaułku', over : [ 1330, 1760 ], z : 0, up : 240, inn : 16, out : 50, c : [ 0.7, 0.85, 1 ], m : 4.4},
    {n : 'zimna przy ciężarówce', over : [ 1610, 1620 ], z : 0, up : 210, inn : 18, out : 54, c : [ 0.7, 0.85, 1 ], m : 3.9},
    {n : 'na pomnik w parku', over : [ 684, 250 ], z : 0, up : 320, inn : 12, out : 32, c : 'white', m : 5.5},
    {n : 'droga z lewej u góry', over : [ 160, 420 ], up : 330, inn : 14, out : 40, c : [ 1, 0.9, 0.7 ], m : 5.2},
    {n : 'latarnia przed muzeum', post : [ 1733, 711 ], head : [ 1746, 522 ], to : [ 1850, 480 ], inn : 16, out : 52, c : [ 0.92, 0.96, 1 ], m : 5.5, r : 900},
    {n : 'latarnia na ulicy', over : [ 1395, 1010 ], z : 0, up : 290, inn : 10, out : 36, c : [ 1, 0.93, 0.74 ], m : 4.4},
    {n : 'nad gruzem', over : [ 1717, 1850 ], z : 0, up : 280, inn : 14, out : 42, c : 'white', m : 4.4}
], {room : 1, otocz : .6, podloga : .65, fill : .16});
add('05_laboratory', 'lab', [
    {n : 'podest z lewej na dole', over : [ 210, 1410 ], z : 305, up : 240, inn : 22, out : 58, c : 'white', m : 4.4},
    {n : 'lewy pomost', over : [ 450, 960 ], z : 305, up : 380, inn : 14, out : 44, c : [ 0.97, 1, 0.92 ], m : 5.4, r : 1000},
    {n : 'przy kładce', over : [ 380, 520 ], z : 310, up : 300, inn : 16, out : 48, c : 'white', m : 4.4},
    {n : 'żarówka przy lokomotywie', on : [ 135, 322 ], c : 'white', m : 4.4, r : 520},
    {n : 'sterownia', over : [ 1120, 310 ], z : 320, up : 300, inn : 18, out : 50, c : 'white', m : 5},
    {n : 'nad basenem', over : [ 1050, 1250 ], z : 0, up : 240, inn : 26, out : 66, c : [ 0.9, 1, 1 ], m : 4.6, r : 950},
    {n : 'basen na dole', over : [ 900, 1440 ], z : 0, up : 450, inn : 14, out : 42, c : [ 0.9, 1, 1 ], m : 4, r : 1100},
    {n : 'basen z prawej', over : [ 1470, 720 ], z : 0, up : 450, inn : 14, out : 42, c : [ 0.9, 1, 1 ], m : 5, r : 1100},
    {n : 'okrągły zbiornik', over : [ 1370, 1290 ], z : 0, up : 330, inn : 14, out : 40, c : 'white', m : 3.6},
    {n : 'wielka maszyna', over : [ 1800, 340 ], up : 380, inn : 16, out : 48, c : 'white', m : 4.6, r : 1000},
    {n : 'prawy pomost', over : [ 1770, 870 ], z : 310, up : 320, inn : 16, out : 46, c : 'white', m : 4.4},
    {n : 'prawy dół', over : [ 1850, 1150 ], z : 310, up : 320, inn : 14, out : 44, c : 'white', m : 4},
    {n : 'prawy dolny róg', over : [ 1950, 1450 ], z : 310, up : 280, inn : 16, out : 46, c : 'white', m : 3.6}
], {room : 1});
// clang-format on
// LAMPS=file.json {lamps: [...]}: other lamps for the level being built, level2.js takes them from here
Object.defineProperty(P, 'other',
    {value : process.env.LAMPS && lamps(JSON.parse(require('fs').readFileSync(process.env.LAMPS, 'utf8')).lamps)});
module.exports = P;
