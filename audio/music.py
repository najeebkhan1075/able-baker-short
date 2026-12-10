# Original light march for the Able and Baker short, composed and synthesized here (Bb major, 120 bpm:
# one quarter note = one footfall). Same theme/instruments as the Vasa march (shared band sound), retimed to the
# Beer Flood picture: hook tutti | setting march | snare roll into a DEAD STOP on the burst |
# (silence through the burst, the wave and the deadpan) | warm return | music-box balloon analogy |
# soft march for the consequence | lazy swung callback ending on the Dominion Theatre.
import numpy as np
from dsp import SR, ns, rng, pan, place, fades, dbg, make_ir, convolve_st, integrated, lp, hp
import instruments as I
import timeline as T

N = ns(T.DUR)
Q = 0.5  # quarter note (s)

# theme A: (bar, beat, length in quarters, midi)  - whistle / fife register
THEME = [
    (1, 0, 1, 82), (1, 1, .75, 82), (1, 1.75, .25, 84), (1, 2, 1, 86), (1, 3, 1, 82),
    (2, 0, 1, 77), (2, 1, .5, 79), (2, 1.5, .5, 81), (2, 2, 1, 82), (2, 3.5, .5, 77),
    (3, 0, .75, 79), (3, .75, .25, 81), (3, 1, .5, 82), (3, 1.5, .5, 79), (3, 2, 1, 87), (3, 3, .5, 86), (3, 3.5, .5, 84),
    (4, 0, 2, 84), (4, 3.5, .5, 77),
    (5, 0, 1, 82), (5, 1, .75, 82), (5, 1.75, .25, 84), (5, 2, 1, 86), (5, 3, 1, 89),
    (6, 0, .5, 87), (6, .5, .5, 86), (6, 1, .5, 84), (6, 1.5, .5, 82), (6, 2, 1, 81), (6, 3, .5, 82), (6, 3.5, .5, 84),
    (7, 0, .75, 86), (7, .75, .25, 84), (7, 1, .5, 82), (7, 1.5, .5, 81), (7, 2, 1, 79), (7, 3, 1, 84),
    (8, 0, 1, 82), (8, 1, .5, 77), (8, 1.5, .5, 74), (8, 2, 1, 70),
]
PICKUP3 = [(0, 2.5, .5, 74), (0, 3, .5, 75), (0, 3.5, .5, 77)]
CHB = {1: ["Bb"] * 4, 2: ["F", "F", "Bb", "Bb"], 3: ["Cm", "Cm", "Eb", "Eb"], 4: ["F7"] * 4, 5: ["Bb"] * 4,
       6: ["Eb", "Eb", "F", "F"], 7: ["Gm", "Gm", "Cm", "F7"], 8: ["Bb"] * 4}
CH = {
    "Bb": dict(oom=(34, 41), pah=[53, 58, 62], hi=[58, 62, 65]),
    "F": dict(oom=(41, 36), pah=[53, 57, 60], hi=[57, 60, 65]),
    "F7": dict(oom=(41, 36), pah=[51, 57, 60], hi=[57, 60, 63]),
    "Cm": dict(oom=(36, 43), pah=[55, 60, 63], hi=[60, 63, 67]),
    "Eb": dict(oom=(39, 46), pah=[55, 58, 63], hi=[58, 63, 67]),
    "Gm": dict(oom=(43, 38), pah=[55, 58, 62], hi=[58, 62, 67]),
    "F#o7": dict(oom=(42, 42), pah=[54, 57, 60, 63], hi=[57, 60, 63]),
    "G#o7": dict(oom=(44, 44), pah=[56, 59, 62, 65], hi=[59, 62, 65]),
}
F = I.m2f



def swingb(b):
    fl = np.floor(b)
    fr_ = b - fl
    return fl + (2 / 3 if fr_ in (0.5, 0.75) else (1 / 3 if fr_ == 0.25 else fr_))


def theme(t_bar1, bars=range(1, 9), transpose=0, pickup=False, swing=False, late=0.0):
    ev = []
    for (b, beat, d, m) in THEME + (PICKUP3 if pickup else []):
        if b == 0 and not pickup:
            continue
        if b != 0 and b not in bars:
            continue
        bb = swingb(beat) if swing else beat
        ev.append((t_bar1 + (b - 1) * 4 * Q + bb * Q + late, d * Q, m + transpose))
    return sorted(ev)


class Band:
    def __init__(self):
        self.tr = {}
        self.send = {}
        self.cues = []

    def track(self, name, send):
        if name not in self.tr:
            self.tr[name] = np.zeros((2, N))
            self.send[name] = send
        return self.tr[name]

    def add(self, name, x, t, p=0.0, g=1.0, send=0.15):
        buf = self.track(name, send)
        place(buf, pan(x, p) if np.ndim(x) == 1 else x, t, g)


R = rng(1812)


def _r():
    return rng(int(R.integers(1 << 30)))


def oompah(b, t_bar, chords, vel=0.6, every=True, pah_vel=0.4, bounce=False, pah=True):
    """tuba on the beats (root/fifth alternating) + after-beat horns on the &s; bounce = octave eighths"""
    for beat in range(4):
        c = CH[chords[beat]]
        t = t_bar + beat * Q
        if bounce:
            lo = c["oom"][0] if c["oom"][0] >= 36 else c["oom"][0] + 12
            b.add("tuba", I.brass(F(lo), 0.2, vel, _r(), "tuba", scoop=-30), t, -0.1)
            b.add("tuba", I.brass(F(lo + 12), 0.16, vel * 0.85, _r(), "tuba", scoop=-45), t + Q / 2, -0.1)
        elif every or beat in (0, 2):
            m = c["oom"][beat % 2] if every else c["oom"][0 if beat == 0 else 1]
            b.add("tuba", I.brass(F(m), 0.3, vel * (1.0 if beat in (0, 2) else 0.88), _r(), "tuba"), t, -0.1)
        if pah:
            if every:
                for k, m in enumerate(c["pah"]):
                    b.add("pah", I.brass(F(m), 0.15, pah_vel, _r(), "horn", scoop=-12), t + Q / 2 + 0.004 * k, 0.32 - 0.12 * k)
            elif beat in (1, 3):
                for k, m in enumerate(c["pah"]):
                    b.add("pah", I.brass(F(m), 0.17, pah_vel, _r(), "horn", scoop=-12), t + 0.004 * k, 0.32 - 0.12 * k)


SN = {
    "light": [1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 1, 1],
    "march": [3, 0, 1, 1, 2, 0, 1, 0, 3, 0, 1, 1, 2, 0, 1, 0],
    "drive": [2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1],
}


def snare_bar(b, t_bar, pat, vel, steps=range(16), cres=0.0):
    for s in steps:
        v = SN[pat][s]
        if not v:
            continue
        t = t_bar + s * Q / 4
        vv = vel * (1 + cres * s / 16) * {1: 0.5, 2: 0.9, 3: 0.95}[v] * R.uniform(0.93, 1.05)
        if v == 3:
            b.add("snare", I.snare(vv * 0.4, _r()), t - 0.026, 0.05)
        b.add("snare", I.snare(vv, _r()), t + R.normal(0, 0.002), 0.05)


def roll(b, t0, t1, v0, v1, accent=None, at=None):
    for t, v in I.snare_roll(t0, t1, v0, v1, _r()):
        b.add("snare", I.snare(v, _r(), dur=0.14, buzz=True), t, 0.05)
    if accent:
        at = t1 if at is None else at
        b.add("snare", I.snare(accent * 0.4, _r()), at - 0.026, 0.05)
        b.add("snare", I.snare(accent, _r()), at, 0.05)


def melody(b, name, notes, vel, transpose=0, fn="glock", p=0.0, gate=0.9):
    for (t, d, m) in notes:
        m = m + transpose
        if fn == "glock":
            x = I.glock(F(m), vel * R.uniform(0.92, 1.05), _r())
        elif fn == "fife":
            x = I.fife(F(m), d * gate, vel * R.uniform(0.94, 1.04), _r())
        elif fn == "vibes":
            x = I.vibes(F(m), vel * R.uniform(0.92, 1.05), _r(), dur=max(1.2, d + 0.8), damp=d + 0.35)
        elif fn == "musicbox":
            x = I.musicbox(F(m), vel * R.uniform(0.92, 1.05), _r())
        b.add(name, x, t, p)


def chorus(b, name, notes, voices, seed, joins=None, falters=None, spread=0.75, vel=1.0, solo_gain=1.0):
    """several soldiers whistling the same tune: own detune, timing, vibrato, breath and place in the column"""
    rr = rng(seed)
    for v in range(voices):
        rv = rng(seed * 101 + v)
        nv = [(t, d, m, vel * rv.uniform(0.85, 1.0)) for (t, d, m) in notes if joins is None or t >= joins[v] - 1e-6]
        if not nv:
            continue
        fal = (falters[v], -rv.uniform(1.2, 3.2)) if falters else None
        t0, y = I.whistle(nv, rv, detune=rv.uniform(-11, 11) if v else 0.0, jit=0.010, lag=rv.uniform(0, 0.022) if v else 0.0,
                          vib_rate=rv.uniform(5.0, 6.6), vib_depth=rv.uniform(10, 22), breath=rv.uniform(0.04, 0.07), falter=fal)
        g = (solo_gain if v == 0 else rv.uniform(0.45, 0.8))
        p = 0.0 if v == 0 else spread * rr.uniform(-1, 1)
        if v:  # the rest of the column is further away: a little duller
            y = lp(y, rv.uniform(5000, 9000), 1)
        b.add(name, y, t0, p, g)



SECTIONS = T.SECTIONS


def build():
    b = Band()
    for name, send in [("whistle", 0.0), ("fife", 0.16), ("glock", 0.22), ("tuba", 0.10), ("pah", 0.18), ("snare", 0.13),
                       ("cymbal", 0.16), ("stab", 0.16), ("timpani", 0.18), ("pad", 0.25), ("vibes", 0.26), ("musicbox", 0.26),
                       ("pluck", 0.18), ("brush", 0.12), ("triangle", 0.25)]:
        b.track(name, send)
    def march(t0, bars, vel=0.55, whistle=0, until=None, light=False):
        notes = theme(t0, bars=bars)
        if until: notes = [n for n in notes if n[0] < until]
        if whistle: chorus(b, "whistle", notes, whistle, 11, vel=0.9)
        melody(b, "glock", notes, 0.42, 12, "glock", -0.35)
        melody(b, "fife", notes, 0.48, 0, "fife", 0.25)
        for i, bar in enumerate(bars):
            tb = t0 + i * 2.0
            if until and tb > until - 0.4: break
            oompah(b, tb, CHB[bar], vel, not light, 0.4)
            snare_bar(b, tb, "light" if light else "march", vel * 0.9, steps=range(16))
    def padchords(chords, vel=0.55):
        for (ta, tb_, ms) in chords:
            b.add("pad", I.pad([F(m) for m in ms], tb_ - ta, vel, _r(), att=0.35, rel=0.6), ta, 0.0)
            b.add("tuba", I.brass(F(ms[0] - 12 if ms[0] > 40 else ms[0]), tb_ - ta - 0.05, 0.3, _r(), "soft", scoop=-8), ta + 0.05, -0.1)
    def deadstop(t0, t1=None):
        stop = np.ones(N); a = ns(t0)
        stop[a:a + ns(0.012)] = np.linspace(1, 0, ns(0.012))
        stop[a + ns(0.012):(ns(t1) if t1 else N)] = 0
        for k in b.tr: b.tr[k] *= stop[None, :]

    # HOOK 0-4.91 tutti
    march(0.0, [1, 2], 0.68, whistle=7, until=4.85)
    b.add("cymbal", I.cymbal(0.45, _r()), 0.0, 0.0)
    roll(b, 3.9, 4.8, 0.25, 0.6)
    b.cues.append((0.0, "hook: tutti theme, whistlers, monkeys came back alive"))
    # SETTING 4.91-10.31 Cape Canaveral light march
    march(4.95, [1, 2, 3], 0.5, until=10.25, light=True)
    b.cues.append((4.95, "setting: light march, Cape Canaveral prepares Jupiter"))
    # INTRO + CAPSULES 10.31-20.69 full band, playful
    march(10.35, [1, 2, 3, 4, 5], 0.6, until=20.6)
    b.add("cymbal", I.cymbal(0.35, _r()), 10.35, 0.0)
    b.add("cymbal", I.cymbal(0.3, _r()), 15.62, 0.0)
    b.cues.append((10.35, "Able and Baker introduced, capsules and sensors, full band"))
    # MEMORIAL 20.69-24.94 earlier deaths: soft pad, sparse vibes
    padchords([(20.72, 22.9, [46, 58, 62, 65]), (22.9, 24.9, [43, 55, 58, 62])], 0.5)
    for tb_, m in zip([21.2, 23.4], [82, 79]):
        b.add("vibes", I.vibes(F(m), 0.4, _r(), dur=1.5, damp=0.7, trem_depth=0.1), tb_, -0.25)
    b.cues.append((20.72, "earlier flights ended in death: soft pad, respectful"))
    # LAUNCH 24.94-28.56 roll crescendo into roar, march bursts
    roll(b, 24.95, 25.92, 0.4, 1.0)
    march(25.98, [5, 6], 0.72, whistle=6, until=28.5)
    b.add("cymbal", I.cymbal(0.55, _r()), 25.98, 0.0)
    b.cues.append((24.95, "launch: snare roll into Jupiter roar, band bursts upward"))
    # SPACE 28.56-38.04 weightless pad + musicbox analogy
    padchords([(28.6, 31.8, [46, 58, 62, 65]), (31.8, 35.0, [46, 55, 63, 67]), (35.0, 38.0, [46, 58, 62, 65])], 0.55)
    bk = [n for n in theme(32.65, bars=[1, 2]) if n[0] < 36.6]
    melody(b, "musicbox", bk, 0.55, 12, "musicbox", 0.2)
    for tb_, m in zip([29.2, 30.6, 36.9], [89, 86, 82]):
        b.add("vibes", I.vibes(F(m), 0.45, _r(), dur=1.6, damp=0.7, trem_depth=0.14), tb_, -0.25)
    b.cues.append((28.6, "weightless: warm pad, vibes, music-box ball-over-hill analogy"))
    # REENTRY 38.04-41.42 tension roll
    roll(b, 38.1, 41.3, 0.35, 0.95)
    padchords([(38.05, 41.4, [41, 57, 60, 63])], 0.5)
    b.cues.append((38.1, "re-entry 38g: snare roll tension"))
    # SPLASH 41.42-45.70 joyful return march
    march(41.45, [1, 2], 0.66, whistle=7, until=45.65)
    b.add("cymbal", I.cymbal(0.5, _r()), 41.45, 0.0)
    b.cues.append((41.45, "splashdown alive: joyful tutti return"))
    # ABLE DIES 45.70-50.88 DEAD STOP then soft pad only
    deadstop(45.68, 50.85)
    padchords([(46.4, 48.7, [43, 55, 58, 62]), (48.7, 50.85, [46, 58, 62, 65])], 0.42)
    b.add("vibes", I.vibes(F(79), 0.35, _r(), dur=1.8, damp=0.8, trem_depth=0.08), 47.2, -0.25)
    b.cues.append((45.68, "DEAD STOP on Unluckily: Able died, soft pad only, respectful"))
    # BAKER LETTERS 50.88-55.13 musicbox warmth
    bk2 = [n for n in theme(50.92, bars=[1, 2]) if n[0] < 54.9]
    melody(b, "musicbox", bk2, 0.55, 12, "musicbox", 0.2)
    melody(b, "glock", bk2, 0.3, 12, "glock", -0.35)
    oompah(b, 50.92, CHB[1], 0.42, False, 0.3); oompah(b, 52.92, CHB[2], 0.42, False, 0.3)
    snare_bar(b, 50.92, "light", 0.3, steps=range(16)); snare_bar(b, 52.92, "light", 0.3, steps=range(12))
    b.cues.append((50.92, "Baker in Huntsville: music-box warmth, letters from children"))
    # PROOF + SHEPARD 55.13-60.71 march returns
    march(55.17, [3, 4, 5], 0.6, whistle=6, until=60.65)
    b.add("cymbal", I.cymbal(0.4, _r()), 55.17, 0.0)
    b.cues.append((55.17, "proof and Shepard follows: march returns"))
    # CALLBACK 60.71-65.70 swung vibes, final chord on heroes/tails
    tn = theme(60.75, bars=[1, 2], swing=True, late=0.025)
    tn = [n for n in tn if n[0] < 64.55] + [(64.72, 0.5, 70)]
    melody(b, "vibes", tn, 0.6, 0, "vibes", -0.25)
    walk = [46, 50, 53, 50, 41, 45, 46, 48, 46, 41]
    for k, m in enumerate(walk):
        t = 60.75 + k * Q
        if t > 64.5: break
        b.add("pluck", I.pluck(F(m), 0.85, _r(), dur=0.9), t, -0.05)
        b.add("brush", I.brush(0.5 if k % 2 else 0.32, _r(), dur=0.42, swish=True), t - 0.05, 0.1)
    for mm in [58, 62, 65, 70]:
        b.add("vibes", I.vibes(F(mm), 0.32, _r(), dur=0.6, damp=None, trem_depth=0.3), 64.72, 0.2)
    b.add("triangle", I.triangle(0.25, _r(), dur=0.5), 64.72, 0.3)
    b.cues.append((60.75, "callback: swung vibes, eight pounds together with tails"))
    b.cues.append((64.72, "final Bb chord rings out"))
    end = np.ones(N); a = ns(T.DUR - 0.25)
    end[a:] = np.linspace(1, 0, N - a) ** 1.5
    for k in b.tr: b.tr[k] *= end[None, :]
    return b

TARGET = {  # relative balance inside the band (LU, measured on each track's own active span)
    "whistle": 0.0, "fife": -3.0, "glock": -6.0, "tuba": -2.5, "pah": -7.5, "snare": -5.5, "cymbal": -11.0,
    "stab": -3.0, "timpani": -5.0, "pad": -3.5, "vibes": -2.0, "musicbox": -1.5, "pluck": -4.0, "brush": -13.0, "triangle": -15.0,
}


def render(b, ref=-20.0):
    hall = make_ir(1.5, 7, pre=0.018, hf=1.4)
    yard = make_ir(0.9, 8, pre=0.008, hf=1.8, early=[(0.11, 0.5, -0.4), (0.19, 0.35, 0.5)])
    dry = np.zeros((2, N))
    wet_hall = np.zeros((2, N))
    wet_yard = np.zeros((2, N))
    levels = {}
    for k, x in b.tr.items():
        if not np.any(x):
            continue
        L = integrated(x)
        g = dbg(ref + TARGET.get(k, -6) - L)
        levels[k] = (round(L, 1), round(ref + TARGET.get(k, -6), 1))
        x = x * g
        b.tr[k] = x
        dry += x
        if k == "whistle":
            wet_yard += 0.16 * x
        else:
            wet_hall += b.send[k] * x
    out = dry + 0.7 * convolve_st(wet_hall.mean(0), hall) + 0.8 * convolve_st(wet_yard.mean(0), yard)
    out = hp(out, 30, 2)
    return out, levels
