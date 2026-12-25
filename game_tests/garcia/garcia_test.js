const fs = require('fs'), G = 'D:/Steam/steamapps/common/Gorky 17/', M = G + 'mod/dat/common/other.dat',
      O = G + 'dat/common/other.dat', N = 'classes\\wp_garciashort.ss';
const znajdz = (f) => {
    const fd = fs.openSync(f, 'r'), h = Buffer.alloc(4);
    fs.readSync(fd, h, 0, 4, 0);
    const n = h.readUInt32LE(0), t = Buffer.alloc(n * 128);
    fs.readSync(fd, t, 0, t.length, 32);
    const R = [];
    for (let i = 0; i < n; i++) {
        const r = t.subarray(i * 128, i * 128 + 128);
        if (r.toString('latin1', 16).split('\0')[0].toLowerCase() === N)
            R.push([ r.readUInt32LE(0), r.readUInt32LE(4) ]);
    }
    if (R.length !== 1)
        throw Error(f + ': wpisow ' + R.length);
    const b = Buffer.alloc(R[0][1]);
    fs.readSync(fd, b, 0, b.length, R[0][0]);
    fs.closeSync(fd);
    return {o : R[0][0], b};
};
const org = znajdz(O), mod = znajdz(M);
const T =
    'nameID=67;\r\nfuncID=3;\r\nlongAttack=1;\r\nattackEffectDelay=10;\r\nsecondaryWeapon=1;\r\nclassType=102;\r\nmax_damage=30;\r\ntype=6;';
if (T.length > org.b.length)
    throw Error('za dlugie ' + T.length + ' > ' + org.b.length);
const nowy = Buffer.alloc(org.b.length, 0x20);
nowy.write(T, 0, 'latin1');
const stan = b => b.equals(org.b)  ? 'normalnie (wrecz i karabin)'
                  : b.equals(nowy) ? 'tylko strzela (test)'
                                   : 'NIEZNANA TRESC';
const c = process.argv[2] || 'stan';
if (c !== 'stan') {
    if (org.b.length !== mod.b.length || stan(mod.b) === 'NIEZNANA TRESC')
        throw Error('paczka inna niz oczekiwana, nic nie zmieniam');
    const w = c === 'strzela' ? nowy : c === 'normalnie' ? org.b : null;
    if (!w)
        throw Error('strzela|normalnie|stan');
    const fd = fs.openSync(M, 'r+');
    fs.writeSync(fd, w, 0, w.length, mod.o);
    fs.closeSync(fd);
}
console.log('Garcia:', stan(znajdz(M).b), '| rozmiar', org.b.length, 'tekst', T.length);
