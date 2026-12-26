// Shared OBJ helpers: a mesh is {P: positions, U: uvs, F: triangles of [position, uv]}, several of them in one file are separated by "o name".
const fs = require('fs');

function readObj(f) {
    const P = [], U = [], parts = {};
    let F = parts.body = [];
    for (const l of fs.readFileSync(f, 'latin1').split('\n')) {
        if (l.startsWith('v '))
            P.push(l.split(' ').slice(1, 4).map(Number));
        else if (l.startsWith('vt '))
            U.push(l.split(' ').slice(1, 3).map(Number));
        else if (l.startsWith('o '))
            F = parts[l.slice(2).trim()] = [];
        else if (l.startsWith('f '))
            F.push(l.trim().split(/\s+/).slice(1, 4).map(s => s.split('/').slice(0, 2).map(x => x - 1)));
    }
    return {P, U, parts};
}

function writeObj(f, {P, U, parts}) {
    const L = P.map(p => 'v ' + p.map(x => x.toFixed(6)).join(' '));
    for (const u of U)
        L.push('vt ' + u.map(x => x.toFixed(6)).join(' '));
    for (const [n, F] of Object.entries(parts)) {
        L.push('o ' + n);
        for (const t of F)
            L.push('f ' + t.map(c => c.map(x => x + 1).join('/')).join(' '));
    }
    fs.writeFileSync(f, L.join('\n') + '\n');
}

// Joins equal positions, drops triangles that collapse.
function weld(m) {
    const id = new Map(), P = [], to = m.P.map(p => {
        const k = p.map(x => x.toFixed(6)).join();
        if (!id.has(k)) {
            id.set(k, P.length);
            P.push(p);
        }
        return id.get(k);
    });
    const parts = {};
    for (const [n, F] of Object.entries(m.parts))
        parts[n] = F.map(t => t.map(([ p, u ]) => [to[p], u])).filter(([ a, b,
            c ]) => a[0] !== b[0] && b[0] !== c[0] && a[0] !== c[0]);
    return {P, U : m.U, parts};
}

const edge = (a, b) => a < b ? a + '_' + b : b + '_' + a;

// Edges used by one triangle only and edges used by more than two.
function defects(F) {
    const n = new Map();
    for (const t of F)
        for (let k = 0; k < 3; k++) {
            const e = edge(t[k][0], t[(k + 1) % 3][0]);
            n.set(e, (n.get(e) || 0) + 1);
        }
    let open = 0, multi = 0;
    for (const c of n.values()) {
        open += c === 1;
        multi += c > 2;
    }
    return {open, multi};
}

// Label of the edge-connected piece for every triangle.
function components(F) {
    const up = F.map((_, i) => i), top = i => {
        while (up[i] !== i)
            i = up[i] = up[up[i]];
        return i;
    };
    const on = new Map();
    F.forEach((t, i) => {
        for (let k = 0; k < 3; k++) {
            const e = edge(t[k][0], t[(k + 1) % 3][0]);
            if (on.has(e))
                up[top(i)] = top(on.get(e));
            else
                on.set(e, i);
        }
    });
    return F.map((_, i) => top(i));
}

// OBJ uv as it ends up in the GLB and MSH files, usable as a key.
const glbUv = ([ u, v ]) => [Math.fround(+u.toFixed(6)), Math.fround(1 - +v.toFixed(6))];

// One vertex per position and uv pair: arrays for the simplifier.
function flatten(m, F) {
    const id = new Map(), P = [], T = [], I = [];
    for (const t of F)
        for (const [p, u] of t) {
            const uv = glbUv(m.U[u]), k = p + '_' + uv.join();
            if (!id.has(k)) {
                id.set(k, id.size);
                P.push(...m.P[p]);
                T.push(...uv);
            }
            I.push(id.get(k));
        }
    return {P : Float32Array.from(P), T : Float32Array.from(T), I : Uint32Array.from(I)};
}

module.exports = {
    readObj,
    writeObj,
    weld,
    edge,
    defects,
    components,
    glbUv,
    flatten
};
