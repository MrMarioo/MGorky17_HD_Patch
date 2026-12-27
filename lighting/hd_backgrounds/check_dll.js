// node check_dll.js patch.dll... - does the patch carry the current HD background shader (gdev_pshd.h)
const fs = require('fs'), path = require('path');
const text = fs.readFileSync(path.join(__dirname, '../gpu/gdev_pshd.h'), 'latin1');
const code = Buffer.from(text.slice(text.lastIndexOf('{')).match(/-?\d+/g).map(v => v & 255));
for (const f of process.argv.slice(2))
    console.log(fs.readFileSync(f).includes(code) ? 'ok ' : 'OLD', f);
