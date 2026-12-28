// node translate_addresses.js VERSION FOLDER: writes the source of winmm.dll for another build of gorky17.exe into FOLDER.
// src\versions\VERSION_map.txt comes from address_map.js, src\versions\VERSION.txt has the rest by hand: "define NAME value" for
// game_version.h and "POLISH OTHER" address pairs. An address missing in both stops the build.
const fs = require('fs'), path = require('path');
const {ROOT, sources, replaceAddresses} = require('./patch_sources.js');
const [version, out] = process.argv.slice(2);
const map = new Map(), defines = new Map(), missing = [];

for (const f of [version + '_map', version])
    for (const line of fs.readFileSync(`${ROOT}src/versions/${f}.txt`, 'latin1').split(/\r?\n/)) {
        const w = line.split(' ');
        if (w[0] === 'stamp')
            defines.set('GV_STAMP', '0x' + w[2]);
        else if (w[0] === 'define')
            defines.set(w[1], w.slice(2).join(' '));
        else if (/^[0-9A-F]{6} [0-9A-F]{6}$/.test(line))
            map.set(parseInt(w[0], 16), parseInt(w[1], 16));
        else if (line && line[0] !== '#')
            throw new Error(`${f}.txt: ${line}`);
    }

fs.rmSync(out, {recursive : true, force : true});
for (const f of sources()) {
    let text = fs.readFileSync(ROOT + f, 'latin1');
    if (f === 'src/game_version.h')
        for (const [name, value] of defines) {
            const line = new RegExp(`^(#define ${name} )("[^"]*"|\\S+)`, 'm');
            if (!line.test(text))
                throw new Error('game_version.h has no ' + name);
            text = text.replace(line, (all, start) => start + value);
        }
    else
        text = replaceAddresses(text, (a, at) => {
            if (!map.has(a))
                missing.push(`${f}:${text.slice(0, at).split('\n').length} ${a.toString(16).toUpperCase()}`);
            return map.get(a);
        });
    fs.mkdirSync(path.dirname(path.join(out, f)), {recursive : true});
    fs.writeFileSync(path.join(out, f), text, 'latin1');
}
if (missing.length) {
    fs.rmSync(out, {recursive : true, force : true});
    console.log(`No address for ${version}:\n${missing.join('\n')}`);
    process.exit(1);
}
fs.copyFileSync(ROOT + 'src/winmm.def', path.join(out, 'src/winmm.def'));
