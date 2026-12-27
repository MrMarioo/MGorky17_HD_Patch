// node room_cameras.js: takes the scroll out of the cameras in rooms\cameras.json, using the probe files they were read from
const fs = require('fs'), Zb = require('./zbf.js');
const FILE = __dirname + '/rooms/cameras.json', PROBES = __dirname + '/../game_tests/game_copy/mod/';
const cams = JSON.parse(fs.readFileSync(FILE));
for (const [n, cam] of Object.entries(cams)) {
    const t = fs.readFileSync(`${PROBES}probe_${n}.txt`, 'latin1'),
          read = k => t.match(new RegExp(`^${k} (.*)$`, 'm'))[1].trim().split(/\s+/).map(Number);
    const M = read('M'), T = read('T'), scroll = read('scroll'), {w, h} = Zb.load(`${__dirname}/rooms/${n}/${n}.zbf`);
    // The game puts the scroll into the matrix as a shift of the picture centre, camera_lev.js expects the centre of the background.
    const sx = (w / 2 - 320 - scroll[0]) / 320, sy = (h / 2 - 240 - scroll[1]) / 240;
    for (let i = 0; i < 3; i++) {
        M[i] += sx * M[6 + i];
        M[3 + i] -= sy * M[6 + i];
    }
    T[0] += sx * T[2];
    T[1] -= sy * T[2];
    cam.M = M.map(v => +v.toPrecision(9));
    cam.T = T.map(v => +v.toPrecision(9));
}
fs.writeFileSync(FILE, JSON.stringify(cams, null, 1));
