// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so townsfolk in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, INK, bodyFront, bodySide, swingKid, soldier, townsfolk, OFFICER, KID, PARENT, fxNote, fxBurst, fxPuff, fxStars, fxCreak, fxBlob, fxShadow, fxContact, fxPlank, fxDrum, fxSplash, monkey,
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import {
  FPS, D0, POND_AT, SHOTS, smooth, clamp01, EXPLODE,
} from "./story";
import { LIGHTS } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const SOLDIER = [0, 1, 2, 3].map((v) => soldier(v));
const BARE = [0, 1, 2, 3].map((v) => soldier(v, { hat: null }));
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => townsfolk(v));
const vOf = (i: number) => (i * 7 + (i >> 2)) % 4;
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) walking along (dx, dz); fs = foreshortening of the walk */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
const SWAPS: Record<number, number[]> = { 6: [28.246], 9: [41.326] };
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card (review rounds 2-4), multiply, blue-violet: a TIGHT contact pool right under
 *  the feet (~.5 on screen at the core) so nobody floats, plus by day (cards cast no real shadow) a lighter soft tail
 *  stretched AWAY from the sun, length ~1.6 m / tan(sun elevation), capped. Golden: world.ts casts real card shadows. */
const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- crowd by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };


// Able and Baker cast: two monkeys (Able larger rhesus, Baker tiny squirrel
// monkey), 1950s scientists / Navy crew / astronaut. Respectful throughout:
// Able's death is an empty cradle and bowed heads, never shown.
const SCI=(v=0):Outfit=>({jacket:"#f7f2e4",pants:"#3b3f52",boots:"#3a2a20",hat:"hair",hair:["#241a14","#5a3b2a","#8a8a8a"][v%3],skin:["#ffe2c2","#f5c9a0","#c99067"][v%3]});
const NAVY=(v=0):Outfit=>({jacket:"#2f4a7a",pants:"#26395e",boots:"#241a14",hat:"cap",cap:"#f4f1ea",skin:["#ffe2c2","#c99067","#f5c9a0"][v%3]});
const ASTRO:Outfit={jacket:"#f4f1ea",pants:"#e8e4d8",boots:"#c0353a",hat:"hair",hair:"#241a14"};
const put=(t:number,cam:CamInfo,out:Stage,i:number,o:Outfit,okey:string,x:number,y:number,z:number,expr:any,mode:any="stand",scaleIn=1.05,wave?:number,roll=0,phaseOff=0)=>{ const scale=scaleIn*1.08;
  out.places.push({...person(cam,{i,o,okey},x,y,z,{side:false,mirror:false},
    {mode,expr,blink:lidAt(t,i),look:0,phase:((t*1.15+phaseOff)%1+1)%1,...(wave!==undefined?{wave}:{})},{},scale),roll});
  if(y<0.15&&mode!=="sit") blob(out,x,y,z,scale);
};
const monk=(out:Stage,kind:"able"|"baker",x:number,y:number,z:number,expr:string,scale=1,wave=0,float=0,roll=0)=>{
  const wq=Math.round(wave*8)/8, fq=float?Math.round(float*6)/6:0;
  out.places.push({key:`monk|${kind}|${expr}|${wq}|${fq}`,x,y,z,scale,roll,size:[720,1200,1.2],
    draw:(p:Pen)=>monkey(p,kind,expr,wq,0,fq)});
  if(y<0.15&&!float) blob(out,x,y,z,scale*0.9);
};
const pair=(out:Stage,t:number,exprA:string,exprB:string,y=0,z=2.4,sc=1.15,wave=0,float=0)=>{
  monk(out,"able",-0.88,y+Math.sin(t*2.1)*0.04,z,exprA,sc,wave,float? t:0);
  monk(out,"baker",0.88,y+Math.cos(t*2.3)*0.04,z,exprB,sc*0.72,wave,float? t+2:0);
};
export const stage=(id:number,t:number,cam:CamInfo,_x:number):Stage=>{
  const out:Stage={places:[],fx:[]};const s=SHOTS[id-1],tau=s.tau(t);LNAME=s.light;findSun(cam,SUN);
  if(id===1){ // hook: monkeys on platform, Jupiter behind, scientists amazed
    pair(out,t,"smile","smile",0.55,2.6,1.25,tau>2.9?t:0);
    put(t,cam,out,401,SCI(0),"sci0",-2.75,0,1.4,"shock","stand",1.1);
    put(t,cam,out,402,SCI(1),"sci1",2.75,0,1.4,"shock","stand",1.1,Math.sin(t*5)*0.4+0.5);
  } else if(id===2){ // Cape Canaveral setting, crew preparing
    pair(out,t,"neutral","neutral",0.55,2.8,1.05);
    put(t,cam,out,401,SCI(0),"sci0",-2.85,0,1.6,"neutral","stand",1.08,Math.sin(t*4)*0.4+0.5);
    put(t,cam,out,402,SCI(1),"sci1",2.85,0,1.6,"smile","stand",1.08);
    put(t,cam,out,403,NAVY(0),"navy0",0,0,-0.6,"neutral","stand",1.05);
  } else if(id===3){ // Able from Kansas, Baker from Peru, on lab benches
    const bakerOn=tau>13.19;
    monk(out,"able",-0.95,0.95,2.2,bakerOn?"smile":"smile",1.18,bakerOn?0:t);
    monk(out,"baker",1.0,0.95,2.2,"smile",0.88,bakerOn?t:0);
    put(t,cam,out,401,SCI(2),"sci2",0,0,0.8,"smile","stand",1.1);
  } else if(id===4){ // capsules + sensors
    pair(out,t,"nervous","nervous",0.95,2.2,1.12);
    put(t,cam,out,401,SCI(0),"sci0",-2.8,0,1.4,"stern","stand",1.1,Math.sin(t*4)*0.4+0.5);
    put(t,cam,out,402,SCI(1),"sci1",2.8,0,1.4,"neutral","stand",1.1);
  } else if(id===5){ // earlier flights ended in death: empty capsules, bowed heads
    put(t,cam,out,401,SCI(0),"sci0",-1.75,0,2.3,"dazed","stand",1.14);
    put(t,cam,out,402,SCI(1),"sci1",1.75,0,2.3,"dazed","stand",1.14);
    put(t,cam,out,403,SCI(2),"sci2",0,0,1.2,"nervous","stand",1.08);
  } else if(id===6){ // launch: crew watching, rocket rising behind
    put(t,cam,out,401,SCI(0),"sci0",-2.7,0,3.0,"shock","stand",1.05,Math.sin(t*6)*0.5+0.5);
    put(t,cam,out,402,NAVY(1),"navy1",2.7,0,3.0,"shock","stand",1.05,Math.sin(t*6+2)*0.5+0.5);
    const u=(t*0.55)%1; out.fx.push({key:`puff${q(u,24)}`,cw:300,ch:300,draw:(p)=>fxPuff(p,q(u,24)),x:-2.5,y:0.8+u*2.2,z:0.5,w:3+u*3,h:3+u*3,soft:true});
    const u2=((t*0.55)+0.5)%1; out.fx.push({key:`puff${q(u2,24)}`,cw:300,ch:300,draw:(p)=>fxPuff(p,q(u2,24)),x:2.5,y:0.8+u2*2.2,z:0.5,w:3+u2*3,h:3+u2*3,soft:true});
  } else if(id===7){ // weightless over Earth
    pair(out,t,"shock","smile",1.5,2.2,1.15,0,1);
    const u=(t*0.4)%1; out.fx.push({key:`stars${q(u,24)}`,cw:420,ch:210,draw:(p)=>fxStars(p,q(u,24)),x:0,y:4.6,z:1.6,w:2.4,h:1.2});
  } else if(id===8){ // ball over a hill analogy: monkeys arc, floating
    const arcY=1.2+Math.sin(Math.min(1,Math.max(0,(tau-32.6)/5.4))*Math.PI)*1.1;
    monk(out,"able",-0.88,arcY,2.4,"smile",1.15,0,t);
    monk(out,"baker",0.88,arcY+0.25,2.4,"smile",0.83,0,t+2);
  } else if(id===9){ // 38g re-entry press
    pair(out,t,"dazed","dazed",0.75,2.4,1.1);
    const u=(t*1.4)%1; out.fx.push({key:`creak${q(u,12)}`,cw:300,ch:300,draw:(p)=>fxCreak(p,q(u,12)),x:0,y:4.3,z:2.0,w:2.2,h:2.2});
  } else if(id===10){ // splashdown + Navy recovery, alive
    pair(out,t,"relief","smile",1.0,2.6,1.2,tau>42.65?t:0);
    put(t,cam,out,411,NAVY(0),"navy0",-2.7,0.4,1.8,"grin","stand",1.08,Math.sin(t*6)*0.5+0.5);
    put(t,cam,out,412,NAVY(1),"navy1",2.7,0.4,1.8,"grin","stand",1.08,Math.sin(t*6+2)*0.5+0.5);
    const u=(t*0.7)%1; out.fx.push({key:`splash${q(u,24)}`,cw:800,ch:800,draw:(p)=>fxSplash(p,q(u,24)),x:0,y:0.75,z:1.4,w:5.5,h:5.5});
  } else if(id===11){ // Able dies: Baker alone, empty cradle, bowed doctor
    monk(out,"baker",1.55,0.7,2.5,"dazed",0.95);
    put(t,cam,out,401,SCI(0),"sci0",-2.7,0,1.9,"dazed","stand",1.12);
    put(t,cam,out,402,SCI(2),"sci2",2.8,0,1.5,"nervous","stand",1.08);
  } else if(id===12){ // Baker in Huntsville, letters from children
    monk(out,"baker",0,0.85,2.6,"smile",1.25,t);
    put(t,cam,out,421,SCI(1),"sci1",-2.7,0,1.7,"smile","stand",1.08,Math.sin(t*5)*0.4+0.5);
    put(t,cam,out,422,NAVY(2),"navy2",2.7,0,1.7,"smile","stand",1.08);
  } else if(id===13){ // proof + Shepard follows
    pair(out,t,"smile","smile",0.55,2.8,1.05,t);
    put(t,cam,out,431,ASTRO,"astro",0,0,0.1,"grin","stand",1.05,Math.sin(t*5)*0.5+0.5);
  } else if(id===14){ // callback golden: heroes with tails, rocket behind
    pair(out,t,"smile","smile",0.55,2.7,1.3,t);
    put(t,cam,out,401,SCI(0),"sci0",-2.75,0,1.6,"smile","stand",1.08,Math.sin(t*5)*0.4+0.5);
    put(t,cam,out,411,NAVY(0),"navy0",2.75,0,1.6,"smile","stand",1.08,Math.sin(t*5+2)*0.4+0.5);
    const u=(t*0.35)%1; out.fx.push({key:`puff${q(u,24)}`,cw:300,ch:300,draw:(p)=>fxPuff(p,q(u,24)),x:0,y:5.6+u*1.4,z:-1,w:2+u,h:2+u,soft:true});
  }
  return out;
};
export const splashFx=(_tau:number,_out:Stage)=>{};
export const sparkFx=(_tau:number,_out:Stage,_bx:number)=>{};
export { FPS };
