// node layout.js in.obj out.obj hands.json : arms, hands, feet and head moved onto the original skeleton, fingers half closed (the game bends them only at the knuckles)
const fs = require('fs'), {readObj, writeObj, glbUv} = require('./mesh.js');
const [inp, out, handsF] = process.argv.slice(2), m = readObj(inp);
const sm = (x, a, c) => {
    const t = Math.min(1, Math.max(0, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
const THUMB = .35, WRIST = 11, KNUCKLE = 13.16;
// finger joints along the arm and their bend in degrees; every finger shares one centre line, because the little, ring and middle fingers are joined
const BEND = [ [ KNUCKLE, 10 ], [ 13.56, 62 ], [ 13.96, 48 ] ], ARC = .36, STEP = .01, START = KNUCKLE - ARC,
      middle = x => 21.62 - .18 * (x - 13.1);
const line = [ [ START, middle(START), 0 ] ];
for (let x = START; x < 15; x += STEP) {
    const [px, py] = line.at(-1), slope = Math.atan(.18),
               g = slope +
                   BEND.reduce((t, [ at, deg ]) => t + deg * Math.PI / 180 * sm(x, at - ARC / 2, at + ARC / 2), 0);
    line.push([ px + Math.cos(g) * STEP, py - Math.sin(g) * STEP, g - slope ]);
}
const body = new Set(m.parts.body.concat(m.parts.body_cap).flat().map(c => c[0])), reach = new Map();
for (const i of body) {
    let [x, y, z] = m.P[i];
    const s = Math.sign(x) || 1;
    let ax = Math.abs(x);
    if (y > 17 && ax > 3) {
        const thumb = z > THUMB && ax > 12 ? 1 : 0;
        z -= .9 * sm(ax, 3, 11);
        ax = ax > WRIST ? WRIST + .35 + (ax - WRIST) * .93 : ax + .35 * sm(ax, 6, WRIST);
        y += .06 * sm(ax, 10, 12);
        const roll = -5 * Math.PI / 180 * sm(ax, 10.6, 11.9), dy = y - 21.67, dz = z + 1.45;
        y = 21.67 + dy * Math.cos(roll) + dz * Math.sin(roll);
        z = -1.45 + dz * Math.cos(roll) - dy * Math.sin(roll);
        if (ax > 10)
            reach.set(i, [ +ax.toFixed(3), thumb ]);
        if (ax > START && !thumb) {
            const [cx, cy, g] = line[Math.min(line.length - 1, Math.round((ax - START) / STEP))], h = y - middle(ax);
            ax = cx + Math.sin(g) * h;
            y = cy + Math.cos(g) * h;
        }
    } else if (y < 13)
        ax -= .22 * (1 - sm(y, 3, 12));
    if (y > 21.8)
        z -= .9 * sm(y, 21.8, 24.3) * (1 - sm(ax, 1.9, 3.4));
    m.P[i] = [ s * ax, y, z ];
}
// uv of every hand vertex -> [distance along the arm before bending, 1 = thumb], used by weights.js
const hands = {};
for (const t of m.parts.body)
    for (const [p, u] of t)
        if (reach.has(p))
            hands[glbUv(m.U[u]).join()] = reach.get(p);
fs.writeFileSync(handsF, JSON.stringify(hands));
writeObj(out, m);
