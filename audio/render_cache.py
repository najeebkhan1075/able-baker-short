# Lean-memory stem render: music then SFX, sequentially, float32 cache,
# so mix.py's all-at-once float64 path never OOMs a busy VM.
# Then: python3 lean_mix.py (premaster+stems), ffmpeg loudnorm/limiter
# to mix.wav at -14 LUFS / -1.2 dBTP (see NOTES.md).
import os, gc, json
import numpy as np
import timeline as T
from dsp import integrated
import mix as M

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "_cache")
os.makedirs(CACHE, exist_ok=True)

v = M.load_voice()
v_ref = integrated(v)
print(f"voice {v_ref:.2f} LUFS", flush=True)
del v; gc.collect()

import music
b = music.build()
music_cues = [(float(t), d) for t, d in b.cues]
for k in list(b.tr):
    b.tr[k] = b.tr[k].astype(np.float32)
out, levels = music.render(b, ref=-20.0)
np.save(os.path.join(CACHE, "music_raw.npy"), out.astype(np.float32))
print("music cached", out.shape, levels, flush=True)
del b, out; gc.collect()

import sfx
out, C = sfx.render(v_ref)
np.save(os.path.join(CACHE, "sfx.npy"), out.astype(np.float32))
cue_rows = [dict(t=float(c.t), name=c.name, desc=c.desc, kind=c.kind,
                 naive=c.naive, applied=c.applied,
                 measured=(None if c.measured is None else float(c.measured)),
                 pan=c.p) for c in C]
json.dump(dict(v_ref=float(v_ref), music_cues=music_cues, sfx_cues=cue_rows),
          open(os.path.join(CACHE, "cues.json"), "w"), indent=1)
print("sfx cached", out.shape, len(C), "cues", flush=True)
