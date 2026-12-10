# Able and Baker — build notes
- Queue 6 final #11 (numbering 101-120 completion order). Slug
  able-baker-short, repo najeebkhan1075/able-baker-short (was free, gh
  verified). Facts verified 2026-12-10 (Smithsonian Air & Space, Guinness,
  Wikipedia Monkeys in space, Space.com): 28 May 1959 Cape Canaveral,
  Jupiter AM-18, Able rhesus Kansas ~7 lb, Baker squirrel monkey Peru
  ~1 lb, separate capsules + sensors/life support, ~360 miles, ~10,000 mph,
  9 min weightless, 38 g, splashdown 1,700 miles near Puerto Rico, USS
  Kiowa recovery, first primates to survive spaceflight; Able died 1 June
  1959 under anaesthesia removing infected electrode; Baker 25 more years
  Huntsville, letters from children, died 1984 aged 27; Shepard ~2 years
  later. Ball-over-a-giant-hill weightlessness analogy.
- Script 221 words, voice avocado_v2:vdc_3756 speed 135, atempo 1.045,
  65.698 s, 1971 frames @30fps, words.json scale 0.9225 hand-checked anchors.
- Scaffold: tanganyika-laughter-short copied excluding .git/node_modules/
  out/frames/stills/audio cache+wavs/voice wavs; node_modules symlinked
  (gitignored). Same bridge look/post: day az75/el48, golden az6/el7,
  ink #030303, plum #241726, grain OFF, no captions, English. New monkey
  drawing in toon.ts (Able grey-brown pink face, Baker golden white mask,
  long curling tails); pad/Jupiter rocket+gantry, lab, capsules+sensor
  console, memorial empty capsules/candles, space/Earth/stars, hill arc,
  gravity gauge, ocean/parachute/Navy ship, Huntsville letters, US flag.
  Respectful: Able's death = empty cradle + bowed heads, music dead stop.
- Audio: lean render (render_cache.py + lean_mix.py + ffmpeg limiter):
  mix.wav -14.0 LUFS / TP -1.3 dBFS (ebur128 verified), music +3 standard
  section targets ducked under speech, SFX -6, cues.md (13 music, 22 SFX).
  Exact 65.698 s, 48 kHz stereo 24-bit.
- tsc clean. Stills inspected all 14 shots (x_ sheet) + fix rounds y_/z_:
  pair tightened to +-0.88 and cameras centred/pulled back so neither
  monkey crops, capsules moved back, smoke shrunk, Earth/capsule pushed
  back, hills lowered, gauge raised, parachute raised, cradle centred and
  shot-11 only, memorial capsules shot-5 only, letters behind Baker,
  triangular rocket fins, smoother thinner tails, ring fx removed.
- Workflow ~/workspace/able-baker-workflow-render.yml: cher-ami pattern,
  env-mode CHUNK_START/CHUNK_END/SCALE=1.3333, 20 chunks 0-98 … 1881-1970
  (1971 frames), %05d.jpeg, ffmpeg in BOTH render and stitch steps,
  image2 -framerate 30 before -i, explicit -map 0:v:0 -map 1:a:0, no
  -shortest, frame backup artifacts before encode, exact frame-count
  verify, stitch+QA, Release v1.0 asset video.mp4. GitHub is render
  platform. Repo pushed WITHOUT workflow files (parent adds workflow via
  GitHub web UI, trigger, watch). NOT triggered by builder.
- On finish verify exactly 1971 frames, 1440x2560, 30fps, ending,
  blackdetect; Release v1.0 video.mp4; numbered delivery + Drive
  "3D 2k shorts" + title/hashtags (parent assigns number).
- 5-frame env-mode 2K test verified: frames 0-4 at 1440x2560 in
  remotion/out/frames/%05d.jpeg (swiftshader wrapper, netns).
