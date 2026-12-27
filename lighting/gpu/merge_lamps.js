// node merge_lamps.js [skipped levels...]: writes the lamps of lamp_work/<level>/lamps.json into level_lamps.js, places and options stay.
const fs = require('fs'), F = __dirname + '/level_lamps.js', skip = process.argv.slice(2);
const text = fs.readFileSync(F, 'utf8'), src = text.replace(/\r\n/g, '\n'),
      from = src.search(/^(const \w+ = \[|add\()/m), to = src.indexOf('// LAMPS=file.json');
const old = [];
new Function('add', 'col', src.slice(from, to))((...a) => old.push(a), {});
const val = v => Array.isArray(v) ? `[ ${v.map(val).join(', ')} ]`
                 : typeof v === 'string' ? `'${v.replace(/'/g, "\\'")}'`
                                         : String(v);
const obj = o =>
    `{${Object.entries(o).filter(([ k ]) => k !== 'why').map(([ k, v ]) => `${k} : ${val(v)}`).join(', ')}}`;
let out = '// clang-format off\n', taken = 0;
for (const [name, kind, list, o] of old) {
    const f = `${__dirname}/lamp_work/${name}/lamps.json`, use = !skip.includes(name) && fs.existsSync(f);
    const l = use ? JSON.parse(fs.readFileSync(f, 'utf8')).lamps : list;
    taken += use;
    out += `add(${val(name)}, '${kind}', [\n${l.map(x => '    ' + obj(x)).join(',\n')}\n]${o ? `, ${obj(o)}` : ''});\n`;
}
const all = src.slice(0, from).replace('// clang-format off\n', '') + out + '// clang-format on\n' + src.slice(to);
fs.writeFileSync(F, text.includes('\r\n') ? all.replace(/\n/g, '\r\n') : all);
console.log(`levels ${old.length}, new lamps on ${taken}`);
