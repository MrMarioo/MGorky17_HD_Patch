// node lamp_maps.js [level ...] - draws the lamps of each level on its original background into lamp_maps\
const fs = require('fs'), {execFile} = require('child_process'),
      run = (f, a, env) => new Promise((ok, no) => execFile(f, a, {cwd : __dirname, env : {...process.env, ...env}},
                                           (e, o, s) => e ? no(e.message + s) : ok(o)));
const all =
          [...fs.readFileSync(__dirname + '/level2.js', 'utf8').matchAll(/^\s+'(01__\w+)'\s*:\s*\{/gm) ].map(m => m[1]),
      want = process.argv.slice(2).length ? process.argv.slice(2) : all, O = __dirname + '\\lamp_maps';
fs.mkdirSync(O, {recursive : true});

async function draw(n) {
    const s = n.replace('01__port_', ''), j = `${O}\\${s}.json`, d = `${O}\\${s}_opis.json`, p = `${O}\\${s}.png`;
    for (let t = 0;; t++)
        try {
            await run('node', [ 'level2.js', n ], {RYSUJ : j, KONTUR : '1'});
            break;
        } catch (e) {
            if (t > 1)
                throw e;
        }
    const L = JSON.parse(fs.readFileSync(j, 'utf8'));
    fs.writeFileSync(d, JSON.stringify({
        tytul : `${n}: punkty świateł`,
        lampy :
            L.l.map(l => `${l.n}: moc ${+ l.m.toFixed(2)}, zasięg ${Math.round(l.r)}, wysokość nad ziemią ${l.wys}`),
        legenda :
            `Linia pełna = jasny środek, przerywana = dokąd światło widać (8% najjaśniejszego miejsca). Jasność poza światłem: ${
                L.otocz}`
    }));
    await run('powershell', [
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'lamps_drawing.ps1', '-lampy', j, '-opis', d, '-klatki',
        `${__dirname}\\..\\tlo_${s}\\o.png`, '-out', p
    ]);
    fs.unlinkSync(j);
    fs.unlinkSync(d);
    console.log(p, L.l.length, 'lamp');
}

(async () => {
    const q = [...want ];
    await Promise.all([ 0, 1, 2 ].map(async () => {
        while (q.length) {
            const n = q.shift();
            try {
                await draw(n);
            } catch (e) {
                console.log('ERROR', n, String(e).slice(0, 400));
                process.exitCode = 1;
            }
        }
    }));
})();
