const cp = require('child_process');
const L = f =>
    cp.execFileSync('node', [ '../tools/dat_extract.js', f, '.', '.', 'list' ], {encoding : 'utf8', maxBuffer : 1e8})
        .split('\n')
        .filter(x => / \d+$/.test(x) && !/^plikow/.test(x));
const a = L(process.argv[2]), b = L(process.argv[3]);
console.log(a.length, b.length);
const m = new Map(a.map((x, i) => [x.replace(/ \d+$/, ''), [ x.match(/\d+$/)[0], i ]]));
let same = 0;
b.forEach((x, i) => {
    const k = x.replace(/ \d+$/, ''), s = x.match(/\d+$/)[0], o = m.get(k);
    if (!o)
        console.log('NOWY', x);
    else {
        if (o[1] !== i)
            console.log('kolejnosc', k, o[1], i);
        if (o[0] === s)
            same++;
        m.delete(k);
    }
});
console.log('ten sam rozmiar', same, 'brak w nowym', [...m.keys() ]);
