// node level2.js LEVEL -> LEVEL.g17l. Levels and lamps are in the P table below; lamp positions are background pixels.
const fs = require('fs'), Zb = require('../zbf.js'), KL = require('../camera_lev.js');
const s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8'),
      rd = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const NAME = process.argv[2], P = {
    '01__port_trabant' : {
        lev : 'dat_trabant',
        otocz : 0.32,
        kier : 0.15,
        zab : [ 66991, 69226 ],
        bg : 'tlo_trabant/o.png',
        lampy : (at, off, nd, ray) => {
            const LO = [ 1, .72, .36 ], F = nd([ -1, -.38, -.42 ]);
            const lat = (n, x, y) => ({
                n,
                p : ray(x, y, 118),
                c : LO,
                m : 9,
                r : 720,
                s : 2,
                d : nd([ -.1, 0, -1 ]),
                c0 : .42,
                c1 : .92,
                g : 0
            });
            const h = (x, y) => at(x, y, [ 0, 0, 0 ]).map((v, i) => v + [ -9, -3, 2 ][i]);
            return [
                lat('latarnia lewa', 10, 10), lat('latarnia srodek', 410, 18), lat('latarnia prawa', 1320, 10), {
                    n : 'reflektor 1',
                    p : h(650, 218),
                    c : [ 1, .52, .16 ],
                    m : 5,
                    r : 420,
                    s : 2,
                    d : F,
                    c0 : .62,
                    c1 : .95,
                    g : 6
                },
                {
                    n : 'reflektor 2',
                    p : h(734, 246),
                    c : [ 1, .52, .16 ],
                    m : 5,
                    r : 420,
                    s : 2,
                    d : F,
                    c0 : .62,
                    c1 : .95,
                    g : 6
                },
                {
                    n : 'czerwone',
                    p : ray(880, 30, 45).map((v, i) => v + (i === 0 ? -6 : 0)),
                    c : [ 1, .10, .07 ],
                    m : 7,
                    r : 260,
                    s : 2,
                    d : nd([ -.18, 0, -1 ]),
                    c0 : .72,
                    c1 : .95,
                    g : 3
                }
            ];
        }
    },
    '01__port_castlegate' : {
        lev : 'dat_castlegate',
        otocz : +(process.env.OT || .75),
        kier : 0.15,
        zab : [ 66515, 71325 ],
        bg : 'tlo_castlegate/o.png',
        lampy : (at, off, nd, ray) => {
            const B = [ .88, .92, 1 ], na = (p, u, v) => {
                const g = at(u, v, [ 0, 0, 0 ]);
                return nd(g.map((c, i) => c - p[i]));
            };
            const D = [ -262, 528, 135 ], N = ray(95, 8, 120), R = [ -430, 1035, 70 ];
            return [
                {
                    n : 'drzwi',
                    p : D,
                    c : [ 1, .72, .34 ],
                    m : 9.75,
                    r : 1150,
                    s : 6,
                    cien : .9,
                    d : na(D, 380, 260),
                    c0 : .30,
                    c1 : .88,
                    g : 0
                },
                {
                    n : 'z lewej u gory',
                    p : N,
                    c : B,
                    m : 1.2,
                    r : 480,
                    s : 4,
                    cien : .8,
                    d : na(N, 100, 200),
                    c0 : .70,
                    c1 : .95,
                    g : 0
                },
                {
                    n : 'z prawej',
                    p : R,
                    c : B,
                    m : 1.2,
                    r : 560,
                    s : 5,
                    cien : .8,
                    d : na(R, 690, 440),
                    c0 : .70,
                    c1 : .95,
                    g : 0
                }
            ];
        }
    },
    '01__port_park' : {
        lev : 'dat_park',
        otocz : +(process.env.OT || .65),
        kier : 0.15,
        podnies : 10,
        podloga : +(process.env.PO || .5),
        bg : 'tlo_park/o.png',
        lampy : (at, off, nd, ray) => {
            const A = ray(662, 18, 150), plac = (n, x, y) => ({
                n,
                p : A,
                c : [ .95, .97, 1 ],
                m : 4.5,
                r : 1200,
                s : 6,
                d : nd([ x - A[0], y - A[1], -147 - A[2] ]),
                c0 : .6,
                c1 : .9,
                g : 0
            });
            return [
                plac('nad placem', 365, 1240), plac('nad placem, tyl', 415, 1000),
                {n : 'ze studni', p : [ 470, 1998, -90 ], c : [ 1, .10, .07 ], m : 5, r : 200, s : 4, g : 0}
            ];
        }
    },
    '02__sewers_shogoth' : {
        lev : 'dat_shogoth',
        otocz : +(process.env.OT || .65),
        kier : 0.15,
        podnies : 18,
        ziemia : -399,
        podloga : +(process.env.PO || .5),
        bg : 'tlo_shogoth/o.png',
        lampy : (at, off, nd, ray) => {
            const O = [ 1, .66, .33 ],
                  sw = (n, p, x, y, m, r, c0, c1) =>
                      ({n, p, c : O, m, r, s : 11, d : nd([ x - p[0], y - p[1], -399 - p[2] ]), c0, c1, g : 0});
            return [
                sw('nad kratą', ray(193, 10, -40), -1181, 1132, 8, 1334, .156, .857),
                sw('za bohaterami', ray(540, 463, -100), -60, 955, 6, 1430, .5, 1.05)
            ];
        }
    },
    '01__port_silos' : {
        lev : 'dat_silos',
        otocz : +(process.env.OT || .65),
        kier : 0.15,
        podnies : 13,
        podloga : +(process.env.PO || .5),
        bg : 'tlo_silos/o.png',
        lampy : (at, off, nd, ray) => [{
            n : 'nad klapą',
            p : ray(430, 20, 586),
            c : [ 1, .95, .86 ],
            m : 8,
            r : 520,
            s : 4,
            d : nd([ 12, -6, -114 ]),
            c0 : .36,
            c1 : .84,
            g : 0
        }]
    },
    '01__port_courtyard' : {
        lev : 'dat_courtyard',
        otocz : +(process.env.OT || .65),
        kier : 0.15,
        podloga : +(process.env.PO || .5),
        bg : 'tlo_courtyard/o.png',
        lampy : (at, off, nd, ray) => {
            const Z = [ 1, .82, .48 ], B = [ 1, .90, .74 ], na = (p, x, y) => nd([ x - p[0], y - p[1], -92 - p[2] ]);
            const A = [ -339, 372, 170 ], G = [ -312, 138, 65 ], D = [ -250, -65, 10 ], L = [ -60, -35, 100 ];
            return [
                {
                    n : 'galeria z lewej',
                    p : A,
                    c : Z,
                    m : 9,
                    r : 760,
                    s : 4,
                    cien : .8,
                    d : na(A, -310, 450),
                    c0 : .724,
                    c1 : .816,
                    g : 0
                },
                {
                    n : 'podcienie z lewej',
                    p : G,
                    c : B,
                    m : 4,
                    r : 460,
                    s : 4,
                    cien : .7,
                    d : na(G, -360, 140),
                    c0 : .625,
                    c1 : .755,
                    g : 0
                },
                {
                    n : 'nad drzwiami',
                    p : D,
                    c : B,
                    m : 4,
                    r : 380,
                    s : 3,
                    cien : .7,
                    d : na(D, -225, -25),
                    c0 : .78,
                    c1 : .87,
                    g : 0
                },
                {
                    n : 'nad lukami z prawej',
                    p : L,
                    c : B,
                    m : 5,
                    r : 520,
                    s : 4,
                    cien : .7,
                    d : na(L, -40, 12),
                    c0 : .77,
                    c1 : .90,
                    g : 0
                }
            ];
        }
    },
    '01__port_barge' : {
        lev : 'dat_barge',
        otocz : +(process.env.OT || .65),
        kier : 0.15,
        podnies : 5,
        bg : 'tlo_barge/o.png',
        lampy : (at, off, nd, ray) => {
            const Z = [ 1, .74, .40 ];
            return [
                {
                    n : 'nad skrzynia z lewej',
                    p : ray(378, -43, 124),
                    c : Z,
                    m : 8,
                    r : 640,
                    s : 4,
                    cien : .7,
                    d : nd([ .457, -.188, -.870 ]),
                    c0 : .807,
                    c1 : .946,
                    g : 0
                },
                {
                    n : 'za plotem z prawej',
                    p : [ -947, 481, 244 ],
                    c : Z,
                    m : 5.5,
                    r : 3000,
                    s : 5,
                    cien : .7,
                    d : nd([ -.350, -.319, -.881 ]),
                    c0 : .803,
                    c1 : .843,
                    g : 0
                }
            ];
        }
    },
    '01__port_store' : {
        lev : 'dat_store',
        otocz : +(process.env.OT || .65),
        kier : 0.15,
        podloga : +(process.env.PO || .5),
        podnies : 4,
        bg : 'tlo_store/o.png',
        lampy : (at, off, nd, ray) => {
            const Z = [ 1, .74, .40 ], na = (p, u, v) => {
                const g = at(u, v, [ 0, 0, 0 ]);
                return nd(g.map((c, i) => c - p[i]));
            };
            const W = ray(332, -50, 130), O = ray(1009, 145, 76), L = [ -300, 50, 190 ], S = ray(520, 790, 125);
            return [
                {
                    n : 'nad wozkiem',
                    p : W,
                    c : Z,
                    m : 9,
                    r : 620,
                    s : 3,
                    d : na(W, 400, 150),
                    c0 : .55,
                    c1 : .95,
                    g : 0
                },
                {
                    n : 'pomaranczowe z prawej',
                    p : O,
                    c : [ 1, .50, .16 ],
                    m : 6.5,
                    r : 640,
                    s : 3,
                    d : nd([ -.01, .034, -1 ]),
                    c0 : .42,
                    c1 : .732,
                    sciana : [ [ 880, 235 ], [ 772, 328 ] ],
                    g : 0
                },
                {
                    n : 'sufit dol lewo',
                    p : L,
                    c : Z,
                    m : 10,
                    r : 640,
                    s : 3,
                    d : na(L, 180, 675),
                    c0 : .80,
                    c1 : .95,
                    g : 0
                },
                {
                    n : 'brama na dole',
                    p : S,
                    c : Z,
                    m : 12,
                    r : 460,
                    s : 6,
                    cien : .65,
                    kontur : 1,
                    d : nd([ 221, -14, -197 ]),
                    c0 : .62,
                    c1 : .92,
                    g : 0
                }
            ];
        }
    },
    '01__port_bulldozer2' : {
        lev : 'dat_bulldozer2',
        otocz : +(process.env.OT || .62),
        kier : 0.25,
        podnies : 15,
        bg : 'tlo_bulldozer2/o.png',
        lampy : (at, off, nd, ray) => {
            const B = [ .88, .92, 1 ], na = (p, u, v) => {
                const g = at(u, v, [ 0, 0, 0 ]);
                return nd(g.map((c, i) => c - p[i]));
            };
            const A = [ -640, -100, 250 ], F = [ -625, -610, 230 ];
            return [
                {
                    n : 'przy filarze z lewej',
                    p : A,
                    c : B,
                    m : 4,
                    r : 760,
                    s : 6,
                    cien : .7,
                    d : na(A, 60, 340),
                    c0 : .80,
                    c1 : .97,
                    g : 0
                },
                {
                    n : 'z gory nad Owiczem',
                    p : F,
                    c : B,
                    m : 10,
                    r : 1100,
                    s : 5,
                    cien : .8,
                    d : na(F, 500, 270),
                    c0 : .86,
                    c1 : .985,
                    g : 0
                }
            ];
        }
    },
    '01__port_bulldozer' : {
        lev : 'dat_bulldozer',
        otocz : 0.32,
        zab : [ 58864, 58357 ],
        kier : 0.15,
        bg : 'tlo_bulldozer/o.png',
        lampy : (at, off, nd) => {
            const dir = (a, b, dz) => {
                const d = [ b[0] - a[0], b[1] - a[1], 0 ];
                d[2] = dz * Math.hypot(d[0], d[1]);
                return nd(d);
            };
            const R = at(625, 40, off(0, 420, 0)), RT = at(420, 330, [ 0, 0, 0 ]);
            const sL = at(78, 150, off(0, 14, 0)), sP = at(172, 128, off(0, 14, 0)), ST = at(250, 360, [ 0, 0, 0 ]);
            return [
                {
                    n : 'reflektor',
                    p : R,
                    c : [ .62, .76, 1 ],
                    m : 7,
                    r : 2400,
                    s : 5,
                    cien : .4,
                    d : dir(R, RT, -.55),
                    c0 : .80,
                    c1 : .97,
                    g : 0
                },
                {
                    n : 'spychacz L',
                    p : sL,
                    c : [ 1, .78, .48 ],
                    m : 7,
                    r : 1100,
                    s : 3,
                    d : dir(sL, ST, -.18),
                    c0 : .70,
                    c1 : .95,
                    g : 5
                },
                {
                    n : 'spychacz P',
                    p : sP,
                    c : [ 1, .78, .48 ],
                    m : 7,
                    r : 1100,
                    s : 3,
                    d : dir(sP, ST, -.18),
                    c0 : .70,
                    c1 : .95,
                    g : 5
                }
            ];
        }
    },
    '01__port_heavy' : {
        orto : 1,
        oz : [ -1200, 600 ],
        otocz : 0.3,
        cienblisko : .8,
        przygas : [ 430, 338, 446, 440, .3 ],
        kier : 0.15,
        bg : 'tlo_heavy/o.png',
        lampy : (at, off, nd) => {
            const dir = (a, b, dz) => {
                const d = [ b[0] - a[0], b[1] - a[1], 0 ];
                d[2] = dz * Math.hypot(d[0], d[1]);
                return nd(d);
            };
            const LS = at(437, 333, off(0, -28, 22)), ZR = at(435, 338, off(0, 0, 6)),
                  LL = at(68, 452, off(0, -10, 16)), LT = at(215, 505, [ 0, 0, 0 ]), G = at(380, 30, off(0, 520, 0)),
                  GT = at(380, 230, [ 0, 0, 0 ]);
            return [
                {
                    n : 'latarnia',
                    p : LS,
                    c : [ 1, .80, .46 ],
                    m : 17,
                    r : 900,
                    s : 2,
                    d : [ 0, 0, -1 ],
                    c0 : .05,
                    c1 : .6,
                    g : 0
                },
                {
                    n : 'latarnia z lewej',
                    p : LL,
                    c : [ 1, .80, .46 ],
                    m : 16,
                    r : 900,
                    s : 2,
                    d : dir(LL, LT, -.35),
                    c0 : .55,
                    c1 : .9,
                    g : 0
                },
                {
                    n : 'z gory',
                    p : G,
                    c : [ .82, .88, 1 ],
                    m : .8,
                    r : 2000,
                    s : 8,
                    cien : .6,
                    d : dir(G, GT, -1.6),
                    c0 : .55,
                    c1 : .92,
                    g : 0
                },
                {n : 'zarowka (sam blask)', p : ZR, c : [ 1, .86, .6 ], m : .01, r : 4, s : 1, g : 4}
            ];
        }
    },
    '01__port_truck' : {
        kamera : '../camera.js',
        lev : 'dat_truck',
        otocz : +(process.env.OT || 1),
        kier : +(process.env.KI || .15),
        bg : 'tlo_truck/o.png',
        lampy : (at, off, nd, ray) => {
            const LO = [ 1, .72, .36 ], F = [ 1, .58, .20 ], MR = +(process.env.MR || 30),
                  A = at(686, 249, off(-7, 3, 12)), B = at(786, 287, off(-7, 3, 12)),
                  cel = (p, u, v) => nd(ray(u, v, -152).map((c, i) => c - p[i])), LP = at(604, 46, off(0, 4, 26)),
                  na = (p, u, v) => {
                      const g = at(u, v, [ 0, 0, 0 ]);
                      return nd(g.map((c, i) => c - p[i]));
                  }, LT = ray(684, 12, -46);
            return [
                {
                    n : 'barak przod',
                    p : LP,
                    c : LO,
                    m : 10,
                    r : 780,
                    s : 3,
                    d : na(LP, 530, 185),
                    c0 : .25,
                    c1 : .85,
                    g : 6
                },
                {
                    n : 'barak tyl',
                    p : LT,
                    c : LO,
                    m : 8,
                    r : 720,
                    s : 3,
                    d : na(LT, 715, 75),
                    c0 : .25,
                    c1 : .85,
                    g : 0
                },
                {
                    n : 'reflektor L',
                    p : A,
                    c : F,
                    m : MR,
                    r : 2200,
                    s : 2,
                    d : cel(A, 541.5, 502.7),
                    c0 : .9613,
                    c1 : 1.06,
                    g : 6
                },
                {
                    n : 'reflektor P',
                    p : B,
                    c : F,
                    m : MR,
                    r : 2200,
                    s : 2,
                    d : cel(B, 684, 502.6),
                    c0 : .9613,
                    c1 : 1.06,
                    g : 6
                }
            ];
        }
    },
    '01__port_citadel' : {
        lev : 'dat_citadel',
        otocz : 0.6,
        kier : 0.15,
        podnies : 6,
        bg : 'tlo_citadel/o.png',
        lampy : (at, off, nd) => [{
            n : 'lampa nad drzwiami',
            p : at(567, 50, off(0, -6, 14)),
            c : [ 1, .74, .42 ],
            m : 7,
            r : 560,
            s : 5,
            g : 6
        }]
    },
    ...require('./level_lamps.js')
}[NAME];
if (require('./level_lamps.js').other)
    P.lampy = require('./level_lamps.js').other;
// Levels with a grid (level_lamps.js): files from levels\, one field = 47 units, floor at centerZ, depth fitted to the walkable fields.
// fit.json is written by fit_floor.js
const DIR = P.room ? 'rooms' : 'levels';
const floorFit = n => {
    if (G.map)
        return {fit : [ 5000, 1 ], zc : d => d - 5000};
    const {fit, quad} = JSON.parse(fs.readFileSync(`${__dirname}/../${DIR}/${n}/fit.json`));
    return {fit, zc : quad ? d => quad[0] + quad[1] * d + quad[2] * d * d : d => (d - fit[0]) / fit[1]};
};
const D = __dirname + '/../', G = P.grid && require(P.room ? '../room.js' : '../overview.js').level(NAME),
      UNIT = G ? G.g.sx * (P.field || 1) / 47 : 1, FIT = G && floorFit(NAME), LV = G ? DIR + '/' + NAME + '/' : null,
      q = Zb.load(D + (G ? LV : 'tla/') + NAME + '.zbf'), {w, h} = q, N = w * h, bg = rd(D + (G ? LV + 'o.png' : P.bg));
if (G) {
    P.lev = DIR + '/' + NAME;
    P.ziemia = G.g.z / UNIT;
}
if (G && G.map) {
    P.orto = 1;
    P.oz = [ -2 * G.plane, G.plane ];
}
const [H0, HK] = G && G.map ? [ G.g0, G.per ] : [ 60672, 135.8 ];
const ORTO = () => {
    const R = [ .866025, 0, -.5, .353553, -.707107, .612372, .353553, .707107, .612372 ];
    return {
        M : R,
        T : [ 0, 0, 0 ],
        S : 1,
        za : 5000,
        zb : 1,
        SX : 0,
        SY : 0,
        zc : z => (z - 5000),
        proj : p => {
            const a = [ p[0], p[2], p[1] ];
            return [ 0, 1, 2 ].map(i => R[i * 3] * a[0] + R[i * 3 + 1] * a[1] + R[i * 3 + 2] * a[2]);
        },
        unproj : (u, v, Z) => {
            const a = [ 0, 1, 2 ].map(j => R[j] * u + R[3 + j] * v + R[6 + j] * Z);
            return [ a[0], a[2], a[1] ];
        }
    };
};
const K = P.kamera ? Object.assign({}, require(P.kamera), {S : .0057, za : 242980.1, zb : 244216.4, SX : 0, SY : 122})
          : P.orto
              ? ORTO()
              : KL(D + P.lev + '/' + NAME + '.lev', D + (P.room ? 'rooms/none.cfg' : (G ? LV : 'tla/') + NAME + '.cfg'),
                    w, h, UNIT, G && G.camera);
if (G) {
    K.za = FIT.fit[0];
    K.zb = FIT.fit[1];
    K.zc = z => (z - K.za) / K.zb;
}
if (P.orto) {
    for (let i = 0; i < N; i++) {
        const d = q.z[i];
        if (!d)
            continue;
        const y = i / w | 0, hh = (H0 - d) / HK;
        q.z[i] = 0;
        q.zf = q.zf || new Float32Array(N);
        q.zf[i] = 5000 + y + 1.41421 * hh;
    }
}
if (P.zab) {
    K.za = P.zab[0];
    K.zb = P.zab[1];
    K.zc = z => (z - K.za) / K.zb;
}
const U = P.orto ? 1.41421 / HK : 1;
let v = P.orto ? q.zf : Float32Array.from(q.z), v0 = v.slice();
for (let it = 0; it < 60; it++) {
    const o = new Float32Array(N);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (!v0[i])
                continue;
            let a = v[i], n = 1;
            const t = (X, Y) => {
                if (X < 0 || Y < 0 || X >= w || Y >= h)
                    return;
                const j = Y * w + X;
                if (!v0[j])
                    return;
                const k = v[j];
                if (Math.abs(k - v[i]) < 352 * U) {
                    a += k;
                    n++;
                }
            };
            const d = it % 3 + 1;
            t(x - d, y);
            t(x + d, y);
            t(x, y - d);
            t(x, y + d);
            o[i] = Math.max(v0[i] - 128 * U, Math.min(v0[i] + 128 * U, a / n));
        }
    v = o;
}
// The floor of a level with a grid is made flat (the depth map has only 256 steps) and pixels without depth get the floor or the farthest depth.
const MAP = G && G.map;
const storey = (x, y, a) => {
    const c = G.cell(x >> 3, y >> 3);
    return c !== null && Math.abs(c - a) < 17
               ? c
               : G.floors.reduce((p, f) => Math.abs(f - a) < Math.abs(p - a) ? f : p, G.floors[0]);
};
if (G) {
    let far = 1e9;
    const inside = (list, x, y) => (list || []).some(r => x >= r[0] && y >= r[1] && x < r[2] && y < r[3]);
    for (let i = 0; i < N; i++)
        if (v[i])
            far = Math.min(far, v[i] = K.za + K.zb * FIT.zc(v[i]));
    for (let i = 0; i < N; i++) {
        const x = i % w, y = i / w | 0, z = K.zc(v[i] || far), a = K.unproj(x, y, z)[2],
              dz = (K.unproj(x, y, z + 1e-3)[2] - a) / 1e-3, ground = G.map ? storey(x, y, a) : P.ziemia,
              floor = K.za + K.zb * (z + (ground - a) / dz);
        if (!v[i])
            v[i] = dz > 0 ? Math.max(far, floor) : far;
        else if (a < ground - 60 && inside(P.hole, x, y))
            v[i] = floor;
        else {
            const low = inside(P.flat, x, y) ? 60 : 9, t = Math.max(0, Math.min(1, (Math.abs(a - ground) - low) / 8)),
                  k = t * t * (3 - 2 * t);
            v[i] = floor * (1 - k) + v[i] * k;
        }
    }
}
const lum = new Float32Array(N);
for (let i = 0; i < N; i++)
    lum[i] = .3 * bg.rgb[i * 3] + .59 * bg.rgb[i * 3 + 1] + .11 * bg.rgb[i * 3 + 2];
let bl = lum.slice();
for (let p = 0; p < 3; p++)
    for (const st of [1, w]) {
        const o = new Float32Array(N), r = 9;
        const n = st === 1 ? w : h, m = st === 1 ? h : w, ls = st === 1 ? w : 1;
        for (let l = 0; l < m; l++) {
            let t = 0;
            for (let i = -r; i <= r; i++)
                t += bl[l * ls + Math.max(0, Math.min(n - 1, i)) * st];
            for (let i = 0; i < n; i++) {
                o[l * ls + i * st] = t / (2 * r + 1);
                t += bl[l * ls + Math.min(n - 1, i + r + 1) * st] - bl[l * ls + Math.max(0, i - r) * st];
            }
        }
        bl = o;
    }
const gain = Buffer.alloc(N);
for (let i = 0; i < N; i++)
    gain[i] = Math.round(64 * Math.max(.45, Math.min(2.6, 66 / (bl[i] + 17))));
if (P.przygas) {
    const [a, b, c, d, k] = P.przygas;
    for (let y = b; y < d; y++)
        for (let x = a; x < c; x++) {
            const i = y * w + x;
            if (K.unproj(x, y, K.zc(v[i]))[2] > 40)
                gain[i] = Math.round(gain[i] * k);
        }
}
if (P.podnies) {
    for (let i = 0; i < N; i++) {
        if (!v[i])
            continue;
        const x = i % w, y = i / w | 0, z0 = K.zc(v[i]), a = K.unproj(x, y, z0)[2], b = K.unproj(x, y, z0 + 1e-3)[2],
              dz = (b - a) / 1e-3;
        v[i] = K.za + K.zb * (z0 + P.podnies / dz);
    }
}
const hist = {};
for (let i = 0; i < N; i += 7) {
    if (!v[i])
        continue;
    const z = Math.round(K.unproj(i % w, (i / w | 0), K.zc(v[i]))[2]);
    hist[z] = (hist[z] || 0) + 1;
}
const GZ = P.ziemia || (G && G.map) ? P.ziemia : +Object.entries(hist).sort((a, b) => b[1] - a[1])[0][0];
const at = (u, vv, o) => {
    const p = K.unproj(u, vv, K.zc(v[vv * w + u]));
    return p.map((c, i) => c + o[i]);
};
const cam = (() => {
    const a = K.unproj(w / 2, h / 2, -.8 * K.zb / K.zb), b = K.unproj(w / 2, h / 2, -1);
    const d = a.map((c, i) => c - b[i]), l = Math.hypot(...d);
    return d.map(c => c / l);
})();
const off = (u, up, toward) => cam.map((c, i) => c * toward + (i === 2 ? up : 0) + (i === 0 ? u : 0)), nd = a => {
    const l = Math.hypot(...a);
    return a.map(c => c / l);
};
const ray = (u, vv, H) => {
    const a = K.unproj(u, vv, -1), b = K.unproj(u, vv, -2), t = (H - a[2]) / (b[2] - a[2]);
    return a.map((c, i) => c + (b[i] - c) * t);
};
const ground = (x, y) => {
    if (!G || !G.map)
        return GZ;
    const a = at(Math.max(0, Math.min(w - 1, x)), Math.max(0, Math.min(h - 1, y)), [ 0, 0, 0 ])[2], s = storey(x, y, a);
    return Math.abs(s - a) < 17 ? s : a;
};
const LS = P.lampy(at, off, nd, ray, {G, GZ, UNIT, w, h, K, v, ground});
const mur = (t, p) => {
    const [A, B] = t.map(q => ray(q[0], q[1], GZ)), n = [ A[1] - B[1], B[0] - A[0] ], q = Math.hypot(...n),
              d = (n[0] * A[0] + n[1] * A[1]) / q, k = (n[0] * p[0] + n[1] * p[1]) / q < d ? -1 : 1;
    return [ k * n[0] / q, k * n[1] / q, k * d ];
};
// Version 7 = version 6 header plus a wall for every lamp after the lamp list; version 8 = 7 plus podloga, the brightness of the floor outside the lamps; version 9 = 8 plus the unit of the file in game world units; version 10 = 9 plus the kind of flicker of every lamp (flicker.h). Written only when used.
const V10 = LS.some(l => l.mruga), V9 = V10 || !!G, V8 = V9 || P.podloga > 0, V7 = V8 || LS.some(l => l.sciana),
      V5 = !!P.orto || V7, hd = Buffer.alloc(4 * 4 + 4 * 15 + 8 + 12 + (V5 ? 16 : 0)),
      f32 = (b, o, x) => b.writeFloatLE(x, o);
hd.write('G17L');
hd.writeUInt32LE(V10 ? 10 : V9 ? 9 : V8 ? 8 : V7 ? 7 : V5 ? 6 : 4, 4);
hd.writeUInt32LE(w, 8);
hd.writeUInt32LE(h, 12);
let o = 16;
for (const x of [...K.M, ...K.T, K.S, K.za, K.zb]) {
    f32(hd, o, x);
    o += 4;
}
hd.writeInt32LE(Math.round(K.SX), o);
hd.writeInt32LE(Math.round(K.SY), o + 4);
f32(hd, o + 8, GZ);
f32(hd, o + 12, P.otocz || 1);
if (P.fill) {
    const [amb, dir] = [ 'ambient', 'directionalColor' ].map(
        k => +fs.readFileSync(`${D}${LV}${NAME}.lts`, 'latin1').match(new RegExp(k + '=([\\d.]+)'))[1]);
    P.kier = Math.max(.1, (P.fill - .35 * P.otocz * amb) / (.6 * dir));
}
f32(hd, o + 16, P.kier || 1);
if (V5) {
    hd.writeInt32LE(P.orto ? 1 : 0, o + 20);
    f32(hd, o + 24, P.oz ? P.oz[0] : P.orto ? 0 : -1);
    f32(hd, o + 28, P.oz ? P.oz[1] : 0);
    f32(hd, o + 32, P.cienblisko || 0);
}
const dep = Buffer.from(v.buffer);
const lb = Buffer.alloc(4 + LS.length * (V7 ? 76 : 64));
lb.writeUInt32LE(LS.length, 0);
LS.forEach((l, i) => {
    const d = l.d || [ 0, 0, 0 ];
    [...l.p, ...l.c, l.m, l.r, l.s, ...d, l.c0 || 0, l.c1 || 0, l.g, l.cien || 0].forEach(
        (x, k) => f32(lb, 4 + i * 64 + k * 4, x));
    if (V7)
        (l.sciana ? mur(l.sciana, l.p) : [
            0, 0, 0
        ]).forEach((x, k) => f32(lb, 4 + LS.length * 64 + i * 12 + k * 4, x));
});
fs.writeFileSync(process.env.OUT || __dirname + '/' + NAME + '.g17l', Buffer.concat([
    hd, dep, gain, lb,
    ...(V8 ? [ (b => (f32(b, 0, P.podloga || 1), V9 && f32(b, 4, UNIT), b))(Buffer.alloc(V9 ? 8 : 4)) ] : []),
    ...(V10 ? [ Buffer.from(Int32Array.from(LS, l => l.mruga || 0).buffer) ] : [])
]));
for (const l of LS) {
    const p = K.proj(l.p);
    console.log(l.n.padEnd(20), 'swiat', l.p.map(c => c.toFixed(0)).join(), '-> tlo', p[0].toFixed(0), p[1].toFixed(0));
}
// Share of the floor inside each cone that the lamp sees; the shader clamps rays that leave the picture to its edge, so an off-screen lamp can end up in the dark.
if (!P.orto || (G && G.map)) {
    const zw = 1 / Math.hypot(...K.unproj(w / 2, h / 2, -1).map((c, i) => c - K.unproj(w / 2, h / 2, -2)[i]));
    for (const l of LS) {
        let n = 0, ok = 0;
        for (let y = 8; y < h; y += 24)
            for (let x = 8; x < w; x += 24) {
                const G = K.unproj(x, y, K.zc(v[y * w + x]));
                if (Math.abs(G[2] - (l.fz === undefined ? GZ : l.fz)) > 12)
                    continue;
                const e = G.map((c, i) => c - l.p[i]), D = Math.hypot(...e);
                if (D > l.r ||
                    (l.d && e.reduce((a, c, i) => a + c * l.d[i], 0) / D < ((l.c0 || 0) + Math.min(1, l.c1 || 0)) / 2))
                    continue;
                n++;
                const a0 = K.proj(G), a1 = K.proj(l.p),
                      st = Math.max(2, Math.min(160, Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) / 2 | 0));
                let good = 1;
                for (let k = 1; k < st; k++) {
                    const t = (k + .5) / st;
                    if (t >= .97)
                        break;
                    const p = K.proj(G.map((c, i) => c + (l.p[i] - c) * t)),
                          X = Math.max(0, Math.min(w - 1, Math.round(p[0]))),
                          Y = Math.max(0, Math.min(h - 1, Math.round(p[1]))), dd = (K.zc(v[Y * w + X]) - p[2]) / zw;
                    if (dd > 5 + Math.min(4, k * .3) && dd < 70) {
                        good = 0;
                        break;
                    }
                }
                ok += good;
            }
        console.log(l.n.padEnd(22), 'oswietla podlogi', n, 'pol, widzi', n ? Math.round(100 * ok / n) + '%' : '-');
    }
}
// SHAPE=file: strength of every lamp on a grid of 4 background pixels with the background's own shadows, for lamp_try.js.
// JSON line {w, h, lamps}, then float32 grids: height above the floor, one per lamp. SHADE=0 leaves the shadows out.
if (process.env.SHAPE && (!P.orto || (G && G.map))) {
    const S = 4, W = Math.ceil(w / S), H = Math.ceil(h / S),
          zw = 1 / Math.hypot(...K.unproj(w / 2, h / 2, -1).map((c, i) => c - K.unproj(w / 2, h / 2, -2)[i])),
          up = new Float32Array(W * H), out = LS.map(() => new Float32Array(W * H)),
          dep = (x, y) =>
              K.zc(v[Math.max(0, Math.min(h - 1, Math.round(y))) * w + Math.max(0, Math.min(w - 1, Math.round(x)))]);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            const X = Math.min(w - 1, x * S), Y = Math.min(h - 1, y * S), i = y * W + x;
            if (!v0[Y * w + X]) {
                up[i] = 1e4;
                continue;
            }
            const G = K.unproj(X, Y, dep(X, Y)), a0 = K.proj(G);
            up[i] = G[2] - (MAP ? storey(X, Y, G[2]) : GZ);
            LS.forEach((l, n) => {
                const e = G.map((c, j) => c - l.p[j]), D = Math.hypot(...e), u = (D / l.r) ** 2,
                      wl = l.sciana && mur(l.sciana, l.p);
                if (u >= 1 || (wl && G[0] * wl[0] + G[1] * wl[1] < wl[2]))
                    return;
                const k = l.d ? Math.max(0,
                                    Math.min(1, (e.reduce((a, c, j) => a + c * l.d[j], 0) / D - l.c0) / (l.c1 - l.c0)))
                              : 1;
                if (!k)
                    return;
                const a1 = K.proj(l.p),
                      st = Math.max(2, Math.min(96, Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) / 3 | 0));
                for (let j = process.env.SHADE === '0' ? st : 1; j < st; j++) {
                    const t = (j + .5) / st;
                    if (t >= .97)
                        break;
                    const p = K.proj(G.map((c, q) => c + (l.p[q] - c) * t)), dd = (dep(p[0], p[1]) - p[2]) / zw;
                    if (dd > 5 + Math.min(4, j * .3) && dd < 70)
                        return;
                }
                const nl = Math.abs(up[i]) < 12 ? Math.max(0, (.12 - e[2] / D) / 1.12) : .55;
                out[n][i] = l.m * nl * (1 - u) ** 2 / (1 + u / .1089) * k * k * (3 - 2 * k);
            });
        }
    const px = q => K.proj(q).map(c => +c.toFixed(2));
    fs.writeFileSync(process.env.SHAPE, Buffer.concat([
        Buffer.from(JSON.stringify({
            w,
            h,
            W,
            H,
            S,
            otocz : P.otocz,
            lamps : LS.map(l => {
                const p = px(l.p), T = l.d && l.d[2] < -1e-3 ? (GZ - l.p[2]) / l.d[2] : l.r / 2;
                return {
                    n : l.n,
                    c : l.c,
                    m : l.m,
                    r : l.r,
                    up : Math.round(l.p[2] - GZ),
                    p,
                    foot : px([ l.p[0], l.p[1], GZ ]),
                    aim : l.d ? px(l.p.map((c, j) => c + l.d[j] * Math.min(T, l.r))) : null,
                    inn : l.d && Math.round(Math.acos(Math.min(1, l.c1)) * 180 / Math.PI),
                    out : l.d && Math.round(Math.acos(l.c0) * 180 / Math.PI),
                    hidden : p[0] >= 0 && p[1] >= 0 && p[0] < w && p[1] < h && dep(p[0], p[1]) > p[2],
                    wall : l.sciana
                };
            }),
            actors :
                G ? G.actors.map(a => ({n : a.n, p : px([...G.field(a.c, a.r).slice(0, 2).map(c => c / UNIT), GZ ])}))
                  : []
        }) + '\n'),
        ...[up, ...out].map(a => Buffer.from(a.buffer))
    ]));
}
// Light of the lamps at chest height of every actor, without shadows.
if (G)
    console.log('postacie',
        G.actors
            .map(a => {
                const q = [...G.field(a.c, a.r).slice(0, 2).map(c => c / UNIT), GZ + 70 ];
                const M = LS.reduce((sum, l) => {
                    const d = l.p.map((c, i) => c - q[i]), D = Math.hypot(...d), u = (D / l.r) ** 2;
                    const t =
                        l.d ? Math.max(0, Math.min(1, (-(d[0] * l.d[0] + d[1] * l.d[1] + d[2] * l.d[2]) / D - l.c0) /
                                                          (l.c1 - l.c0)))
                            : 1;
                    return u < 1 ? sum + l.m * (1 - u) ** 2 / (1 + u / .1089) * t * t * (3 - 2 * t) : sum;
                }, 0);
                return `${a.n} ${M.toFixed(1)}`;
            })
            .join(', '));
// RYSUJ=file.json: lamp positions, aim points and cone outlines on the floor in background pixels, for lamps_drawing.ps1.
// A lamp with kontur, or without a direction, and every lamp under KONTUR=1 gets lines of equal light instead (30% and 8% of its brightest visible floor), using the falloff from rt.hlsl.
// sciana: two background pixels on the floor; a vertical wall through them blocks the lamp on its far side.
// Lamps at the same point are drawn as one light.
// PUNKTY="name:x,y;..." adds floor points.
if (process.env.RYSUJ) {
    const px = q => K.proj(q).slice(0, 2).map(c => +c.toFixed(1)), nm = q => {
        const l = Math.hypot(...q);
        return q.map(c => c / l);
    };
    fs.writeFileSync(process.env.RYSUJ, JSON.stringify(
                                            {
                                                w,
                                                h,
                                                otocz : P.otocz,
                                                punkty :
                                                    (process.env.PUNKTY || '').split(';').filter(Boolean).map(q => {
                                                        const [t, z] = q.split(':');
                                                        return {t, p : px([...z.split(',').map(Number), GZ ])};
                                                    }),
                                                l : LS.filter(
                                                          (l, i) => LS.findIndex(q => q.p.join() === l.p.join()) === i)
                                                        .map(l => {
                                                            const T=LS.filter(q=>q.p.join()===l.p.join()),d=nm(T.length>1?[0,1,2].map(i=>T.reduce((a,q)=>a+(q.d||[0,0,-1])[i],0)):l.d||[0,0,-1]),a=nm(Math.abs(d[2])>.95?[1-d[0]*d[0],-d[0]*d[1],-d[0]*d[2]]:[d[1],-d[0],0]),b=[a[1]*d[2]-a[2]*d[1],a[2]*d[0]-a[0]*d[2],a[0]*d[1]-a[1]*d[0]];
                                                            const hitw =
                                                                      v => {
                                                                          let t =
                                                                              v[2] < -1e-3 ? (GZ - l.p[2]) / v[2] : l.r;
                                                                          t = Math.min(t, l.r);
                                                                          return l.p.map((c, i) => c + v[i] * t);
                                                                      },
                                                                  hit = v => px(hitw(v)),
                                                                  sc = l.sciana && mur(l.sciana, l.p), utnij = o => {
                                                                      if (!sc)
                                                                          return o.map(px);
                                                                      const f = q =>
                                                                                q[0] * sc[0] + q[1] * sc[1] - sc[2],
                                                                            z = [];
                                                                      o.forEach((A, i) => {
                                                                          const B = o[(i + 1) % o.length], a = f(A),
                                                                                b = f(B);
                                                                          if (a >= 0)
                                                                              z.push(A);
                                                                          if (a * b < 0)
                                                                              z.push(
                                                                                  A.map((c, j) => c + (B[j] - c) * a /
                                                                                                          (a - b)));
                                                                      });
                                                                      const e = z.map((A, i) => Math.hypot(
                                                                                          ...z[(i + 1) % z.length].map(
                                                                                              (c, j) => c - A[j]))),
                                                                            L = e.reduce((x, y) => x + y, 0), w = [];
                                                                      for (let k = 0; k < 72; k++) {
                                                                          let t = L * k / 72, i = 0;
                                                                          while (t > e[i] && i < e.length - 1)
                                                                              t -= e[i++];
                                                                          const B = z[(i + 1) % z.length];
                                                                          w.push(px(
                                                                              z[i].map((c, j) => c + (B[j] - c) * t /
                                                                                                         (e[i] || 1))));
                                                                      }
                                                                      return w;
                                                                  }, ring = c => {
                                                                      const q = Math.sqrt(1 - c * c), o = [];
                                                                      for (let i = 0; i < 72; i++) {
                                                                          const f = i * Math.PI / 36;
                                                                          o.push(hitw(
                                                                              d.map((x, j) => x * c +
                                                                                              (a[j] * Math.cos(f) +
                                                                                                  b[j] * Math.sin(f)) *
                                                                                                  q)));
                                                                      }
                                                                      return utnij(o);
                                                                  };
                                                            const jas = (x, y) =>
                                                                T.reduce((a, q) => a + jas1(q, x, y), 0);
                                                            const jas1 = (l, x, y) => {
                                                                const v = [ x - l.p[0], y - l.p[1], GZ - l.p[2] ],
                                                                      D = Math.hypot(...v);
                                                                if (D > l.r)
                                                                    return 0;
                                                                const k =
                                                                    !l.d ? 1
                                                                         : Math.max(0, Math.min(1, ((v[0] * l.d[0] +
                                                                                                        v[1] * l.d[1] +
                                                                                                        v[2] * l.d[2]) /
                                                                                                           D -
                                                                                                       l.c0) /
                                                                                                       (l.c1 - l.c0)));
                                                                return (.12 - v[2] / D) / 1.12 * (1 - (D / l.r) ** 2) **
                                                                       2 / (1 + (D / (l.r * .33)) ** 2) * k * k *
                                                                       (3 - 2 * k);
                                                            };
                                                            const kont = t => {
                                                                const T = (GZ - l.p[2]) / d[2],
                                                                      C = [ l.p[0] + d[0] * T, l.p[1] + d[1] * T ],
                                                                      o = [];
                                                                let mx = 0, B = C;
                                                                for (let x = -l.r; x <= l.r; x += 8)
                                                                    for (let y = -l.r; y <= l.r; y += 8) {
                                                                        const q = px([ C[0] + x, C[1] + y, GZ ]);
                                                                        if (q[0] >= 0 && q[0] < w && q[1] >= 0 &&
                                                                            q[1] < h) {
                                                                            const e = jas(C[0] + x, C[1] + y);
                                                                            if (e > mx) {
                                                                                mx = e;
                                                                                B = [ C[0] + x, C[1] + y ];
                                                                            }
                                                                        }
                                                                    }
                                                                for (let i = 0; i < 72; i++) {
                                                                    const f = i * Math.PI / 36, X = Math.cos(f),
                                                                          Y = Math.sin(f);
                                                                    let R = 0;
                                                                    for (let q = 0; q < l.r * 2; q += 2)
                                                                        if (jas(B[0] + X * q, B[1] + Y * q) >= mx * t)
                                                                            R = q;
                                                                    o.push([ B[0] + X * R, B[1] + Y * R, GZ ]);
                                                                }
                                                                return utnij(o);
                                                            };
                                                            return {
                                                                n : l.n,
                                                                m : T.reduce((a, q) => a + q.m, 0),
                                                                r : l.r,
                                                                c : l.c,
                                                                wys : Math.round(l.p[2] - GZ),
                                                                p : px(l.p),
                                                                pod : px([ l.p[0], l.p[1], GZ ]),
                                                                cel : hit(d),
                                                                sciana : l.sciana,
                                                                brzeg : l.kontur || !l.d || process.env.KONTUR
                                                                            ? kont(.08)
                                                                            : ring(l.c0),
                                                                jadro : l.kontur || !l.d || process.env.KONTUR
                                                                            ? kont(.3)
                                                                            : ring(l.c1)
                                                            };
                                                        })
                                            }));
}
console.log('ziemia z', GZ, 'kamera->scena', cam.map(c => c.toFixed(2)).join(), 'SX,SY', K.SX, K.SY);
