// The source files of winmm.dll and the game addresses written in them. Used by address_map.js and translate_addresses.js.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..').replace(/\\/g, '/') + '/';
const FIRST = 0x401000, LAST = 0x640000;

// g17mod.c and everything it includes with quotes, as paths from the main folder
function sources() {
    const found = [], open = [ 'src/g17mod.c' ];
    while (open.length) {
        const f = open.pop();
        if (found.includes(f) || !fs.existsSync(ROOT + f))
            continue;
        found.push(f);
        for (const m of fs.readFileSync(ROOT + f, 'latin1').matchAll(/^\s*#\s*include\s+"([^"]+)"/gm))
            open.push(path.posix.normalize(path.posix.dirname(f) + '/' + m[1]));
    }
    return found.sort();
}

const TOKEN = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b0x[0-9A-Fa-f]+\b/g;
const BYTES = /^0x[0-9A-Fa-f]{1,2}$/;

// Calls back for every address outside comments and strings: a plain literal, or four bytes of a machine code array.
// The callback returns the new address or undefined.
function replaceAddresses(text, callback) {
    const tokens = [];
    for (const m of text.matchAll(TOKEN))
        if (/^0x/.test(m[0]))
            tokens.push({at : m.index, end : m.index + m[0].length, s : m[0]});
    const edits = [];
    for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i], v = parseInt(t.s, 16);
        if (t.s.length === 8 && v >= FIRST && v < LAST) {
            const to = callback(v, t.at, false);
            if (to !== undefined)
                edits.push([ t.at, t.end, '0x' + to.toString(16).toUpperCase() ]);
        }
        const b = tokens.slice(i, i + 4);
        if (b.length < 4 || !b.every(x => BYTES.test(x.s)) ||
            !b.every((x, k) => !k || /^,\s*$/.test(text.slice(b[k - 1].end, x.at))))
            continue;
        const a = b.reduce((s, x, k) => s + parseInt(x.s, 16) * 2 ** (8 * k), 0);
        if (a < FIRST || a >= LAST)
            continue;
        const to = callback(a, t.at, true);
        if (to !== undefined)
            b.forEach((x, k) => edits.push(
                          [ x.at, x.end, '0x' + (to >>> 8 * k & 255).toString(16).toUpperCase().padStart(2, '0') ]));
        i += 3;
    }
    let out = '', at = 0;
    for (const [from, to, s] of edits.sort((x, y) => x[0] - y[0])) {
        if (from < at)
            throw new Error('overlapping addresses at ' + from);
        out += text.slice(at, from) + s;
        at = to;
    }
    return out + text.slice(at);
}

module.exports = {
    ROOT,
    sources,
    replaceAddresses
};
