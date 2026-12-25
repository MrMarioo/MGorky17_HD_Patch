// node variants.js REPEATS out.json - runs every variant of test.exe interleaved, prints min of minima and median of medians [ms]
// BG: 0 WAIT, 1 +WRITEONLY (game), 2 colour fill +WRITEONLY (mod today), 3 +DISCARDCONTENTS, 4 fill+WAIT, 5 sysmem Blt, 6 sysmem BltFast, 7 texture all rows, 8 texture changed rows, 9 Clear2 +WRITEONLY, 10 video memory surface (as 0x54B0B0) Blt
// UI: 0 WAIT (game), 1 +WRITEONLY, 2 +DISCARDCONTENTS, 3 +NOOVERWRITE, 4 rect 0,200..640,480, 5 sysmem key Blt, 6 sysmem key BltFast, 7 texture all rows, 8 texture changed rows
// Z: 0 none, 1 WRITEONLY (game), 2 WAIT, 3 +DISCARDCONTENTS, 4 sysmem Z + Blt, 5 second video Z locked on change + Blt, 6 same + BltFast, 7 second video Z locked every frame + Blt
const cp = require('child_process'), fs = require('fs'), path = require('path');
const R = +process.argv[2] || 3;
const L = [];
for (const load of [0, 120]) {
    for (let b = 0; b < 10; b++)
        L.push([ b, 0, 5, load, 1 ]);
    for (let u = 1; u < 9; u++)
        L.push([ 1, u, 5, load, 1 ]);
    for (const z of [0, 1, 2, 3, 4, 6, 7])
        L.push([ 1, 0, z, load, 1 ]);
    L.push([ 2, 0, 1, load, 1 ], [ 2, 0, 1, load, 0 ], [ 2, 8, 1, load, 1 ], [ 7, 8, 1, load, 1 ], [ 2, 0, 5, load, 1 ],
        [ 1, 8, 5, load, 1 ], [ 7, 8, 5, load, 1 ], [ 8, 8, 5, load, 0 ], [ 7, 7, 7, load, 1 ]);
}
const C = [ '' ];
for (const [k, s] of [[ 'FastVideoMemoryAccess', 'fvma' ], [ 'PrimarySurfaceBatchedUpdate', 'psbu' ]]) {
    const d = path.join(__dirname, 'k_' + s);
    fs.mkdirSync(d, {recursive : true});
    for (const f of ['DDraw.dll', 'D3DImm.dll', 'test.exe', 'bg.raw', 'panel.raw', 'item.raw'])
        fs.copyFileSync(path.join(__dirname, f), path.join(d, f));
    const t = fs.readFileSync(path.join(__dirname, 'dgVoodoo.conf'), 'latin1'),
          n = t.replace(new RegExp('^(' + k + '\\s*=\\s*)false', 'm'), '$1true');
    if (n === t)
        throw Error(k);
    fs.writeFileSync(path.join(d, 'dgVoodoo.conf'), n, 'latin1');
    for (const l of [0, 120])
        L.push([ 2, 0, 1, l, 1, 'k_' + s ]);
}
const S = {};
for (let r = 0; r < R; r++)
    for (const v of L) {
        const o = cp.spawnSync(path.join(__dirname, v[5] || '', 'test.exe'), [...v.slice(0, 5), 260 ].map(String),
                        {cwd : path.join(__dirname, v[5] || ''), timeout : 50000, encoding : 'latin1'})
                      .stdout ||
                  '';
        const m = o.match(/WYNIK.*/);
        if (!m) {
            console.log('brak', v.join(), o);
            continue;
        }
        const q = S[v.join()] ??= {v, a : {}, cnt : m[0].split('|').slice(1).join('|')};
        for (const x of m[0].split('|')[0].matchAll(/(\w+)=([\d.]+)(?:\/([\d.]+))?/g)) {
            if ([ 'bg', 'ui', 'z' ].includes(x[1]) && !x[3])
                continue;
            (q.a[x[1]] ??= []).push([ +x[2], +(x[3] || x[2]) ]);
        }
    }
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const out = [];
for (const k in S) {
    const q = S[k], o = {v : k};
    for (const n in q.a)
        o[n] = [ Math.min(...q.a[n].map(x => x[0])), med(q.a[n].map(x => x[1])) ];
    o.cnt = q.cnt;
    out.push(o);
    console.log(k.padEnd(18),
        [ 'z', 'tlo', '3d', 'ui', 'blt', 'klatka' ]
            .map(n => n + ' ' + o[n].map(x => x.toFixed(2)).join('/'))
            .join('  '),
        ' calosc', o.fps_ms[1].toFixed(2), ' rd',
        [...q.cnt.matchAll(/(\w+|3d) dr[\d.]+ rd([\d.]+)\(([\d.]+)\)/g) ]
            .map(x => x[1] + ':' + x[2] + '(' + x[3] + ')')
            .join(' '));
}
if (process.argv[3])
    fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
