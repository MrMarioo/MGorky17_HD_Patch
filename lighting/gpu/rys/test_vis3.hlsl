#include "draw.hlsl"

cbuffer Dbg : register(b2) {
    int4 dl;
};

float psDbg(float4 sp : SV_Position) : SV_Target {
    int2 g = int2(sp.xy);
    float z = GZ.Load(int3(g, 0));
    if (z > 1.5)
        return 2;
    float3 n = normalize(GN.Load(int3(g, 0)).xyz * 2 - 1), P = world(sp.xy, z), dv = Lp[dl.x].xyz - P;
    float D = length(dv);
    return dot(n, dv) <= 0 ? 0 : shadow(dl.x, P, n, D);
}
