# Every sound effect + ambience bed of the Able and Baker short as a cue list timed to the
# narration (timeline.py / words.json), rendered into one stereo SFX stem.
# Levels follow the user's standard mix: each EVENT has a "naive" level (LU relative
# to the voice stem, measured as the event's max momentary loudness) and is placed
# SFX_DB = -6 dB under it; ambience BEDS (integrated loudness) are not reduced.
# All sound is original: synthesized in numpy/scipy by sfx_gen.py / instruments.py.
import math
import numpy as np
from dsp import (SR, ns, tt, rng, dbg, lp, hp, bp, peq, shelf, pan, st, place, fades, widen, make_ir, convolve_st,
                 momentary_max, integrated, colored, smooth_noise, modal)
import sfx_gen as G
import timeline as T

N = ns(T.DUR)
SFX_DB = -6.0


class Cue:
    def __init__(self, t, name, desc, gen, naive, kind="event", p=0.0, extra=0.0, lpf=None, send=0.12, group=None, cut=None):
        self.t, self.name, self.desc, self.gen, self.naive = t, name, desc, gen, naive
        self.kind, self.p, self.extra, self.lpf, self.send, self.cut = kind, p, extra, lpf, send, cut
        self.group = group or name
        self.applied = naive + (SFX_DB if kind == "event" else 0.0) + extra
        self.measured = None


def _cut(gen, dur, fin, fout):
    def g():
        x, a = gen()
        return fades(x, fin, fout), a
    return g


def _env(gen, dur, fin, fout):
    return _cut(gen, dur, fin, fout)


def _pad(x, dur):
    """pad (or trim) a mono clip to exactly dur seconds so `+` never broadcasts wrong"""
    n = ns(dur)
    x = np.asarray(x, float)
    if len(x) >= n:
        return x[:n]
    return np.pad(x, (0, n - len(x)))


def _breweryair(dur, r):
    """Horse Shoe Brewery yard day air: fermenting vats bubbling, breeze, birds (hook-setting)."""
    n = ns(dur)
    x = G.water_bed(dur, r, close=0.7, slosh_rate=0.6) * 0.8
    x += G.breeze(dur, r, 0.9, 0.15, 850) * 0.5  # breeze is already stereo
    x += pan(G.bird_chirps(dur, r, 0.4, "sparrow") * 0.07, 0.5)
    x += pan(G.bird_chirps(dur, r, 0.25, "sparrow") * 0.05, -0.6)
    return x


def _burst_rumble(dur, r):
    """the vat bursting: deep modal rumble that swells, plus grinding rattle."""
    n = ns(dur)
    t = np.arange(n) / SR
    rum = modal(dur, [(38, 1.0, 0.5), (55, 0.8, 0.4), (82, 0.5, 0.25), (120, 0.3, 0.15)], r) * 1.1
    grind = lp(colored(n, r, 1.2), 320, 1) * (0.5 + 0.5 * smooth_noise(n, r, 0.9))
    ratt = G.rattle(dur, r, density=38, heavy=True) * 0.5
    env = np.interp(t, [0, dur * 0.35, dur], [0.4, 1.0, 0.75])
    return st(rum) * env[None, :] + st(grind) * env[None, :] * 0.8 + pan(ratt, 0.0) * env


def _thud(r, big=1.0):
    """soft earth-cave thud: low modal thump + dirt rustle"""
    y = modal(0.4, [(70, 1.0, 0.12), (140, 0.6, 0.07), (260, 0.3, 0.04)], r) * big
    y += bp(r.standard_normal(ns(0.4)), 500, 2500, 1) * np.exp(-tt(0.4) / 0.06) * 0.3 * big
    return y


def _crash(r):
    """the vat bursts: deep boom + big splash + grinding earth"""
    y = G.splash_big(r) * 0.9
    boom = modal(1.6, [(42, 1.0, 0.5), (84, 0.6, 0.32), (168, 0.3, 0.16)], r)
    y = np.pad(y, (0, max(0, ns(1.6) - len(y))))[: ns(1.6)] + boom
    y += G.whoosh(1.6, r, 0.5, 120, 800, 1.0, 0.4, 0.1)
    return y


def _murmur(dur, r, voices, early=False):
    n = ns(dur)
    out = np.zeros((2, n))
    for v in range(voices):
        kind = r.uniform()
        base, scale = ((r.uniform(95, 140), r.uniform(0.95, 1.05)) if kind < 0.45 else
                       (r.uniform(175, 235), r.uniform(1.12, 1.2)) if kind < 0.85 else (r.uniform(260, 330), r.uniform(1.25, 1.35)))
        y = G.babble(dur, r, base, scale, r.uniform(3.6, 4.8), r.uniform(0.55, 0.8), fmax=3400)
        y = lp(y, r.uniform(2200, 3600), 1) * r.uniform(0.3, 1.0)
        out += pan(y, r.uniform(-0.85, 0.85))
    if early:
        for k in range(4):
            h = G.hurrah(r, r.uniform(110, 230), r.uniform(1.0, 1.18))
            place(out, pan(lp(h, 3000, 1) * 0.5, r.uniform(-0.8, 0.8)), r.uniform(0.2, 1.6))
    return fades(out, 0.25, 0.8)


def _groans(r, parts):
    out = np.zeros((2, ns(0.9)))
    for tm, kd, g in parts:
        o = G.oof(r, kd, base=r.uniform(90, 125), scale=r.uniform(0.95, 1.05))
        place(out, pan(o * g, r.uniform(-0.6, 0.6)), tm)
    return out


def _balloon_blow(dur, r):
    """blowing up a balloon: breathy filtered noise swelling as the balloon grows"""
    n = ns(dur)
    t = np.arange(n) / SR
    breath = bp(colored(n, r, 1.0), 900, 1800, 1) * (0.35 + 0.65 * (t / dur))
    stretch = G.creak(dur, r, 60, 140, G.CHAIN, [(0, 0), (0.5, 0.7), (1, 1.0)], 0.2, 0.05) * 0.4
    return st(breath * 0.9) + st(stretch)


def _balloon_pop(r):
    """the balloon pops: sharp crack + low thump"""
    y = G.wood_crack(r) * 1.0
    y = np.pad(y, (0, max(0, ns(0.5) - len(y))))[: ns(0.5)]
    y += modal(0.5, [(90, 1.0, 0.12), (180, 0.5, 0.07)], r) * 0.8
    return y


def cues():
    C = []
    R = rng(1959)
    rr = lambda: rng(int(R.integers(1 << 30)))
    add = C.append
    # ambience beds (not reduced by -6 dB event rule)
    add(Cue(0.0, "amb_pad", "Cape air: sea breeze, gulls, water (hook-setting-intro)",
            _cut(lambda: (_breweryair(T.SENT[5], rng(1)), 0.0), T.SENT[5], 0.4, 0.5), -29, "bed", send=0.0))
    add(Cue(T.SENT[5], "amb_quiet", "quiet held breath (earlier deaths, respectful)",
            _env(lambda: (_burst_rumble(T.SENT[6] - T.SENT[5], rng(41)) * 0.35, 0.0), T.SENT[6] - T.SENT[5], 0.2, 0.6),
            -24, "bed", send=0.0))
    add(Cue(T.SENT[7], "amb_space", "soft cabin hum bed (weightless)",
            _env(lambda: (_burst_rumble(T.SENT[10] - T.SENT[7], rng(43)) * 0.5, 0.0), T.SENT[10] - T.SENT[7], 0.3, 0.5),
            -22, "bed", send=0.0))
    add(Cue(T.LUCKILY, "amb_sea", "Atlantic recovery air (splashdown to callback)",
            _cut(lambda: (_breweryair(T.DUR - T.LUCKILY, rng(52)), 0.0), T.DUR - T.LUCKILY, 0.5, 0.05), -30, "bed", send=0.0))
    # events (SFX -6 dB standard)
    add(Cue(T.ALIVE, "alive_chime", "came back alive: bright clink",
            lambda: (_pad(G.clink(rng(71), 1900, 0.4) * 0.9, 0.6), 0.0), -9, send=0.25))
    add(Cue(T.HOOK_END, "crew_murmur", "launch crew murmur at Cape Canaveral",
            lambda: (_murmur(5.0, rng(21), 14, early=False), 0.0), -11, lpf=3600, send=0.35))
    add(Cue(T.ABLE, "able_clink", "Able introduced: cage clink",
            lambda: (_pad(G.clink(rng(22), 900, 0.3) * 0.8, 0.5), 0.0), -10, p=-0.3, send=0.2))
    add(Cue(T.BAKER, "baker_clink", "Baker introduced: higher clink",
            lambda: (_pad(G.clink(rng(23), 1500, 0.3) * 0.8, 0.5), 0.0), -10, p=0.3, send=0.2))
    add(Cue(T.CAPSULE, "sensor_beeps", "capsule sensors: soft monitor clinks",
            lambda: (_pad(G.clink(rng(24), 2100, 0.2) * 0.7, 0.4) + _pad(G.clink(rng(25), 1700, 0.2) * 0.5, 0.4), 0.0), -12, send=0.2))
    add(Cue(T.SURVIVAL, "memorial_bell", "survival was the test: distant soft bell",
            lambda: (_pad(G.clink(rng(26), 620, 0.8) * 0.8, 1.2), 0.0), -11, send=0.3))
    add(Cue(T.LAUNCH - 0.12, "launch_roar", "Jupiter roars upward: deep rumble + whoosh",
            lambda: (_burst_rumble(3.4, rng(31)) + st(G.whoosh(3.4, rng(32), 0.7, 90, 900, 1.0, 0.4, 0.2)), 0.0), -4, send=0.15))
    add(Cue(T.WEIGHTLESS, "weightless_chime", "weightless: floating chimes",
            lambda: (_pad(G.clink(rng(33), 2400, 0.5) * 0.7, 0.9) + _pad(G.clink(rng(34), 1800, 0.5) * 0.5, 0.9), 0.0), -11, send=0.3))
    add(Cue(T.BALL, "ball_whoosh", "ball over a giant hill: soft whoosh",
            lambda: (G.whoosh(1.8, rng(35), 0.5, 300, 1400, 0.9, 0.3, 0.12), 0.0), -9, send=0.15))
    add(Cue(T.SENT[10], "reentry_creak", "Earth pulls them back: capsule creak + rumble",
            lambda: (st(G.creak(2.6, rng(36), 50, 120, G.CHAIN, [(0, 0), (0.6, 1), (1, 0.5)], 0.25, 0.05) * 0.9)
                     + _burst_rumble(2.6, rng(37)) * 0.7, 0.0), -6, send=0.15))
    add(Cue(T.SPLASH - 0.15, "splashdown", "splashdown alive: big splash + cheer murmur",
            lambda: (_pad(G.splash_big(rng(38)) * 1.0, 2.2) + _pad(_thud(rng(39), 1.0), 2.2), 0.0), -5, send=0.2))
    add(Cue(T.SPLASH + 0.7, "crew_cheer", "Navy crew relief murmur",
            lambda: (_murmur(2.6, rng(40), 16, early=True), 0.0), -11, lpf=3400, send=0.3))
    add(Cue(T.UNLUCKY, "able_bell", "Able died: single soft bell, then quiet",
            lambda: (_pad(G.clink(rng(41), 520, 1.0) * 0.8, 1.6), 0.0), -12, send=0.3))
    add(Cue(T.LETTERS, "letters_rustle", "Baker letters: paper rustle clinks + birds",
            lambda: (_pad(G.rattle(1.2, rng(42), density=14, heavy=False) * 0.5, 1.2)
                     + pan(G.bird_chirps(2.4, rng(43), 0.5, "sparrow") * 0.12, 0.4)[:, :ns(1.2)], 0.0), -11, send=0.2))
    add(Cue(T.PROVED, "proof_chime", "proved: bright clink",
            lambda: (_pad(G.clink(rng(44), 2000, 0.4) * 0.8, 0.7), 0.0), -10, send=0.25))
    add(Cue(T.SHEPARD, "shepard_whoosh", "Shepard followed: rocket whoosh echo",
            lambda: (G.whoosh(1.6, rng(45), 0.55, 120, 1000, 1.0, 0.3, 0.15), 0.0), -8, send=0.15))
    add(Cue(T.HEROES, "heroes_chime", "two heroes: warm chime",
            lambda: (_pad(G.clink(rng(46), 1600, 0.5) * 0.8, 0.9), 0.0), -10, send=0.25))
    add(Cue(T.DUR - 0.95, "final_chime", "soft triangle chime on final chord (tails)",
            lambda: (G.clink(rng(63), 2600, 0.5) * 0.7, 0.0), -12, p=0.3, send=0.25))
    return C

# ================================================================ render
def render(v_ref, on_event=None):
    """v_ref = integrated loudness of the voice stem (stereo). Returns (stereo stem, cue list with measured levels)."""
    C = cues()
    out = np.zeros((2, N))
    send = np.zeros(N)
    for c in C:
        x, anchor = c.gen()
        x = np.asarray(x, float)
        x = pan(x, c.p) if x.ndim == 1 else x
        if c.cut is not None:
            k = ns(c.cut - (c.t - anchor))
            if 0 < k < x.shape[1]:
                x = fades(x[:, :k], 0.0, 0.02)
        tgt = v_ref + c.applied
        cur = momentary_max(x) if c.kind == "event" else integrated(x)
        if np.isfinite(cur):
            x = x * dbg(tgt - cur)
        if c.lpf:
            x = lp(x, c.lpf, 1)
        c.measured = momentary_max(x) - v_ref if c.kind == "event" else integrated(x) - v_ref
        t0 = c.t - anchor
        place(out, x, t0)
        if on_event:
            on_event(c, x, t0)
        if c.send > 0:
            G._place_mono(send, c.send * x.mean(0), t0)
    field = make_ir(1.1, 77, pre=0.01, hf=1.6, early=[(0.09, 0.45, -0.5), (0.14, 0.3, 0.6), (0.23, 0.2, -0.2)])
    out += 0.55 * convolve_st(send, field)
    out = hp(out, 25, 2)
    end = ns(T.DUR - 0.12)
    out[:, end:] *= np.linspace(1, 0, N - end)[None, :] ** 2
    return out, C
