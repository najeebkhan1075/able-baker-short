// Able and Baker (1959). Timed to words.json (221 words, 65.698 s).
export const FPS = 30; export const TOTAL = 1971; export const D0 = 0.0;
export const PARK: V3 = [150, D0, -150]; export const POND_AT: V3 = [150, D0, -150];
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const EXPLODE = 25.962; export const HIT = 42.649; export const FLAK = 36.683; export const PATCH = 41.416; export const KETTLE = 63.126;
export type Light = "day" | "golden"; export type Crowd = "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 147, light: "day", crowd: "none", tau: (t) => t },
  { id: 2, a: 147, b: 309, light: "day", crowd: "none", tau: (t) => t },
  { id: 3, a: 309, b: 468, light: "day", crowd: "none", tau: (t) => t },
  { id: 4, a: 468, b: 621, light: "day", crowd: "none", tau: (t) => t },
  { id: 5, a: 621, b: 748, light: "day", crowd: "none", tau: (t) => t },
  { id: 6, a: 748, b: 857, light: "golden", crowd: "none", tau: (t) => t },
  { id: 7, a: 857, b: 978, light: "day", crowd: "none", tau: (t) => t },
  { id: 8, a: 978, b: 1141, light: "day", crowd: "none", tau: (t) => t },
  { id: 9, a: 1141, b: 1242, light: "day", crowd: "none", tau: (t) => t },
  { id: 10, a: 1242, b: 1371, light: "day", crowd: "none", tau: (t) => t },
  { id: 11, a: 1371, b: 1526, light: "day", crowd: "none", tau: (t) => t },
  { id: 12, a: 1526, b: 1654, light: "day", crowd: "none", tau: (t) => t },
  { id: 13, a: 1654, b: 1821, light: "day", crowd: "none", tau: (t) => t },
  { id: 14, a: 1821, b: 1971, light: "golden", crowd: "none", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 3: 8, 5: 8, 7: 8, 9: 8, 11: 8, 13: 8, 14: 8 };
export const FLASH_AT = 147;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
const S1a=(f:number)=>dolly([1.67,3.45,13.50],[0.0,2.85,-1.0],pushK(f,0,0.0017),{fov:46,roll:0});
const S1b=(f:number)=>dolly([-1.48,3.25,12.80],[0.0,2.75,-1.0],pushK(f,73,0.0017),{fov:44,roll:0.035});
const S2a=(f:number)=>dolly([-3.20,4.85,17.00],[0.0,3.65,-2.0],pushK(f,147,0.0017),{fov:46,roll:0});
const S2b=(f:number)=>dolly([2.75,4.55,16.00],[0.0,3.45,-2.0],pushK(f,228,0.0017),{fov:44,roll:-0.035});
const S3a=(f:number)=>dolly([3.8, 3.8, 11],[0, 1.8, 0],pushK(f,309,0.0017),{fov:45,roll:0});
const S3b=(f:number)=>dolly([-3.2, 3.55, 10.2],[0, 1.7, 0],pushK(f,388,0.0017),{fov:43,roll:0.035});
const S4a=(f:number)=>dolly([-3.2, 3.2, 9.5],[0, 1.7, 0],pushK(f,468,0.0017),{fov:45,roll:0});
const S4b=(f:number)=>dolly([2.7, 2.95, 8.7],[0, 1.6, 0],pushK(f,544,0.0017),{fov:43,roll:-0.035});
const S5a=(f:number)=>dolly([2.6, 3.8, 11],[0, 1.9, 0],pushK(f,621,0.0017),{fov:45,roll:0});
const S5b=(f:number)=>dolly([-4.1, 3.55, 10.2],[0, 1.8, 0],pushK(f,684,0.0017),{fov:43,roll:0.035});
const S6a=(f:number)=>dolly([-3.35,3.65,17.50],[0.0,4.45,-2.0],pushK(f,748,0.0012),{fov:46,roll:0});
const S6b=(f:number)=>dolly([2.86,5.45,16.50],[0.0,5.45,-2.0],pushK(f,802,0.0012),{fov:44,roll:-0.04});
const S7a=(f:number)=>dolly([4.6, 3.9, 11.5],[0, 1.9, 0],pushK(f,857,0.0017),{fov:45,roll:0});
const S7b=(f:number)=>dolly([-3.9, 3.65, 10.7],[0, 1.8, 0],pushK(f,917,0.0017),{fov:43,roll:0.035});
const S8a=(f:number)=>dolly([-6, 4.6, 13],[0, 2.0, 0],pushK(f,978,0.0017),{fov:45,roll:0});
const S8b=(f:number)=>dolly([5.1, 4.35, 12.2],[0, 1.9, 0],pushK(f,1059,0.0017),{fov:43,roll:-0.035});
const S9a=(f:number)=>dolly([1.2, 3.4, 11],[0, 1.8, 0],pushK(f,1141,0.0017),{fov:45,roll:0});
const S9b=(f:number)=>dolly([-1.0, 3.15, 10.2],[0, 1.7, 0],pushK(f,1191,0.0017),{fov:43,roll:-0.035});
const S10a=(f:number)=>dolly([-2.71,4.25,15.50],[0.0,2.25,-1.0],pushK(f,1242,0.0017),{fov:45,roll:0});
const S10b=(f:number)=>dolly([3.1, 3.25, 9.7],[0, 1.8, 0],pushK(f,1306,0.0017),{fov:43,roll:-0.035});
const S11a=(f:number)=>dolly([4.4, 3.9, 11.5],[0, 1.9, 0],pushK(f,1371,0.0017),{fov:45,roll:0});
const S11b=(f:number)=>dolly([-3.7, 3.65, 10.7],[0, 1.8, 0],pushK(f,1448,0.0017),{fov:43,roll:0.035});
const S12a=(f:number)=>dolly([-4.8, 4.2, 12],[0, 2.1, 0],pushK(f,1526,0.0017),{fov:45,roll:0});
const S12b=(f:number)=>dolly([4.1, 3.95, 11.2],[0, 2.0, 0],pushK(f,1590,0.0017),{fov:43,roll:-0.035});
const S13a=(f:number)=>dolly([5, 4.2, 12],[0, 2.0, 0],pushK(f,1654,0.0017),{fov:45,roll:0});
const S13b=(f:number)=>dolly([-4.2, 3.95, 11.2],[0, 1.9, 0],pushK(f,1737,0.0017),{fov:43,roll:0.035});
const S14a=(f:number)=>dolly([-2.06,3.65,13.50],[0.0,2.85,-1.0],pushK(f,1821,0.0017),{fov:45,roll:0});
const S14b=(f:number)=>dolly([3.7, 3.35, 10.2],[0, 1.9, 0],pushK(f,1896,0.0017),{fov:43,roll:-0.035});
const CAMS: Record<number, Key[]> = {
 1:[{f:0,s:S1a},{f:73,dur:26,s:S1b}],
 2:[{f:147,s:S2a},{f:228,dur:26,s:S2b}],
 3:[{f:309,s:S3a},{f:388,dur:26,s:S3b}],
 4:[{f:468,s:S4a},{f:544,dur:26,s:S4b}],
 5:[{f:621,s:S5a},{f:684,dur:26,s:S5b}],
 6:[{f:748,s:S6a},{f:802,dur:26,s:S6b}],
 7:[{f:857,s:S7a},{f:917,dur:26,s:S7b}],
 8:[{f:978,s:S8a},{f:1059,dur:26,s:S8b}],
 9:[{f:1141,s:S9a},{f:1191,dur:26,s:S9b}],
 10:[{f:1242,s:S10a},{f:1306,dur:26,s:S10b}],
 11:[{f:1371,s:S11a},{f:1448,dur:26,s:S11b}],
 12:[{f:1526,s:S12a},{f:1590,dur:26,s:S12b}],
 13:[{f:1654,s:S13a},{f:1737,dur:26,s:S13b}],
 14:[{f:1821,s:S14a},{f:1896,dur:26,s:S14b}],
};
const KICKS: [number, number][] = [[HIT, 0.45], [EXPLODE, 0.7]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(SHOTS[id - 1].tau(T(f)));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
{f:0,cInf:7,focus:()=>[0,2.1,0]},
{f:147,cInf:0,focus:()=>[0,2.1,0]},
{f:309,cInf:6,focus:()=>[0,2.1,0]},
{f:468,cInf:10,focus:()=>[0,2.1,0]},
{f:621,cInf:5,focus:()=>[0,2.1,0]},
{f:748,cInf:0,focus:()=>[0,2.1,0]},
{f:857,cInf:8,focus:()=>[0,2.1,0]},
{f:978,cInf:8,focus:()=>[0,2.1,0]},
{f:1141,cInf:10,focus:()=>[0,2.1,0]},
{f:1242,cInf:0,focus:()=>[0,2.1,0]},
{f:1371,cInf:6,focus:()=>[0,2.1,0]},
{f:1526,cInf:6,focus:()=>[0,2.1,0]},
{f:1654,cInf:5,focus:()=>[0,2.1,0]},
{f:1821,cInf:6,focus:()=>[0,2.1,0]},
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
