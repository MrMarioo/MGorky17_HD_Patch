// Mesh buffer M: 8-uint header (slots, off verts, off influences, off ranges, off adjacency, off faces, off rest normals, faces), then the sections.
// Output O: 24 bytes per slot, position then normal.
ByteAddressBuffer M : register(t0);
ByteAddressBuffer B : register(t1);
RWByteAddressBuffer O : register(u0);

cbuffer C : register(b0) {
    uint bone, outp, nslot, pad;
};

float3 xf(uint b, float3 p, float t) {
    uint a = bone + b * 48;
    float3 r0 = asfloat(B.Load3(a)), r1 = asfloat(B.Load3(a + 12)), r2 = asfloat(B.Load3(a + 24)),
           r3 = asfloat(B.Load3(a + 36));
    return r0 * p.x + r1 * p.y + r2 * p.z + r3 * t;
}

float3 blend(uint2 r, float w0, float3 p, float t) {
    float3 s = p * w0;
    uint oi = M.Load(8);
    for (uint i = r.x; i < r.y; i++) {
        uint2 e = M.Load2(oi + i * 8);
        s += xf(e.x, p, t) * asfloat(e.y);
    }
    return s;
}

[numthreads(64, 1, 1)] void pos(uint id
                                : SV_DispatchThreadID) {
    if (id >= nslot)
        return;
    uint a = M.Load(4) + id * 24;
    float4 v = asfloat(M.Load4(a));
    O.Store3(outp + id * 24, asuint(blend(M.Load2(a + 16), v.w, v.xyz, 1)));
} float3 P(uint i) {
    return asfloat(O.Load3(outp + i * 24));
}

// Same normals as 0x4C67F0: unit face normals of the skinned faces, summed per welded vertex, normalised and negated.
[numthreads(64, 1, 1)] void nrm(uint id
                                : SV_DispatchThreadID) {
    if (id >= nslot)
        return;
    uint4 h = M.Load4(8);
    uint of = M.Load(20);
    uint2 r = M.Load2(h.y + id * 4);
    float3 s = 0;
    for (uint i = r.x; i < r.y; i++) {
        uint3 f = M.Load3(of + M.Load(h.z + i * 4) * 12);
        float3 b = P(f.y), n = cross(P(f.x) - b, P(f.z) - b);
        float l = dot(n, n);
        if (l > 0)
            s += n / sqrt(l);
    }
    float q = dot(s, s);
    O.Store3(outp + id * 24 + 12, asuint(q > 0 ? s * (-1 / sqrt(q)) : float3(0, 0, 1)));
}[numthreads(64, 1, 1)] void nrm_cheap(uint id
                                       : SV_DispatchThreadID) {
    if (id >= nslot)
        return;
    uint a = M.Load(4) + id * 24;
    float3 n = asfloat(M.Load3(M.Load(24) + id * 12)), s = blend(M.Load2(a + 16), asfloat(M.Load(a + 12)), n, 0);
    float q = dot(s, s);
    O.Store3(outp + id * 24 + 12, asuint(q > 0 ? s / sqrt(q) : float3(0, 0, 1)));
}
