// Able and Baker (1959): Cape Canaveral Jupiter launch, capsules, weightless
// flight over Earth, splashdown recovery, Huntsville retirement. Respectful:
// Able's death is an empty cradle. No captions.
// Bridge look values unchanged (day az75/el48, golden az6/el7).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, prop, Kit, kitClone } from "./build";
import { beam, ctex, planksHD, grassHD, cloudHD, roofHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, splashFx, sparkFx } from "./cast";
import { FPS, D0, SHOTS, camAt, smooth, clamp01, FOREGROUND, ShotDef } from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_fat", "tree_cone", "tree-high-round", "plant_bushLarge",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 128 - 128, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
const SUN_SHOT: Record<number, { az?: number; el?: number }> = {}; // locked look: day az75/el48, golden az6/el7 from lights.ts
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = D0 + dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const bx = (mat: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  mesh(boxGeo(V(x0, y0, z0), V(x1, y1, z1), 0), mat);
const sph = (mat: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
  const m = mesh(new THREE.SphereGeometry(r, 18, 14), mat, x, y, z); m.scale.set(sx, sy, sz); return m;
};
const cyl = (mat: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 16) =>
  mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z);
const cableBetween = (mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r = 0.045) => {
  const d = b.clone().sub(a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private pad = new THREE.Group(); private lab = new THREE.Group();
  private ocean = new THREE.Group(); private memorial = new THREE.Group();
  private space = new THREE.Group(); private home = new THREE.Group(); private capsules = new THREE.Group(); private memCaps = new THREE.Group(); private cradleG = new THREE.Group();
  private rocket = new THREE.Group(); private flame = new THREE.Group(); private smoke: THREE.Mesh[] = [];
  private capsuleOcean = new THREE.Group(); private parachute = new THREE.Group();
  private earth = new THREE.Group(); private arcG = new THREE.Group(); private hillG = new THREE.Group();
  private dial = new THREE.Group(); private needle = new THREE.Group();
  private flagG = new THREE.Group(); private starsMat: THREE.PointsMaterial | null = null;
  private pages: THREE.Mesh[] = []; private birds: THREE.Mesh[] = [];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph2 = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

const M = (key: string, color: string) => lam(key, () => ({ color }));
    const cream=M("cream","#f0d9a8"), white=M("white","#f7f2e4"), stone=M("stone","#b8ab94");
    const wood=lam("woodBeam",()=>({map:beam()})), planks=lam("planksHD",()=>({map:planksHD()}));
    const glass=M("glass","#7fb6c9"), red=M("red","#c0353a"), terra=M("terra","#b85c38");
    const grass=M("grass","#6f9a48"), sand=M("sand","#d9bd8a");
    const seaM=M("sea","#2e7ab8"), hillM=M("hill","#5d8a4a");
    const dark=M("dark","#3a2f28"), blue=M("blue","#2f5f8f");
    const yellow=M("yellow","#e8b93a"), green=M("green","#2f7a3e"), steel=M("steel","#8d949c");
    const concrete=M("concrete","#c9c2b2"), rocketW=M("rocketW","#f2ede0"), navyM=M("navyM","#2f4a7a");
    const orange=M("orange","#e8762c");

    // ---------- Jupiter rocket (shots 1,2,6,13,14) ----------
    {
      const K=this.rocket; K.position.set(0,0,-4.6);
      K.add(cyl(rocketW,1.05,1.15,7.6,0,5.3,0,24));
      K.add(cyl(dark,1.08,1.08,0.55,0,3.4,0,24));
      K.add(cyl(red,1.08,1.08,0.4,0,7.6,0,24));
      K.add(mesh(new THREE.ConeGeometry(1.05,2.6,24),rocketW,0,10.4,0));
      K.add(sph(glass,0.42,0,9.35,0.92,1,1,0.45)); // capsule window
      const ring=mesh(new THREE.TorusGeometry(0.44,0.09,8,24),steel,0,9.35,1.0); K.add(ring);
      for(let i=0;i<4;i++){const a=i*Math.PI/2+0.4;
        const fin=mesh(new THREE.ConeGeometry(0.72,1.9,4),red,0,1.15,0); fin.scale.set(0.22,1,1);
        fin.position.set(Math.cos(a)*1.3,1.15,Math.sin(a)*1.3); fin.rotation.y=-a; K.add(fin);}
      K.add(cyl(steel,0.55,0.8,0.8,0,1.15,0,16)); // engine bell
      // flame (HDR basic material for bloom), hidden until launch
      const F=this.flame; F.position.set(0,0.75,0);
      const flameMat=new THREE.MeshBasicMaterial({color:new THREE.Color(4.5,2.2,0.7),fog:false});
      const cone=mesh(new THREE.ConeGeometry(0.85,3.4,18),flameMat,0,-1.7,0); cone.rotation.x=Math.PI; cone.castShadow=false; F.add(cone);
      const core=mesh(new THREE.ConeGeometry(0.45,2.2,14),new THREE.MeshBasicMaterial({color:new THREE.Color(5,4,2),fog:false}),0,-1.1,0);
      core.rotation.x=Math.PI; core.castShadow=false; F.add(core);
      F.visible=false; K.add(F);
      R.add(K);
      for(let i=0;i<10;i++){const sm=sph(white,0.55,0,0,0,1,0.72,1); sm.castShadow=false; sm.visible=false; this.smoke.push(sm); R.add(sm);}
    }
    // ---------- launch pad / Cape Canaveral ----------
    {
      const G=this.pad;
      G.add(bx(grass,-45,-0.08,-16,45,0,22));
      G.add(bx(seaM,-60,-0.05,-52,60,0.02,-15)); // Atlantic
      for(let i=0;i<10;i++){const w=sph(white,1,-24+i*5.2,0.06,-19-(i%3)*3,1.7,0.1,0.5);w.castShadow=false;G.add(w);}
      G.add(bx(concrete,-7,0,-9,7,0.14,4)); // pad apron
      G.add(bx(concrete,-3.4,0.14,-6.4,3.4,0.75,-2.8)); // launch mount
      G.add(bx(wood,-3.6,0,2.0,3.6,0.55,3.6)); // viewing platform (monkeys)
      // gantry tower left of rocket
      const T=new THREE.Group(); T.position.set(-3.7,0,-4.6);
      for(const [x,z] of [[-0.8,-0.8],[0.8,-0.8],[-0.8,0.8],[0.8,0.8]] as const) T.add(bx(red,x-0.11,0,z-0.11,x+0.11,10.6,z+0.11));
      for(let i=0;i<6;i++){T.add(bx(red,-0.95,i*1.85+0.4,-0.95,0.95,i*1.85+0.62,0.95));
        const arm=bx(steel,0.8,i*1.85+1.2,-0.14,2.3,i*1.85+1.42,0.14); if(i>1&&i<5)T.add(arm);}
      T.add(bx(white,-1.05,10.6,-1.05,1.05,11.5,1.05));
      G.add(T);
      // blockhouse right
      const B=new THREE.Group(); B.position.set(8.6,0,-6);
      B.add(bx(cream,-2.6,0,-1.8,2.6,2.9,1.8)); B.add(bx(terra,-2.9,2.9,-2.0,2.9,3.35,2.0));
      B.add(bx(glass,-1.7,1.5,1.8,1.7,2.35,1.92)); B.add(bx(wood,-0.5,0,1.8,0.5,1.9,1.94));
      G.add(B);
      for(const sx of [-1,1]){G.add(cyl(steel,0.09,0.12,6.4,sx*6.4,3.2,-3.2,10));
        G.add(sph(yellow,0.3,sx*6.4,6.55,-3.2));} // floodlight poles
      const b=new Batch();
      for(const [x,z,h] of [[-11,-6,7],[11,-6,8],[-14,-11,9],[14,-11,7],[-9.5,4.5,6],[10,5,6.5]] as const) prop(b,kit,"tree_oak",x,0,z,h);
      for(let i=0;i<10;i++) prop(b,kit,i%3?"flower_redA":"flower_yellowA",-9+i*2,0,5.8+(i%2),0.55);
      b.build(G,false);
      R.add(G);
    }
    // ---------- lab: benches, cages, Kansas wheat / Peru leaves ----------
    {
      const G=this.lab;
      G.add(bx(planks,-16,-0.08,-9,16,0,16));
      G.add(bx(cream,-16,0,-8.6,16,9.5,-8.2));
      for(const sx of [-1,1]){G.add(bx(white,sx*8.5-1.7,3.0,-8.15,sx*8.5+1.7,6.6,-8.0));G.add(bx(glass,sx*8.5-1.45,3.25,-8.0,sx*8.5+1.45,6.35,-7.9));}
      G.add(bx(blue,-3.2,4.6,-8.15,3.2,7.0,-7.95)); // star-chart board (no text)
      for(let i=0;i<16;i++) G.add(sph(white,0.09,-2.8+(i*37%56)/10,5.0+(i*53%17)/10,-7.88,1,1,0.4));
      G.add(sph(yellow,0.42,1.9,6.35,-7.85,1,1,0.4)); // moon disc on chart
      for(const sx of [-1,1]){ // benches monkeys sit on (top y=0.95)
        G.add(bx(wood,sx*1.28-1.15,0.78,1.35,sx*1.28+1.15,0.95,3.05));
        G.add(bx(dark,sx*1.28-0.95,0,1.55,sx*1.28-0.75,0.78,2.85)); G.add(bx(dark,sx*1.28+0.75,0,1.55,sx*1.28+0.95,0.78,2.85));
        // cage behind each bench
        const C=new THREE.Group(); C.position.set(sx*4.6,0,-1.8);
        C.add(bx(steel,-1.5,0,-1.1,1.5,0.16,1.1)); C.add(bx(steel,-1.5,3.1,-1.1,1.5,3.28,1.1));
        for(let i=0;i<7;i++) C.add(cyl(steel,0.045,0.045,3.1,-1.35+i*0.45,1.63,1.08,6));
        for(const cx of [-1.48,1.48]) for(const cz of [-1.08,1.08]) C.add(cyl(steel,0.07,0.07,3.28,cx,1.64,cz,8));
        C.add(bx(terra,-0.7,0.16,0.2,0.7,0.55,0.95)); // cushion
        G.add(C);
      }
      // Kansas wheat sheaf left, Peru jungle leaves right
      for(let i=0;i<7;i++){const w=mesh(new THREE.ConeGeometry(0.16,2.6,7),yellow,-3.5+(i-3)*0.2,2.2,0.2); w.rotation.z=(i-3)*0.13; G.add(w);}
      G.add(cyl(terra,0.55,0.42,0.9,-3.5,0.45,0.2,12));
      for(let i=0;i<6;i++){const lf=sph(green,0.75,3.6+Math.cos(i*1.05)*0.65,2.0+Math.sin(i*1.05)*0.6,0.2,1.25,0.42,0.7); lf.rotation.z=i*1.05; G.add(lf);}
      G.add(cyl(terra,0.55,0.42,0.9,3.6,0.45,0.2,12));
      // jars / bottles on back counter
      G.add(bx(white,-6.5,0.95,-4.6,6.5,1.12,-3.4));
      const cols=["#6cc0f0","#e86e78","#8ad06a","#e8b93a","#b48ad0"];
      for(let i=0;i<5;i++){const x=-4.6+i*1.15; G.add(cyl(glass,0.3,0.3,1.0,x,1.62,-4.0,12)); G.add(cyl(M("liq"+i,cols[i]),0.24,0.24,0.55,x,1.4,-4.0,10));}
      R.add(G);
    }

    // ---------- flight capsules + sensor console (shot 4) ----------
    {
      const G=this.capsules;
      for(const sx of [-1,1]){
        const C=new THREE.Group(); C.position.set(sx*2.65,0,-1.3); C.scale.setScalar(0.88);
        C.add(cyl(rocketW,1.45,1.6,3.6,0,1.8,0,22));
        C.add(mesh(new THREE.ConeGeometry(1.45,1.4,22),steel,0,4.3,0));
        C.add(cyl(red,1.48,1.48,0.42,0,0.75,0,22));
        C.add(sph(glass,0.52,0,2.9,1.36,1,1,0.4));
        const ring=mesh(new THREE.TorusGeometry(0.54,0.09,8,24),steel,0,2.9,1.48); C.add(ring);
        
        G.add(C);
        G.add(cableBetween(dark,V(sx*1.9,2.0,-0.8),V(sx*0.4,1.7,-3.2),0.05));
        G.add(cableBetween(red,V(sx*2.8,1.5,-0.8),V(sx*0.9,1.7,-3.2),0.04));
      }
      // sensor console with dials + heartbeat trace board
      const S=new THREE.Group(); S.position.set(0,0,-3.6);
      S.add(bx(steel,-2.6,0,-0.6,2.6,1.7,0.6));
      S.add(bx(dark,-2.6,1.7,-0.6,2.6,3.1,0.35));
      for(let i=0;i<4;i++){const d=cyl(white,0.34,0.34,0.1,-1.8+i*1.2,2.55,0.42,18); d.rotation.x=Math.PI/2; S.add(d);
        S.add(bx(red,-1.84+i*1.2,2.55,0.48,-1.76+i*1.2,2.85,0.54));}
      for(let i=0;i<12;i++){const y=1.95+Math.abs(Math.sin(i*1.4))*0.34; S.add(sph(green,0.075,-2.1+i*0.38,y,0.42,1,1,0.4));}
      G.add(S);
      R.add(G);
    }
    // ---------- memorial / hospital: empty capsules, candles, cradle ----------
    {
      const G=this.memorial;
      G.add(bx(planks,-16,-0.08,-9,16,0,16));
      G.add(bx(cream,-16,0,-8.6,16,9.5,-8.2));
      for(const sx of [-1,1]){G.add(bx(white,sx*8.5-1.7,3.0,-8.15,sx*8.5+1.7,6.6,-8.0));G.add(bx(glass,sx*8.5-1.45,3.25,-8.0,sx*8.5+1.45,6.35,-7.9));}
      const MC=this.memCaps;
      for(let i=0;i<3;i++){const x=-2.7+i*2.7; // three empty capsules on stands
        MC.add(bx(wood,x-1.05,0,-1.9,x+1.05,0.85,-0.5));
        MC.add(cyl(rocketW,0.92,1.02,2.5,x,2.1,-1.2,20));
        MC.add(mesh(new THREE.ConeGeometry(0.92,1.1,20),steel,x,3.9,-1.2));
        MC.add(sph(glass,0.34,x,2.75,-0.32,1,1,0.4));
        const rib=bx(dark,x-0.16,1.35,-0.16,x+0.16,2.3,0.02); rib.rotation.z=0.5; MC.add(rib);
        // candle
        MC.add(cyl(white,0.13,0.15,0.55,x+1.45,0.28,0.6,10));
        const fl=sph(M("candleFlame","#ffb84a"),0.13,x+1.45,0.72,0.6,0.75,1.5,0.75); fl.castShadow=false; MC.add(fl);
      }
      G.add(MC);
      const CG=this.cradleG;
      // Able's empty contour cradle (shot 11, left) + Baker bench (right)
      const CR=new THREE.Group(); CR.position.set(-1.3,0,1.7); CR.rotation.y=0.25;
      CR.add(bx(steel,-1.25,0,-0.75,1.25,0.5,0.75));
      CR.add(bx(M("cradlePad","#a8c8d8"),-1.05,0.5,-0.6,1.05,0.95,0.6));
      CR.add(bx(white,-0.85,0.95,-0.45,0.1,1.25,0.45)); // folded blanket
      for(let i=0;i<4;i++) CR.add(bx(navyM,-0.95+i*0.55,0.92,-0.66,-0.7+i*0.55,1.06,0.66)); // straps
      CG.add(CR);
      CG.add(bx(wood,0.55,0.52,1.85,2.9,0.7,3.2)); // Baker bench top y=0.7
      CG.add(bx(dark,1.1,0,1.9,1.3,0.52,3.0)); CG.add(bx(dark,3.2,0,1.9,3.4,0.52,3.0));
      G.add(CG);
      for(let i=0;i<6;i++){const x=-3.6+i*1.45; G.add(sph(i%2?red:yellow,0.17,x,0.3,3.35)); G.add(cyl(green,0.04,0.04,0.42,x,0.1,3.35,6));} // flowers
      R.add(G);
    }
    // ---------- space: dark backdrop, stars, Earth, capsule, hill analogy ----------
    {
      const G=this.space;
      const back=mesh(new THREE.PlaneGeometry(90,60),new THREE.MeshBasicMaterial({color:"#141e42",fog:false}),0,10,-22);
      back.castShadow=false; back.receiveShadow=false; back.layers.set(NOINK); G.add(back);
      const n=420, pos=new Float32Array(n*3);
      for(let i=0;i<n;i++){pos[i*3]=-30+((i*73)%600)/10; pos[i*3+1]=-4+((i*97)%340)/10; pos[i*3+2]=-20+((i*31)%60)/10;}
      const sg=new THREE.BufferGeometry(); sg.setAttribute("position",new THREE.BufferAttribute(pos,3));
      this.starsMat=new THREE.PointsMaterial({color:"#ffffff",size:0.32,fog:false,transparent:true,opacity:0.95});
      const stars=new THREE.Points(sg,this.starsMat); stars.layers.set(NOINK); G.add(stars);
      const E=this.earth; E.position.set(0,-20.5,-19);
      E.add(sph(seaM,15,0,0,0));
      for(let i=0;i<9;i++){const a=-0.9+i*0.24;
        const c=sph(green,1.9+(i%3)*0.6,Math.sin(a)*12.8,Math.cos(a)*13.8,4.5-(i%3)*2,1.3,0.5,0.8); E.add(c);}
      for(let i=0;i<8;i++){const a=-1.0+i*0.28;
        const cl=sph(white,1.7,Math.sin(a)*13.4,Math.cos(a)*14.2,3.5-(i%2)*2.4,1.7,0.42,0.8); cl.castShadow=false; E.add(cl);}
      G.add(E);
      // floating capsule behind monkeys
      const CP=new THREE.Group(); CP.position.set(0,3.1,-6.2); CP.rotation.z=0.3; CP.scale.setScalar(0.82);
      CP.add(cyl(rocketW,1.5,1.65,3.4,0,0,0,22));
      CP.add(mesh(new THREE.ConeGeometry(1.5,1.7,22),steel,0,2.55,0));
      CP.add(cyl(red,1.53,1.53,0.45,0,-1.15,0,22));
      CP.add(sph(glass,0.55,0,0.85,1.42,1,1,0.4));
      G.add(CP);
      // hill + dotted arc (shot 8 analogy)
      const H=this.hillG;
      const hill=sph(hillM,7,0,-5.9,-9.5,1.5,0.72,0.8); H.add(hill);
      const hill2=sph(M("hill2","#6d9a52"),5.5,-9,-5.4,-10,1.4,0.68,0.8); H.add(hill2);
      const hill3=sph(M("hill3","#527a38"),5.5,9,-5.4,-10,1.4,0.68,0.8); H.add(hill3);
      G.add(H);
      const A=this.arcG;
      for(let i=0;i<=14;i++){const u=i/14, x=-7+u*14, y=1.1+Math.sin(u*Math.PI)*4.6;
        const d=sph(yellow,0.14,x,y,-3.4); d.castShadow=false; A.add(d);}
      const ball=sph(red,0.36,0,5.9,-3.4); A.add(ball);
      G.add(A);
      R.add(G);
    }
    // ---------- gravity gauge (shot 9) ----------
    {
      const D=this.dial; D.position.set(0,6.3,-5.6);
      const face=cyl(white,1.7,1.7,0.22,0,0,0,32); face.rotation.x=Math.PI/2; D.add(face);
      D.add(mesh(new THREE.TorusGeometry(1.7,0.14,10,40),dark,0,0,0.12));
      for(let i=0;i<=6;i++){const a=Math.PI*0.78-i*(Math.PI*0.56/6);
        D.add(bx(i>4?red:dark,Math.cos(a)*1.3-0.07,Math.sin(a)*1.3-0.07,0.14,Math.cos(a)*1.3+0.07,Math.sin(a)*1.3+0.07,0.24));}
      this.needle.position.set(0,0,0.2);
      this.needle.add(bx(red,-0.09,0,-0.04,0.09,1.38,0.04));
      D.add(this.needle); D.add(sph(dark,0.22,0,0,0.24));
      R.add(D);
    }
    // ---------- ocean splashdown + Navy ship ----------
    {
      const G=this.ocean;
      G.add(bx(seaM,-55,-0.35,-30,55,0,24));
      for(let i=0;i<16;i++){const w=sph(white,1,-26+i*3.6,0.05,-7-(i%4)*2.6,1.5,0.12,0.45);w.castShadow=false;G.add(w);}
      for(let i=0;i<10;i++){const w=sph(M("waveCap","#bfe0f4"),1,-20+i*4.4,0.05,5.5+(i%3)*2,1.3,0.11,0.4);w.castShadow=false;G.add(w);}
      // ship right-back
      const S=new THREE.Group(); S.position.set(8.2,0,-7.5); S.rotation.y=-0.35;
      S.add(bx(navyM,-4.6,0,-1.25,4.6,1.5,1.25));
      S.add(bx(red,-4.6,-0.35,-1.1,4.6,0.05,1.1));
      const bow=mesh(new THREE.ConeGeometry(1.25,2.6,4),navyM,5.7,0.75,0); bow.rotation.set(0,Math.PI/4,-Math.PI/2); S.add(bow);
      S.add(bx(white,-2.2,1.5,-0.95,1.6,3.5,0.95));
      S.add(bx(glass,-1.9,2.7,0.95,1.3,3.25,1.06));
      S.add(cyl(steel,0.09,0.12,4.6,2.6,3.6,0,10));
      S.add(bx(red,2.6,5.55,-0.04,4.1,6.25,0.04));
      S.add(cyl(dark,0.42,0.5,1.7,-3.2,2.9,0,12));
      G.add(S);
      // capsule bobbing centre (monkeys on top platform)
      const C=this.capsuleOcean; C.position.set(0,0,1.2);
      C.add(cyl(rocketW,1.85,2.05,2.6,0,0.55,0,22));
      C.add(mesh(new THREE.ConeGeometry(1.85,1.5,22),steel,0,2.6,0));
      C.add(cyl(orange,1.9,1.9,0.5,0,1.15,0,22));
      C.add(sph(glass,0.5,0,1.75,1.78,1,1,0.4));
      C.add(bx(wood,-3.4,0.25,0.9,3.4,0.42,2.6)); // raft platform
      G.add(C);
      const P=this.parachute; P.position.set(0,7.3,0.2); P.scale.setScalar(0.88);
      const canopy=mesh(new THREE.ConeGeometry(3.1,1.5,20),orange,0,0,0); canopy.scale.y=0.85; P.add(canopy);
      const canopy2=mesh(new THREE.ConeGeometry(2.15,1.15,20),white,0,0.28,0); P.add(canopy2);
      for(const sx of [-1,1]) for(const sz of [-0.6,0.6]) P.add(cableBetween(dark,V(sx*2.8,-0.65,sz),V(sx*0.5,-3.4,0.4),0.035));
      G.add(P);
      R.add(G);
    }
    // ---------- Huntsville home / museum (shot 12) ----------
    {
      const G=this.home;
      G.add(bx(grass,-45,-0.08,-16,45,0,22));
      G.add(bx(sand,-2.4,0,-6,2.4,0.04,12));
      const B=new THREE.Group(); B.position.set(0,0,-8.6);
      B.add(bx(cream,-7,0,-2,7,4.8,2)); B.add(bx(stone,-7.2,0,1.9,7.2,0.5,2.25));
      const roof=mesh(new THREE.ConeGeometry(7.4,2.7,4),lam("homeRoof",()=>({map:roofHD("#5d7a9a",false)})),0,6.1,0);
      roof.rotation.y=Math.PI/4; roof.scale.set(1.32,1,0.55); B.add(roof);
      for(let i=0;i<5;i++){const x=-5.4+i*2.7; if(Math.abs(x)<1.4) continue;
        B.add(bx(white,x-0.78,1.95,2.0,x+0.78,3.85,2.12)); B.add(bx(glass,x-0.62,2.1,2.12,x+0.62,3.7,2.2));}
      B.add(bx(wood,-0.95,0,2.0,0.95,3.2,2.18));
      G.add(B);
      // small rocket replica + Baker bench + letter stacks
      const MR=new THREE.Group(); MR.position.set(-8.8,0,-4.5);
      MR.add(cyl(rocketW,0.62,0.7,4.6,0,2.9,0,18)); MR.add(mesh(new THREE.ConeGeometry(0.62,1.5,18),red,0,5.95,0));
      MR.add(bx(concrete,-1.1,0,-1.1,1.1,0.6,1.1)); G.add(MR);
      G.add(bx(wood,-2.2,0.68,1.7,2.2,0.85,3.3));
      G.add(bx(dark,-1.9,0,1.9,-1.7,0.68,3.1)); G.add(bx(dark,1.7,0,1.9,1.9,0.68,3.1));
      for(const sx of [-1,1]) for(let i=0;i<5;i++)
        G.add(bx(i%2?white:cream,sx*3.3-0.62+(i%2)*0.12,i*0.24,2.0,sx*3.3+0.62+(i%2)*0.12,i*0.24+0.2,2.95));
      G.add(bx(blue,5.6,0,2.2,6.5,1.25,3.0)); G.add(bx(red,6.5,0.85,2.5,6.95,1.35,2.7)); // mailbox
      const b=new Batch();
      for(const [x,z,h] of [[-11,-6,7],[11,-6,8],[-9.5,4.5,6],[10,5,6.5]] as const) prop(b,kit,"tree_oak",x,0,z,h);
      for(let i=0;i<10;i++) prop(b,kit,i%3?"flower_redA":"flower_yellowA",-9+i*2,0,5.8+(i%2),0.55);
      b.build(G,false);
      R.add(G);
    }
    // ---------- US flag (stripes + canton, no text) ----------
    {
      const F=this.flagG; F.position.set(6.8,0,-3.6);
      F.add(cyl(steel,0.07,0.09,8.4,0,4.2,0,10));
      for(let i=0;i<7;i++) F.add(bx(i%2?white:red,0.1,6.35+i*0.27,-0.04,3.4,6.62+i*0.27,0.04));
      F.add(bx(navyM,0.1,7.43,-0.06,1.55,8.24,0.06));
      for(let r2=0;r2<3;r2++) for(let c2=0;c2<4;c2++) F.add(sph(white,0.07,0.32+c2*0.34,7.62+r2*0.26,0.08,1,1,0.4));
      R.add(F);
    }
    // ---------- falling letters + birds ----------
    {
      for(let i=0;i<12;i++){
        const pg=mesh(new THREE.PlaneGeometry(0.55,0.4),new THREE.MeshBasicMaterial({color:i%3?"#f7f2e4":"#e8d9b8",side:THREE.DoubleSide}));
        pg.castShadow=false; pg.layers.set(NOINK); this.pages.push(pg); R.add(pg);
      }
      for(let i=0;i<5;i++){
        const bd=mesh(new THREE.ConeGeometry(0.22,0.85,6),dark,0,0,0);
        bd.castShadow=false; this.birds.push(bd); R.add(bd);
      }
    }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], tau = s.tau(t), L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
      m.visible = [1,2,6,10,12,13,14].includes(id);
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;

    // ---- sets per shot ----
    this.pad.visible = [1,2,6,13,14].includes(id);
    this.rocket.visible = [1,2,6,13,14].includes(id);
    this.lab.visible = id===3 || id===4;
    this.capsules.visible = id===4;
    this.memorial.visible = id===5 || id===11;
    this.memCaps.visible = id===5;
    this.cradleG.visible = id===11;
    this.space.visible = id===7 || id===8 || id===9;
    this.ocean.visible = id===10;
    this.home.visible = id===12;
    this.dial.visible = id===9;
    this.flagG.visible = id===2 || id===12 || id===14;
    this.hillG.visible = id===8; this.arcG.visible = id===8;
    // rocket: launch rise on "roared" (25.962), gentle idle otherwise
    const alt = id===6 ? smooth((tau-25.962)/2.2)*9.5 : 0;
    this.rocket.position.y = alt;
    this.rocket.rotation.z = id===6 ? Math.sin(tau*7)*0.008*smooth((tau-25.962)/0.8) : 0;
    this.flame.visible = id===6 && tau>25.85;
    if(this.flame.visible) this.flame.scale.set(1+Math.sin(tau*31)*0.16,1+Math.sin(tau*23)*0.22,1);
    this.smoke.forEach((sm,i)=>{
      sm.visible = id===6 && tau>25.9;
      if(!sm.visible) return;
      const u=((tau-25.9)*0.34+i/10)%1;
      sm.position.set(Math.cos(i*2.4)*(1.4+u*6.5),0.45+u*1.9,-4.6+Math.sin(i*2.4)*(1.2+u*4));
      const sc=0.9+u*1.7; sm.scale.set(sc,sc*0.66,sc);
    });
    this.needle.rotation.z = id===9 ? 2.0-2.9*smooth((tau-40.2)/1.1) : 2.0;
    if(this.starsMat) this.starsMat.opacity = 0.82+0.18*Math.sin(tau*2.7);
    this.earth.rotation.y = tau*0.008;
    this.capsuleOcean.position.y = Math.sin(tau*1.7)*0.14;
    this.capsuleOcean.rotation.z = Math.sin(tau*1.3)*0.045;
    this.parachute.rotation.z = Math.sin(tau*1.1)*0.07;
    this.parachute.position.y = 7.3+Math.sin(tau*1.7+0.6)*0.18;
    this.flagG.rotation.y = Math.sin(t*1.6)*0.06;
    this.pages.forEach((pg,i)=>{
      pg.visible=id===12;
      if(!pg.visible) return;
      const cyc=((t*0.2)+i/12)%1;
      pg.position.set(-7+((i*53)%140)/10, 7.6-cyc*6.4, -1.5+((i*37)%30)/10);
      pg.rotation.set(t*(1.5+i%3), t*2+i, i*0.7);
    });
    this.birds.forEach((bd,i)=>{
      bd.visible=id===12||id===14;
      if(!bd.visible) return;
      const cyc=((t*0.07)+i/5)%1;
      bd.position.set(-16+cyc*32, 8.6+Math.sin(t*2+i*2)*0.35+(i%3)*0.6, -11-i*1.4);
      bd.rotation.set(0,0,-Math.PI/2+Math.sin(t*7+i)*0.25);
    });

    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right }, 0);
    splashFx(tau, st); sparkFx(tau, st, 0);
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}
