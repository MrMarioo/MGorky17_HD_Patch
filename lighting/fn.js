// node fn.js from to - prints a slice of asm/g.asm
const [a, b] = process.argv.slice(2).map(x => parseInt(x, 16));
for (const l of require('fs').readFileSync(__dirname + '/asm/g.asm', 'utf8').split('\n')) {
    const m = l.match(/^\s+([0-9a-f]+):\t(.*)/);
    if (!m)
        continue;
    const v = parseInt(m[1], 16);
    if (v >= a && v < b && !/^nop/.test(m[2]))
        console.log(m[1] + ' ' + m[2].replace(/\s+/g, ' '));
}
