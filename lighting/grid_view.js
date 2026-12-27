// node grid_view.js LEVEL OUT.png [scale]: battle grid on the background, coloured by the floor error of the fitted depth map (green 0, red > 0.3 field above, blue below), actors, coordinates every 160 px
const fs = require('fs'), O = require('./overview.js'), F = require('./fit_floor.js');
const n = process.argv[2], L = O.level(n), f = F.fit(L), e = f.err(...(process.env.CFG ? f.cfg : f.fit)), p = [],
      t = [];
f.P.forEach((q, i) => {
    const v = Math.max(-1, Math.min(1, e[i] / .3)), h = x => ('0' + Math.round(255 * x).toString(16)).slice(-2);
    p.push([ q.x, q.y, '#' + h(Math.max(0, v)) + h(1 - Math.abs(v)) + h(Math.max(0, -v)), 2 ]);
});
for (const a of L.actors) {
    const q = L.K.proj(L.field(a.c, a.r));
    p.push([ q[0], q[1], '#ffff00', 5 ]);
    t.push([ q[0] + 6, q[1] - 8, a.n.replace(/^\d\d.._/, '') ]);
}
for (let x = 0; x < L.q.w; x += 160)
    for (let y = 0; y < L.q.h; y += 160) {
        p.push([ x, y, '#ffffff', 2 ]);
        t.push([ x + 2, y + 1, x + ',' + y ]);
    }
const j = process.argv[3] + '.json';
fs.writeFileSync(j, JSON.stringify({bg : __dirname + '/levels/' + n + '/o.png', p, t}));
require('child_process').execFileSync('powershell', [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', __dirname + '/grid_view.ps1', '-in', j, '-out',
    process.argv[3], '-scale', process.argv[4] || '1'
]);
fs.unlinkSync(j);
