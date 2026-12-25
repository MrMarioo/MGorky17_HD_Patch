#include "../postac/character.hlsl"

cbuffer Dbg : register(b2) {
    int4 dl;
};

float psDbg(float4 sp : SV_Position) : SV_Target {
    int2 g = int2(sp.xy);
    float z = GZ.Load(int3(g, 0));
    if (GN.Load(int3(g, 0)).w <= 0 || z < -1e8)
        return 2;
    float3 n = normalize(GN.Load(int3(g, 0)).xyz * 2 - 1), P = unproj((sp.xy - go.xy) / gs.z - mis.yz + scr.xy, z),
           dv = Lp[dl.x].xyz - P;
    return dot(n, dv) <= 0 ? 0 : charVis(dl.x, P, n);
}
