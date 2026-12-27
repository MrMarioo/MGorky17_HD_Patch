// Broken lamps: strength of a lamp at a given time, 0 to 1. The same time and lamp always give the same value.
#pragma once

enum { FL_STEADY, FL_FAULTY, FL_DYING };

static float fl_rnd(unsigned lamp, unsigned slot, unsigned k) {
    unsigned h = lamp * 374761393u + slot * 668265263u + k * 2246822519u + 974711u;
    h = (h ^ (h >> 13)) * 1274126177u;
    h ^= h >> 16;
    return (h & 0xFFFF) / 65536.f;
}

// One change that starts at a, lasts len and has soft ends, in seconds.
static float fl_pulse(float t, float a, float len, float in, float out) {
    float x = t - a;
    if (x <= 0 || x >= len + out)
        return 0;
    if (x < in)
        return x / in;
    return x < len ? 1 : 1 - (x - len) / out;
}

// Changes of one series start at least 0.4 s apart: large areas must never flash more than three times a second.
static float fl_strength(int mode, unsigned lamp, unsigned ms) {
    if (mode != FL_FAULTY && mode != FL_DYING)
        return 1;
    unsigned span = mode == FL_FAULTY ? 7000 : 5000, at = ms + (unsigned)(fl_rnd(lamp, 0, 9) * span), slot = at / span;
    float t = (at % span) * .001f, start = .3f + fl_rnd(lamp, slot, 1) * (span * .001f - 3.2f), v = 0;
    if (mode == FL_FAULTY) {
        int n = 1 + (int)(fl_rnd(lamp, slot, 2) * 3);
        for (int i = 0; i < n; i++) {
            float len = .05f + .10f * fl_rnd(lamp, slot, 10 + i), deep = .5f + .4f * fl_rnd(lamp, slot, 20 + i);
            if (i == n - 1 && fl_rnd(lamp, slot, 3) < .25f) {
                len = .7f + .6f * fl_rnd(lamp, slot, 4);
                deep = .93f;
            }
            v = max(v, deep * fl_pulse(t, start + i * (.4f + .15f * fl_rnd(lamp, slot, 30)), len, .03f, .09f));
        }
        return 1 - v;
    }
    float low = .28f + .05f * (float)sin(ms * .0011 + lamp * 2.1), len = .5f + 1.1f * fl_rnd(lamp, slot, 2);
    v = fl_pulse(t, start, len, .12f, .35f) - .55f * fl_pulse(t, start + len * .45f, .05f, .03f, .08f);
    return low + (.9f - low) * max(v, 0);
}
