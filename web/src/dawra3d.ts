// Dawra en 3D temps réel. Le modèle vient de mascotte/web3d.py ; ses couches de déchets et de terre montent avec l'étape (0 accueil, 1 endormie, 2 réveillée, 3 germe, 4 fleur).
import { AmbientLight, Box3, CanvasTexture, Color, DirectionalLight, Group, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, type MeshStandardMaterial, type Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const PIVOTS: Record<string, [number, number, number]> = { corps: [0, 0, 0], joues: [0, 0, 0], jambes: [0, -1.2, 0], bras_g: [-1.16, .06, 0], bras_d: [1.16, .06, 0], yeux: [0, .2, .5], clin: [0, .2, .5], dort: [0, .1, .5], bouche: [0, -.04, .5], petite_bouche: [0, -.06, .5], plante: [0, 1.24, 0], bourgeon: [0, 1.24, 0], fleur: [0, 1.76, .1], dechets: [0, -1, .45], cailloux: [0, -.5, .45] };
const ITEMS = ['pomme', 'feuille', 'oeuf', 'carotte'];
//                    accueil endormie réveillée germe  fleur
const FOOD =          [-.7,   -1.7,    -.7,      -.7,   -.7];
const EARTH =         [-.26,  -1.7,    -1.1,     -.26,  -.26];
const PLANT =         [1,     0,       0,        .7,    1];
const BLOOM =         [1,     0,       0,        0,     1];
const BUD =           [0,     0,       1,        0,     0];
const STONES =        [1,     0,       0,        1,     1];
const BELLY =         [1,     0,       1,        1,     1];
const TOP = ['#1c9c60', '#cfe3d2', '#7cc596', '#38a86b', '#1c9c60'].map((c) => new Color(c));
const { clamp, lerp, damp, smoothstep } = MathUtils;
const at = (a: number[], s: number) => { const i = clamp(Math.floor(s), 0, 3); return lerp(a[i], a[i + 1], clamp(s - i, 0, 1)); };
const back = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);

type Flying = { o: Group; home: Vector3; floor: Vector3; spin: number; seed: number };
type Bit = { o: Group; v: Vector3; life: number };

export class DawraScene {
  /** Étape voulue et place à l'écran : -1 à 1 en largeur et en hauteur, puis taille. */
  target = { stage: 0, x: 0, y: 0, size: 1 };
  private r; private scene = new Scene(); private cam = new PerspectiveCamera(21.2, 1, 1, 60); private root = new Group(); private body = new Group(); private p: Record<string, Group> = {}; private items: Flying[] = []; private bits: Bit[] = []; private leaf?: Group;
  private u = { uFood: { value: -.7 }, uEarth: { value: -.26 }, uTop: { value: TOP[0].clone() }, uM: { value: new Matrix4() } };
  private arms: MeshStandardMaterial[] = []; private hands: MeshStandardMaterial[] = [];
  private s = 0; private pos = new Vector3(); private size = 1; private yaw = 0; private pitch = 0; private look = { x: 0, y: 0 }; private drag?: { x: number; yaw: number; moved: boolean }; private turn = 0; private hopT = 9; private blinkAt = 2.4; private last = 0; private raf = 0; private visible = true; private seen; private obs; private shadow: Mesh; private step = 0; private off: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, private ready: () => void) {
    this.r = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); this.r.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    const pm = new PMREMGenerator(this.r); this.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; this.scene.environmentIntensity = .34; pm.dispose();
    const key = new DirectionalLight('#fff6e4', 1.9); key.position.set(-3, 6, 6); const rim = new DirectionalLight('#eaffd8', 1.2); rim.position.set(3, 4, -5); this.scene.add(key, rim, new AmbientLight('#e4ffe9', .5), this.root); this.root.add(this.body);
    this.cam.position.set(0, 1.5, 13.2); this.cam.lookAt(0, .3, 0);
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, '#0a0a0578'); gr.addColorStop(1, '#0a0a0500'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    this.shadow = new Mesh(new PlaneGeometry(4.6, 2.3), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = -1.76; this.root.add(this.shadow);
    new GLTFLoader().load('/3d/dawra.glb', (m) => { this.build(m.scene); this.ready(); });
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K, f: (e: WindowEventMap[K]) => void) => { t.addEventListener(k, f as EventListener); this.off.push(() => t.removeEventListener(k, f as EventListener)); };
    on(window, 'pointermove', (e) => { this.look.x = (e.clientX / innerWidth) * 2 - 1; this.look.y = (e.clientY / innerHeight) * 2 - 1; if (this.drag) { const d = e.clientX - this.drag.x; if (Math.abs(d) > 5) this.drag.moved = true; this.turn = this.drag.yaw + d * .011; } });
    on(canvas, 'pointerdown', (e) => { if (this.near(e)) { this.drag = { x: e.clientX, yaw: this.turn, moved: false }; canvas.style.cursor = 'grabbing'; } });
    on(window, 'pointerup', () => { if (this.drag && !this.drag.moved) this.hop(); if (this.drag) this.turn = MathUtils.euclideanModulo(this.turn + Math.PI, Math.PI * 2) - Math.PI; this.drag = undefined; canvas.style.cursor = ''; });
    on(canvas, 'pointermove', (e) => { if (!this.drag) canvas.style.cursor = this.near(e) ? 'grab' : ''; });
    this.obs = new ResizeObserver(() => this.resize()); this.obs.observe(canvas.parentElement!); this.resize();
    this.seen = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible && !this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); } }); this.seen.observe(canvas);
  }
  private near(e: PointerEvent) { const b = this.canvas.getBoundingClientRect(); const v = this.root.position.clone().project(this.cam); const x = b.left + ((v.x + 1) / 2) * b.width, y = b.top + ((1 - v.y) / 2) * b.height; return Math.hypot(e.clientX - x, e.clientY - y) < b.height * .24 * this.size; }
  private resize() { const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!; if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  private build(m: Object3D) {
    m.updateMatrixWorld(true);
    for (const o of [...m.children]) {
      const n = o.name;
      if (ITEMS.includes(n)) { const g = new Group(); const b = new Box3().setFromObject(o).getCenter(new Vector3()); g.add(o); o.position.sub(b); this.p[n] = g; continue; }
      const g = new Group(); g.position.set(...(PIVOTS[n] ?? [0, 0, 0])); this.body.add(g); g.updateMatrixWorld(true); g.attach(o); this.p[n] = g;
      o.traverse((x) => { const me = x as Mesh; if (!me.isMesh) return; if (n === 'corps') { this.u.uM.value.copy(me.matrixWorld); me.material = this.skin(); } else if (n.startsWith('bras')) { const old = (me.material as MeshStandardMaterial).clone(); me.material = old; const h = { h: 0, s: 0, l: 0 }; old.color.getHSL(h); (h.l > .25 ? this.hands : this.arms).push(old); } });
    }
    this.leaf = this.p.feuille;
    const homes: [string, number, number, number][] = [['pomme', -1.75, 2.05, -.8], ['feuille', -1.25, 2.75, -1.5], ['oeuf', -1.95, -1.6, .4], ['carotte', 2.6, 1.75, -.8], ['feuille', 1.75, 2.5, -1.8], ['pomme', 2.45, -1.25, .9], ['oeuf', 2.75, .55, -1], ['feuille', -2.2, -1.95, 1], ['carotte', -1.9, .95, -2.6], ['feuille', 2.9, 2.6, -2.4]];
    homes.forEach(([n, x, y, z], i) => { const o = this.p[n].clone(); const a = (i / homes.length) * Math.PI * 2; this.root.add(o); this.items.push({ o, home: new Vector3(x, y, z), floor: new Vector3(Math.cos(a) * 2.25, -1.45, Math.sin(a) * 1.1 + .5), spin: (i % 2 ? 1 : -1) * (.3 + (i % 3) * .14), seed: i * 1.7 }); });
  }
  /** Corps : la limite ondulée de chaque couche est calculée dans le shader. */
  private skin() {
    const m = new MeshPhysicalMaterial({ roughness: .36, clearcoat: .4, clearcoatRoughness: .22 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uM; varying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = (uM * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uFood, uEarth; uniform vec3 uTop; varying vec3 vB; float soil;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float a = smoothstep(-.008, .008, vB.y - uFood - .045 * sin(vB.x * 5. + 2.));
float b = smoothstep(-.008, .008, vB.y - uEarth - .05 * sin(vB.x * 4.2 + .6));
vec3 terre = mix(vec3(.095,.034,.0095), vec3(.205,.087,.03), smoothstep(.35,.68, .65*n3(vB*9.) + .35*n3(vB*24.)));
soil = a * (1. - b); diffuseColor.rgb = mix(vec3(.871,.381,.042), mix(terre, uTop, b), a);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .92, soil);').replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - soil;');
    };
    return m;
  }
  hop() {
    if (this.hopT < .75) return; this.hopT = 0;
    if (this.leaf) for (let i = 0; i < 12; i++) { const o = this.leaf.clone(); o.scale.setScalar(.34); o.position.set((Math.random() - .5) * 1.2, 1.2, .4); this.root.add(o); this.bits.push({ o, v: new Vector3((Math.random() - .5) * 5.4, 2.6 + Math.random() * 3.2, (Math.random() - .3) * 3), life: 1.7 }); }
  }
  private loop = (now: number) => {
    if (!this.visible) { this.raf = 0; return; }
    this.raf = requestAnimationFrame(this.loop); const dt = Math.min(.05, (now - this.last) / 1000); this.last = now; const t = now / 1000; const { p, u } = this; if (!p.corps) return;
    this.s = damp(this.s, this.target.stage, 5, dt); const s = this.s; const near = Math.round(s); if (near !== this.step) { if (near >= 2 && near > this.step) this.hop(); this.step = near; }
    // Place à l'écran
    const H = 4.94, W = H * this.cam.aspect; this.size = damp(this.size, this.target.size, 4, dt); this.pos.x = damp(this.pos.x, this.target.x * W / 2, 4, dt); this.pos.y = damp(this.pos.y, this.target.y * H / 2, 4, dt);
    this.root.position.set(this.pos.x, this.pos.y + .25, 0); this.root.scale.setScalar(this.size);
    // Corps, couches, plante
    const sleep = 1 - smoothstep(Math.abs(s - 1), .3, .62); const awake = 1 - sleep;
    u.uFood.value = at(FOOD, s); u.uEarth.value = at(EARTH, s); const i = clamp(Math.floor(s), 0, 3); u.uTop.value.copy(TOP[i]).lerp(TOP[i + 1], clamp(s - i, 0, 1));
    this.arms.forEach((m) => m.color.copy(u.uTop.value).multiplyScalar(.72)); this.hands.forEach((m) => m.color.copy(u.uTop.value).lerp(new Color('#ffffff'), .14));
    const show = (n: string, v: number) => { const k = back(v); p[n].visible = k > .01; p[n].scale.setScalar(Math.max(k, .001)); };
    show('plante', at(PLANT, s)); show('fleur', clamp(at(BLOOM, s) * 2 - 1, 0, 1)); show('bourgeon', clamp(at(BUD, s) * 2 - 1, 0, 1)); show('cailloux', at(STONES, s)); show('dechets', clamp(at(BELLY, s) * 2 - 1, 0, 1)); p.fleur.position.y = 1.24 + .52 * Math.max(.01, at(PLANT, s));
    const sway = Math.sin(t * 1.5) * .05; p.plante.rotation.z = sway; p.fleur.rotation.z = sway + Math.sin(t * .8) * .1; p.fleur.position.x = -sway * .5; p.bourgeon.rotation.z = sway * 2;
    // Visage
    if (t > this.blinkAt + .13) this.blinkAt = t + 2 + Math.random() * 3; const blink = t > this.blinkAt || this.hopT < .5; const open = awake > .5;
    p.dort.visible = p.petite_bouche.visible = !open; p.clin.visible = open && blink; p.yeux.visible = open && !blink; p.bouche.visible = open; p.bouche.scale.setScalar(this.hopT < .7 ? 1.25 : 1);
    p.yeux.position.x = damp(p.yeux.position.x, this.look.x * .05, 6, dt); p.yeux.position.y = damp(p.yeux.position.y, .2 - this.look.y * .035, 6, dt);
    // Orientation : elle regarde le curseur, et on peut la faire tourner
    if (!this.drag) this.turn = damp(this.turn, 0, 1.6, dt);
    const side = -clamp(this.pos.x / (W / 2), -1, 1) * .34; this.yaw = damp(this.yaw, (side + this.look.x * .28) * awake + .15 * sleep, 4, dt); this.pitch = damp(this.pitch, this.look.y * .12 * awake + .1 * sleep, 4, dt); this.body.rotation.set(this.pitch, this.yaw + this.turn, Math.sin(t * 1.1) * .025);
    // Saut, respiration, salut
    this.hopT += dt; const j = this.hopT < .75 ? this.hopT / .75 : 0; const up = Math.sin(j * Math.PI); const squash = j ? (j < .15 ? 1 - j : j > .88 ? .9 + (1 - j) * .8 : 1 + up * .07) : 1 + Math.sin(t * (sleep ? 1.3 : 2.2)) * .012;
    this.body.position.y = up * .6 - (1 - Math.min(1, squash)) * 1.5; this.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash)); this.shadow.scale.setScalar(1 - up * .35);
    const wave = 1 - smoothstep(s, .15, .6); const cheer = Math.max(up, 0); p.bras_d.rotation.z = Math.max((2.05 + Math.sin(t * 6.5) * .24) * wave, cheer * 1.9) + Math.sin(t * 1.7) * .04; p.bras_g.rotation.z = -cheer * 1.9 - Math.sin(t * 1.7 + 1) * .04;
    p.jambes.rotation.x = up * .3;
    // Déchets : ils flottent, tombent autour d'elle, puis entrent dans le corps
    for (const f of this.items) {
      const fall = smoothstep(s, .1, .95), eat = clamp((s - 1.05 - (f.seed % 1.3) * .22) / .55, 0, 1); f.o.visible = eat < 1; if (!f.o.visible) continue;
      const x = f.home.x * clamp(this.cam.aspect / 1.4, .72, 1), y = f.home.y + Math.sin(t * .7 + f.seed) * .16;
      const k = fall * fall; f.o.position.set(lerp(x, f.floor.x, fall), lerp(y, f.floor.y, k), lerp(f.home.z, f.floor.z, fall)); f.o.position.lerp(new Vector3(0, -.95, .45), eat); f.o.position.y += Math.sin(eat * Math.PI) * 1.9;
      f.o.rotation.set(t * f.spin * (1 - fall) + f.seed, t * f.spin * .7 * (1 - fall) + f.seed * 2, f.seed + eat * 5); f.o.scale.setScalar((1 - eat * .75) * .92);
    }
    this.bits = this.bits.filter((b) => { b.life -= dt; b.v.y -= 6.5 * dt; b.v.multiplyScalar(1 - .9 * dt); b.o.position.addScaledVector(b.v, dt); b.o.rotation.x += 5 * dt; b.o.rotation.z += 4 * dt; b.o.scale.setScalar(.34 * clamp(b.life * 2, 0, 1)); if (b.life > 0) return true; this.root.remove(b.o); return false; });
    this.r.render(this.scene, this.cam);
  };
  dispose() { cancelAnimationFrame(this.raf); this.visible = false; this.obs.disconnect(); this.seen.disconnect(); this.off.forEach((f) => f()); this.scene.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }); this.r.dispose(); }
}
