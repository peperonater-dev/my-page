/* 3D表示（Three.js r147）。照明は見た目の簡易シミュレーションで、照度の計算ではありません */
import { byType } from './catalog.js';
import { MATS, FLOORS, kelvin, hexRgb, mix, hsl } from './model.js';
const T = window.THREE;
/* 目の色順応を考えて、色温度の色を少し白に寄せる（見た目の近似） */
const kv = k => mix(kelvin(k), '#ffffff', .4);
if (T && T.ColorManagement) T.ColorManagement.legacyMode = false; // 色見本の16進カラーをsRGBとして正しく扱う

/* ---------- 乱数・テクスチャ ---------- */
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = seed => { let a = hash(seed); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const shade = (hex, f) => f > 0 ? mix(hex, '#ffffff', f) : mix(hex, '#000000', -f);
const TEX = new Map();
function canvasTex(kind, color, extra = '') {
  const key = kind + color + extra; if (TEX.has(key)) return TEX.get(key);
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), r = rng(key);
  g.fillStyle = color; g.fillRect(0, 0, N, N);
  if (kind === 'plank') { const rows = 8, h = N / rows; for (let i = 0; i < rows; i++) { let x = -r() * 300; while (x < N) { const L = 180 + r() * 260; g.fillStyle = shade(color, (r() - .5) * .14); g.fillRect(x, i * h, L, h); for (let k = 0; k < 6; k++) { g.strokeStyle = `rgba(60,35,15,${.05 + r() * .08})`; g.lineWidth = 1; g.beginPath(); const yy = i * h + r() * h; g.moveTo(x, yy); g.bezierCurveTo(x + L * .3, yy + (r() - .5) * 8, x + L * .7, yy + (r() - .5) * 8, x + L, yy); g.stroke(); } g.fillStyle = 'rgba(40,25,10,.35)'; g.fillRect(x, i * h, 1.5, h); x += L; } g.fillStyle = 'rgba(40,25,10,.3)'; g.fillRect(0, i * h, N, 1.5); } }
  else if (kind === 'herring') { const w = 32, L = 128; g.save(); g.translate(N / 2, N / 2); g.rotate(Math.PI / 4); for (let y = -N; y < N; y += w) for (let x = -N; x < N; x += L) { const dx = ((y / w) % 2) * L / 2; g.fillStyle = shade(color, (r() - .5) * .16); g.fillRect(x + dx, y, L - 1.5, w - 1.5); } g.restore(); g.fillStyle = 'rgba(0,0,0,.04)'; g.fillRect(0, 0, N, N); }
  else if (kind === 'tatami') { g.strokeStyle = 'rgba(80,90,30,.18)'; for (let y = 0; y < N; y += 3) { g.beginPath(); g.moveTo(0, y); g.lineTo(N, y); g.stroke(); } g.fillStyle = '#3d4a35'; g.fillRect(0, 0, N, 10); g.fillRect(0, 0, 10, N); }
  else if (kind === 'tile') { g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 3; for (let i = 0; i <= N; i += N / 2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, N); g.moveTo(0, i); g.lineTo(N, i); g.stroke(); } }
  else if (kind === 'stone' || kind === 'boucle') { const n = kind === 'stone' ? 2600 : 9000; for (let i = 0; i < n; i++) { g.fillStyle = r() > .5 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.10)'; const s = kind === 'stone' ? 1 + r() * 3 : 2 + r() * 3; g.beginPath(); g.arc(r() * N, r() * N, s, 0, 7); g.fill(); } }
  else if (kind === 'wood') { for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(50,30,10,${.04 + r() * .09})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const y = r() * N; g.moveTo(0, y); g.bezierCurveTo(N * .3, y + (r() - .5) * 30, N * .7, y + (r() - .5) * 30, N, y + (r() - .5) * 10); g.stroke(); } }
  else if (kind === 'weave') { for (let y = 0; y < N; y += 8) for (let x = 0; x < N; x += 8) { g.fillStyle = ((x + y) / 8) % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.06)'; g.fillRect(x, y, 8, 8); } }
  else if (kind === 'stripe') { for (let x = 0; x < N; x += 64) { g.fillStyle = extra || shade(color, -.35); g.fillRect(x, 0, 22, N); } }
  else if (kind === 'border') { g.strokeStyle = extra || shade(color, -.35); g.lineWidth = 26; g.strokeRect(40, 40, N - 80, N - 80); g.lineWidth = 6; g.strokeRect(84, 84, N - 168, N - 168); }
  else if (kind === 'check') { for (let y = 0; y < N; y += 64) for (let x = 0; x < N; x += 64) if (((x + y) / 64) % 2) { g.fillStyle = extra || shade(color, -.25); g.fillRect(x, y, 64, 64); } }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 8; TEX.set(key, t); return t;
}
function artTex(style, color, sub, seed) {
  const key = 'art' + style + color + seed; if (TEX.has(key)) return TEX.get(key);
  const W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), r = rng(key);
  const { h } = hsl(color), comp = `hsl(${(h + 180) % 360},35%,55%)`;
  g.fillStyle = '#f3efe7'; g.fillRect(0, 0, W, H);
  if (style === 'line') { g.strokeStyle = '#2b2523'; g.lineWidth = 6; g.beginPath(); g.moveTo(80, 380); for (let i = 0; i < 6; i++) g.bezierCurveTo(r() * W, r() * H, r() * W, r() * H, 80 + r() * 350, 80 + r() * 350); g.stroke(); g.fillStyle = color; g.beginPath(); g.arc(330, 170, 70, 0, 7); g.fill(); }
  else if (style === 'photo') { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, shade(color, .55)); gr.addColorStop(.6, shade(color, .15)); gr.addColorStop(1, shade(color, -.45)); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.fillStyle = shade(color, -.6); g.beginPath(); g.moveTo(0, H * .7); for (let x = 0; x <= W; x += 32) g.lineTo(x, H * .6 + r() * 60); g.lineTo(W, H); g.lineTo(0, H); g.fill(); }
  else { g.fillStyle = color; g.fillRect(40 + r() * 60, 60, 220 + r() * 80, 300 + r() * 80); g.fillStyle = comp; g.beginPath(); g.arc(320 + r() * 60, 300, 90 + r() * 40, 0, 7); g.fill(); g.fillStyle = '#2b2523'; g.fillRect(60, 420, 380, 10); g.fillStyle = shade(color, .45); g.fillRect(300, 60, 140, 120); }
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; TEX.set(key, t); return t;
}
function skyTex(time) {
  const key = 'sky' + time; if (TEX.has(key)) return TEX.get(key);
  const c = document.createElement('canvas'); c.width = 16; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  const S = { day: ['#9cc4e8', '#dbe9f3', '#eef0ea'], evening: ['#3a4f7a', '#e08a5c', '#f6c891'], night: ['#05070f', '#111a33', '#1d2540'] }[time];
  gr.addColorStop(0, S[0]); gr.addColorStop(.55, S[1]); gr.addColorStop(1, S[2]); g.fillStyle = gr; g.fillRect(0, 0, 16, 256);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; TEX.set(key, t); return t;
}

/* ---------- 3Dビュー ---------- */
const VIEWS = new Set();
let rafOn = false;
function loop() { VIEWS.forEach(v => v.tick()); requestAnimationFrame(loop); }
const ENV = { day: .5, evening: .3, night: .07 };
const EXPO = { day: 1.05, evening: 1.05, night: 1.2 };

export class View3D {
  constructor(el, opt = {}) {
    this.el = el; this.opt = opt; this.mats = new Map(); this.mode = 'orbit'; this.sel = null; this.groups = new Map();
    const R = this.R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.LinearToneMapping; R.physicallyCorrectLights = false;
    el.appendChild(R.domElement); R.domElement.style.display = 'block';
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(40, 1, .05, 120);
    const pm = new T.PMREMGenerator(R); this.env = pm.fromScene(new T.RoomEnvironment(), .04).texture; this.scene.environment = this.env; pm.dispose();
    this.ctl = new T.OrbitControls(this.cam, R.domElement); this.ctl.enableDamping = true; this.ctl.dampingFactor = .12; this.ctl.maxPolarAngle = Math.PI * .495;
    this.ctl.addEventListener('change', () => { this.need = true; if (!this.syncing && this.opt.onCam) this.opt.onCam(this); });
    this.room = new T.Group(); this.items = new T.Group(); this.lights = new T.Group(); this.scene.add(this.room, this.items, this.lights);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize();
    this.bindPointer(); VIEWS.add(this); if (!rafOn) { rafOn = true; requestAnimationFrame(loop); }
  }
  resize() { const w = this.el.clientWidth || 300, h = this.el.clientHeight || 200; this.R.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.need = true; }
  dispose() { VIEWS.delete(this); this.ro.disconnect(); this.ctl.dispose(); this.clear(this.room); this.clear(this.items); this.R.dispose(); this.R.forceContextLoss?.(); this.R.domElement.remove(); }
  clear(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material._own) o.material.dispose(); }); g.clear(); }
  tick() {
    if (this.anim) { const a = this.anim, t = Math.min(1, (performance.now() - a.t0) / a.dur), e = 1 - (1 - t) ** 3; this.cam.position.lerpVectors(a.p0, a.p1, e); this.ctl.target.lerpVectors(a.q0, a.q1, e); this.cam.fov = a.f0 + (a.f1 - a.f0) * e; this.cam.updateProjectionMatrix(); if (t >= 1) this.anim = null; this.need = true; if (this.opt.onCam && !this.syncing) this.opt.onCam(this); }
    if (this.ctl.update()) this.need = true;
    if (this.need) { this.need = false; this.R.render(this.scene, this.cam); }
  }
  /* ---------- 材質 ---------- */
  M(color, key = 'fabric', o = {}) {
    const k = color + key + (o.side || '') + (o.emis || '') + (o.tex || '') + (o.op || '') + (o.matte ? 'm' : '');
    if (this.mats.has(k)) return this.mats.get(k);
    const d = MATS[key] || MATS.fabric, p = { color, roughness: d.rough, metalness: d.metal };
    const tx = o.tex || d.tex; if (tx) { p.map = canvasTex(tx, color); p.color = '#ffffff'; }
    if (d.glass) { p.transparent = true; p.opacity = .22; p.color = '#dfe8ea'; }
    if (o.op) { p.transparent = true; p.opacity = o.op; }
    if (o.side) p.side = o.side;
    const m = o.matte ? new T.MeshPhysicalMaterial({ color: p.color, side: p.side ?? T.FrontSide, roughness: 1, metalness: 0, specularIntensity: 0 }) : new T.MeshStandardMaterial(p); if (o.side) m.shadowSide = T.DoubleSide; this.mats.set(k, m); return m;
  }
  setEnv(time) { const f = ENV[time] ?? .6; this.mats.forEach(m => { m.envMapIntensity = f; }); this.items.traverse(o => { if (o.material && o.material._own) o.material.envMapIntensity = f; }); }
  /* ---------- 組み立て ---------- */
  setPlan(p, opt = {}) {
    const first = !this.built || this.planKey !== p.id + ':' + p.room.w + 'x' + p.room.d; this.p = p; this.built = true; this.planKey = p.id + ':' + p.room.w + 'x' + p.room.d;
    this.clear(this.room); this.clear(this.items); this.lights.clear(); this.groups.clear();
    this.buildRoom(p); p.items.forEach(it => this.addItem(it)); this.buildLights(p); this.setEnv(p.light.time);
    this.R.toneMappingExposure = EXPO[p.light.time] * (0.85 + .15 * (p.light.bright ?? 1));
    this.applyBg(); this.highlight(this.sel);
    if (first) this.setView(this.mode, false);
    this.need = true;
  }
  applyBg() {
    const t = this.p?.light.time || 'day';
    if (this.mode === 'orbit' || this.mode === 'top') { const bg = this.opt.bg || '#ebe7e0'; this.scene.background = new T.Color(t === 'night' ? mix(bg, '#101014', .78) : t === 'evening' ? mix(bg, '#3a3140', .3) : bg); }
    else this.scene.background = skyTex(t);
  }
  X(x) { return x / 100 - this.p.room.w / 200; } Z(y) { return y / 100 - this.p.room.d / 200; }
  mesh(geo, mat, x = 0, y = 0, z = 0, parent) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; (parent || this.room).add(m); return m; }
  buildRoom(p) {
    const W = p.room.w / 100, D = p.room.d / 100, H = p.room.h / 100, F = FLOORS[p.floor] || FLOORS.oak;
    const ft = canvasTex(F.tex, F.color).clone(); ft.needsUpdate = true; const rep = F.tex === 'plank' ? 1 / .96 : F.tex === 'tatami' ? 1 / 1.82 : F.tex === 'tile' ? 1 / .6 : F.tex === 'herring' ? 1 / 1.4 : 1 / 1.5; ft.repeat.set(W * rep, D * rep);
    const fm = new T.MeshStandardMaterial({ map: ft, roughness: F.tex === 'tile' ? .25 : F.tex === 'plank' || F.tex === 'herring' ? .45 : .85, metalness: 0 }); fm._own = true; this.ownFloor = fm;
    const fl = this.mesh(new T.PlaneGeometry(W, D), fm); fl.rotation.x = -Math.PI / 2; fl.castShadow = false;
    const ce = this.mesh(new T.PlaneGeometry(W, D), this.M(p.ceil, 'fabric', { matte: 1 })); ce.rotation.x = Math.PI / 2; ce.position.y = H;
    /* 床下の厚み（外から見たときの模型らしさ） */
    const slab = this.mesh(new T.BoxGeometry(W + .24, .1, D + .24), this.M('#d8d2c8', 'stone')); slab.position.y = -.051; slab.castShadow = false;
    const WALLS = { N: { L: W, pos: (u, v) => [u - W / 2, v, -D / 2], ry: 0 }, S: { L: W, pos: (u, v) => [u - W / 2, v, D / 2], ry: Math.PI }, E: { L: D, pos: (u, v) => [W / 2, v, u - D / 2], ry: -Math.PI / 2 }, W: { L: D, pos: (u, v) => [-W / 2, v, u - D / 2], ry: Math.PI / 2 } };
    for (const side in WALLS) {
      const w = WALLS[side], col = p.accent?.side === side ? p.accent.color : p.wall, mat = this.M(col, 'fabric', { side: T.FrontSide, matte: 1 });
      mat.shadowSide = T.DoubleSide;
      const ops = p.openings.filter(o => o.wall === side).map(o => ({ ...o, u0: o.pos / 100, u1: (o.pos + o.width) / 100, v0: o.sill / 100, v1: Math.min(H, (o.sill + o.height) / 100) })).sort((a, b) => a.u0 - b.u0);
      const rects = []; let u = 0;
      for (const o of ops) { if (o.u0 > u) rects.push([u, o.u0, 0, H, 1]); if (o.v0 > 0) rects.push([o.u0, o.u1, 0, o.v0, 1]); if (o.v1 < H) rects.push([o.u0, o.u1, o.v1, H, 0]); u = Math.max(u, o.u1); }
      if (u < w.L) rects.push([u, w.L, 0, H, 1]);
      for (const [u0, u1, v0, v1, base] of rects) {
        if (u1 - u0 < .001 || v1 - v0 < .001) continue;
        const m = this.mesh(new T.PlaneGeometry(u1 - u0, v1 - v0), mat, ...w.pos((u0 + u1) / 2, (v0 + v1) / 2)); m.rotation.y = w.ry;
        if (base && v0 === 0) { const bb = this.mesh(new T.BoxGeometry(u1 - u0, .06, .012), this.M(shade(col, .4), 'plastic'), 0, 0, 0); const q = w.pos((u0 + u1) / 2, .03); bb.position.set(...q); bb.rotation.y = w.ry; bb.translateZ(.006); }
      }
      /* 壁の上端（模型のような縁取り） */
      const cap = this.mesh(new T.BoxGeometry(w.L + .24, .02, .12), this.M(shade(col, -.25), 'plastic')); cap.position.set(...w.pos(w.L / 2, H + .01)); cap.rotation.y = w.ry; cap.translateZ(-.06); cap.castShadow = false;
      const back = this.mesh(new T.PlaneGeometry(w.L + .24, H + .1), this.M(shade(col, -.06), 'fabric', { side: T.FrontSide })); back.position.set(...w.pos(w.L / 2, H / 2 - .05)); back.rotation.y = w.ry + Math.PI; back.translateZ(.12); back.castShadow = false; back.visible = false;
      for (const o of ops) this.buildOpening(p, o, w, H);
    }
  }
  buildOpening(p, o, w, H) {
    if (o.type === 'open') return; // 壁がないだけの開口（廊下などとつながっている所）
    const g = new T.Group(); const [cx, , cz] = w.pos((o.u0 + o.u1) / 2, 0); g.position.set(cx, 0, cz); g.rotation.y = w.ry; this.room.add(g);
    const ow = o.u1 - o.u0, oh = o.v1 - o.v0, fr = this.M(o.type === 'door' ? '#efebe3' : '#e9e6e1', 'plastic');
    const bar = (bw, bh, x, y, z = 0, m = fr, d = .08) => this.mesh(new T.BoxGeometry(bw, bh, d), m, x, y, z, g);
    bar(.05, oh + .05, -ow / 2 - .02, o.v0 + oh / 2); bar(.05, oh + .05, ow / 2 + .02, o.v0 + oh / 2); bar(ow + .09, .05, 0, o.v1 + .02);
    if (o.type === 'window') {
      bar(ow + .09, .04, 0, o.v0 - .02, .02, fr, .14); bar(.035, oh, 0, o.v0 + oh / 2, -.02, fr, .04);
      const gl = this.mesh(new T.PlaneGeometry(ow, oh), this.M('#dfe8ea', 'glass'), 0, o.v0 + oh / 2, -.03, g); gl.castShadow = false;
      const cs = p.curtain?.style || 'none', cc = p.curtain?.color || '#e7e1d6';
      if (cs === 'drape' || cs === 'sheer') {
        const rodY = Math.min(H - .04, o.v1 + .15), L = cs === 'drape' ? rodY - .02 : rodY - o.v0 + .1, panel = (pw, x, op) => {
          const geo = new T.PlaneGeometry(pw, L, 40, 1), pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) / pw * Math.PI * (pw * 14)) * .03); geo.computeVertexNormals();
          const m = this.mesh(geo, this.M(cc, cs === 'sheer' ? 'linen' : 'fabric', { side: T.DoubleSide, op }), x, rodY - L / 2, .12, g); if (op) m.castShadow = false; return m;
        };
        if (cs === 'drape') { const pw = Math.max(.3, ow * .32); panel(pw, -ow / 2 - pw / 2 + .12); panel(pw, ow / 2 + pw / 2 - .12); }
        else panel(ow + .2, 0, .55);
        this.mesh(new T.CylinderGeometry(.012, .012, ow + .6, 8), this.M('#2b2523', 'metal'), 0, rodY + .02, .12, g).rotation.z = Math.PI / 2;
      } else if (cs === 'blind') {
        const bh = oh * .45; for (let i = 0; i < 12; i++) this.mesh(new T.BoxGeometry(ow, .006, .05), this.M(cc, 'plastic'), 0, o.v1 - .03 - i * bh / 12, .05, g);
      }
    } else {
      const leaf = this.mesh(new T.BoxGeometry(ow - .01, oh - .01, .035), this.M('#b8a48c', 'wood'), 0, oh / 2, .02, g);
      this.mesh(new T.CylinderGeometry(.012, .012, .12, 10), this.M('#c9c2b6', 'metal'), (o.hinge === 'L' ? 1 : -1) * (ow / 2 - .08), 1.0, .06, g).rotation.x = Math.PI / 2;
    }
  }
  /* ---------- 家具 ---------- */
  addItem(it) {
    const g = new T.Group(); g.userData.id = it.id; this.place(g, it); this.items.add(g); this.groups.set(it.id, g);
    try { buildItem(this, g, it); } catch (e) { console.warn(e); }
    g.traverse(o => { if (o.isMesh) { o.castShadow = !byType(it.t).flat; o.receiveShadow = true; } });
  }
  place(g, it) { g.position.set(this.X(it.x), (it.z || 0) / 100, this.Z(it.y)); g.rotation.y = -(it.rot || 0) * Math.PI / 180; }
  moveItem(it) { const g = this.groups.get(it.id); if (!g) return; this.place(g, it); this.lights.children.forEach(l => { if (l.userData.id === it.id && l.userData.off) { const v = l.userData.off.clone().applyAxisAngle(new T.Vector3(0, 1, 0), g.rotation.y); l.position.copy(g.position).add(v); } }); if (this.sel === it.id) this.highlight(it.id); this.need = true; }
  /* ---------- 照明 ---------- */
  buildLights(p) {
    const W = p.room.w / 100, D = p.room.d / 100, H = p.room.h / 100, t = p.light.time, br = p.light.bright ?? 1, L = this.lights;
    const hemi = { day: ['#e3edf7', '#b9a58f', .42], evening: ['#f2c9a2', '#6b5a4c', .3], night: ['#1c2440', '#0d0b0a', .05] }[t];
    L.add(new T.HemisphereLight(hemi[0], hemi[1], hemi[2]));
    /* 窓の多い壁から日差しを入れる */
    const area = { N: 0, E: 0, S: 0, W: 0 }; p.openings.filter(o => o.type === 'window').forEach(o => area[o.wall] += o.width * o.height);
    const side = Object.keys(area).sort((a, b) => area[b] - area[a])[0], dir = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[side];
    if (t !== 'night' && area[side] > 0) {
      const s = new T.DirectionalLight(t === 'day' ? '#fff3e2' : '#ffad66', t === 'day' ? 1.05 : 1.1); const up = t === 'day' ? 4.5 : 1.6;
      s.position.set(dir[0] * 6 + (dir[1] ? 2.2 : 0), up, dir[1] * 6 + (dir[0] ? 2.2 : 0)); s.target.position.set(0, 0, 0); L.add(s, s.target);
      s.castShadow = true; s.shadow.mapSize.set(2048, 2048); const sc = s.shadow.camera, m = Math.max(W, D) * .9; sc.left = -m; sc.right = m; sc.top = m; sc.bottom = -m; sc.near = .5; sc.far = 20; s.shadow.bias = -.0004; s.shadow.normalBias = .02;
    }
    if (t === 'night') { const moon = new T.DirectionalLight('#7f93c9', .12); moon.position.set(dir[0] * 6, 3, dir[1] * 6); L.add(moon); }
    let shadows = t === 'day' ? 0 : 2;
    const dim = t === 'day' ? .3 : t === 'evening' ? .75 : 1;
    const point = (color, inten, x, y, z, id, off) => { const l = new T.PointLight(color, inten, 7.5, 2); l.position.set(x, y, z); if (shadows > 0) { l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.bias = -.004; l.shadow.radius = 4; shadows--; } l.userData = { id, off }; L.add(l); return l; };
    if (p.light.ceil) {
      const c = kv(p.light.ceilK || 4000), disk = new T.Mesh(new T.CylinderGeometry(.26, .28, .06, 40), new T.MeshStandardMaterial({ color: '#ffffff', emissive: c, emissiveIntensity: t === 'day' ? .4 : 1 })); disk.material._own = true; disk.position.set(0, H - .03, 0); this.room.add(disk);
      point(c, 1.05 * br * dim, 0, H - .25, 0, 'ceil');
      const fill = new T.PointLight(c, .35 * br * dim, 9, 2); fill.position.set(0, H * .55, 0); L.add(fill);
    }
    for (const it of p.items) {
      const c = byType(it.t); if (!c.light || it.on === false) continue;
      const g = this.groups.get(it.id); if (!g || !g.userData.lamp) continue;
      const off = g.userData.lamp.clone(), k = kv(it.k || c.light.k), pw = { floor: .95, table: .6, pendant: 1.25 }[c.light.kind] * br;
      const wp = off.clone().applyAxisAngle(new T.Vector3(0, 1, 0), g.rotation.y).add(g.position);
      point(k, pw * dim, wp.x, wp.y, wp.z, it.id, off);
    }
  }
  /* ---------- 選択・視点 ---------- */
  highlight(id) {
    this.sel = id; if (this.box) { this.scene.remove(this.box); this.box = null; }
    const g = id && this.groups.get(id); if (g) { const b = new T.Box3().setFromObject(g); this.box = new T.Box3Helper(b, new T.Color(this.opt.accent || '#2f4bd8')); this.scene.add(this.box); }
    this.need = true;
  }
  views(p = this.p) {
    const W = p.room.w / 100, D = p.room.d / 100, H = p.room.h / 100, V = (x, y, z) => new T.Vector3(x, y, z), out = {};
    const R = Math.max(W, D);
    out.orbit = { p: V(W * .55 + R * .35, R * 1.15 + 1, D * .6 + R * .75), t: V(0, .45, 0), f: 38 };
    out.top = { p: V(0.001, R * 2.2 + 2, .01), t: V(0, 0, 0), f: 34 };
    const door = p.openings.find(o => o.type === 'door');
    if (door) { const c = (door.pos + door.width / 2) / 100, s = door.wall, e = 1.55, ins = .35; const P = { N: V(c - W / 2, e, -D / 2 + ins), S: V(c - W / 2, e, D / 2 - ins), E: V(W / 2 - ins, e, c - D / 2), W: V(-W / 2 + ins, e, c - D / 2) }[s]; out.door = { p: P, t: V(-P.x * .6, 1.0, -P.z * .6), f: 62 }; }
    const sofa = p.items.find(i => /^sofa|^arm|^bed/.test(i.t));
    if (sofa) { const a = -(sofa.rot || 0) * Math.PI / 180, fx = -Math.sin(-a) * 0, fwd = V(Math.sin(-a) * -1, 0, Math.cos(a)); const f2 = new T.Vector3(0, 0, 1).applyAxisAngle(V(0, 1, 0), a); const P = V(this.X(sofa.x), 1.12, this.Z(sofa.y)).add(f2.clone().multiplyScalar(-.05)); out.sofa = { p: P, t: P.clone().add(f2.multiplyScalar(3)).setY(.95), f: 64 }; }
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], i) => { const P = V(sx * (W / 2 - .3), 1.55, sz * (D / 2 - .3)); out['c' + i] = { p: P, t: V(-sx * W * .25, .9, -sz * D * .25), f: 64 }; });
    return out;
  }
  setView(name, anim = true) {
    const V = this.views(), v = V[name] || V.orbit; this.mode = V[name] ? name : 'orbit'; this.applyBg();
    const eye = !['orbit', 'top'].includes(this.mode); this.ctl.minDistance = eye ? .05 : 1; this.ctl.maxDistance = 30; this.ctl.enablePan = true; this.ctl.rotateSpeed = eye ? .45 : .8;
    if (anim) this.anim = { t0: performance.now(), dur: 650, p0: this.cam.position.clone(), p1: v.p.clone(), q0: this.ctl.target.clone(), q1: v.t.clone(), f0: this.cam.fov, f1: v.f };
    else { this.cam.position.copy(v.p); this.ctl.target.copy(v.t); this.cam.fov = v.f; this.cam.updateProjectionMatrix(); }
    this.need = true;
  }
  follow(o) { this.syncing = true; this.cam.position.copy(o.cam.position); this.ctl.target.copy(o.ctl.target); this.cam.fov = o.cam.fov; this.cam.updateProjectionMatrix(); if (this.mode !== o.mode) { this.mode = o.mode; this.applyBg(); } this.ctl.update(); this.syncing = false; this.need = true; }
  snapshot() { this.R.render(this.scene, this.cam); return this.R.domElement.toDataURL('image/png'); }
  /* ---------- ポインタ（クリックで選択、ドラッグで床の上を移動） ---------- */
  ray(e) { const r = this.R.domElement.getBoundingClientRect(), v = new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), rc = new T.Raycaster(); rc.setFromCamera(v, this.cam); return rc; }
  floorPoint(e) { const rc = this.ray(e), hit = new T.Vector3(); if (!rc.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), hit)) return null; return { x: (hit.x + this.p.room.w / 200) * 100, y: (hit.z + this.p.room.d / 200) * 100 }; }
  pick(e) { const h = this.ray(e).intersectObjects(this.items.children, true)[0]; if (!h) return null; let o = h.object; while (o && !o.userData.id) o = o.parent; return o ? o.userData.id : null; }
  bindPointer() {
    const el = this.R.domElement; let down = null;
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || this.opt.readonly) return; const id = this.pick(e); down = { x: e.clientX, y: e.clientY, id, drag: false };
      if (id && id === this.sel && this.opt.onDrag) { const it = this.p.items.find(i => i.id === id), fp = this.floorPoint(e); if (it && fp && !byType(it.t).wall) { down.off = { x: it.x - fp.x, y: it.y - fp.y }; this.ctl.enabled = false; el.setPointerCapture(e.pointerId); } }
    });
    el.addEventListener('pointermove', e => {
      if (!down || !down.off) return; if (!down.drag && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) return;
      if (!down.drag) { down.drag = true; this.opt.onDragStart?.(down.id); }
      const fp = this.floorPoint(e); if (fp) this.opt.onDrag(down.id, fp.x + down.off.x, fp.y + down.off.y);
    });
    el.addEventListener('pointerup', e => {
      if (!down) return; this.ctl.enabled = true;
      if (down.drag) this.opt.onDragEnd?.(down.id); else if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) this.opt.onPick?.(down.id);
      down = null;
    });
  }
}

/* ---------- 家具のかたち ---------- */
function buildItem(V, g, it) {
  const c = byType(it.t), W = it.w / 100, D = it.d / 100, H = it.h / 100, col = it.color, sub = it.sub || c.sub, mk = it.mat || c.mat;
  const main = V.M(col, mk), subM = V.M(sub, ['metal', 'wood'].includes(MATS[mk]?.tex ? 'wood' : '') ? 'wood' : (c.sub === '#2b2523' || sub === '#2b2523' ? 'metal' : 'wood'));
  const box = (w, h, d, m, x, y, z) => V.mesh(new T.BoxGeometry(w, h, d), m, x, y, z, g);
  const cyl = (r1, r2, h, m, x, y, z, s = 24) => V.mesh(new T.CylinderGeometry(r1, r2, h, s), m, x, y, z, g);
  const legs = (w, d, h, m, r = .018, ins = .05) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(r, r * .8, h, m, sx * (w / 2 - ins), h / 2, sz * (d / 2 - ins), 10); };
  const soft = (w, h, d, m, x, y, z) => { const b = box(w, h, d, m, x, y, z); return b; };
  const t = c.t, white = V.M('#f4f1ec', 'fabric');
  const sofa = (n, w, d, z0 = 0) => {
    const lh = .08, bh = .2, arm = Math.min(.17, w * .12), bd = Math.min(.24, d * .28), seatTop = Math.min(.44, H * .55);
    legs(w, d, lh, subM, .02, .06); g.children.slice(-4).forEach(m => m.position.z += z0);
    box(w, bh, d, main, 0, lh + bh / 2, z0);
    const ch = seatTop - lh - bh, cw = (w - arm * 2) / n;
    for (let i = 0; i < n; i++) { soft(cw - .01, ch, d - bd - .02, main, -w / 2 + arm + cw * (i + .5), lh + bh + ch / 2, z0 + bd / 2); soft(cw - .02, Math.min(.4, H - seatTop - .02), .16, main, -w / 2 + arm + cw * (i + .5), seatTop + Math.min(.4, H - seatTop - .02) / 2, z0 - d / 2 + bd + .06).rotation.x = -.12; }
    box(w - arm * 2 + .001, H - lh - bh, bd, main, 0, lh + bh + (H - lh - bh) / 2, z0 - d / 2 + bd / 2);
    for (const s of [-1, 1]) box(arm, H * .74 - lh, d, main, s * (w / 2 - arm / 2), lh + (H * .74 - lh) / 2, z0);
  };
  if (t === 'sofa3') sofa(3, W, D);
  else if (t === 'sofa2') sofa(2, W, D);
  else if (t === 'arm') sofa(1, W, D);
  else if (t === 'sofaL') { const d0 = Math.min(.92, D); sofa(3, W, d0, -D / 2 + d0 / 2); const cw = Math.min(.8, W * .38), L = D - d0; if (L > .05) { box(cw, .28, L, main, W / 2 - cw / 2, .08 + .14, D / 2 - L / 2); soft(cw - .19, .14, L, main, W / 2 - cw / 2 - .085, .08 + .28 + .07, D / 2 - L / 2); box(.17, H * .74 - .08, L, main, W / 2 - .085, .08 + (H * .74 - .08) / 2, D / 2 - L / 2); legs(cw, L, .08, subM); g.children.slice(-4).forEach(m => { m.position.x += W / 2 - cw / 2; m.position.z += D / 2 - L / 2; }); } }
  else if (t === 'lounge') { const fr = V.M(sub, 'wood'); for (const s of [-1, 1]) { box(.04, .04, D, fr, s * (W / 2 - .03), .32, 0); cyl(.018, .018, .32, fr, s * (W / 2 - .03), .16, D / 2 - .06, 10); cyl(.018, .018, .5, fr, s * (W / 2 - .03), .25, -D / 2 + .08, 10); box(.04, .04, D * .7, fr, s * (W / 2 - .03), .56, 0); }
    soft(W - .1, .12, D * .62, main, 0, .38, D * .12).rotation.x = .08; const b = soft(W - .1, H - .3, .12, main, 0, .3 + (H - .3) / 2, -D / 2 + .16); b.rotation.x = -.28; }
  else if (t === 'ottoman') { legs(W, D, .08, subM); soft(W, H - .08, D, main, 0, .08 + (H - .08) / 2, 0); }
  else if (t === 'chair' || t === 'bench') { const sm = V.M(sub, MATS[mk]?.tex === 'wood' ? 'wood' : 'wood'); legs(W, D, .43, sm, .016, .035); box(W, .035, D, main, 0, .45, 0); if (t === 'chair') { for (const s of [-1, 1]) box(.03, H - .45, .03, sm, s * (W / 2 - .03), .45 + (H - .45) / 2, -D / 2 + .03); box(W, .12, .025, main, 0, H - .07, -D / 2 + .03); } }
  else if (t === 'dchair') { const m2 = V.M(sub, 'metal'); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, b = box(.3, .025, .04, m2, Math.cos(a) * .15, .04, Math.sin(a) * .15); b.rotation.y = -a; } cyl(.025, .025, .38, m2, 0, .23, 0, 12); soft(W - .04, .08, D - .06, main, 0, .46, .02); soft(W - .08, H - .55, .07, main, 0, .55 + (H - .55) / 2, -D / 2 + .06).rotation.x = -.08; }
  else if (t === 'stool') { const m2 = V.M(sub, 'wood'); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, l = cyl(.015, .015, H, m2, Math.cos(a) * W * .3, H / 2, Math.sin(a) * W * .3, 8); l.rotation.z = Math.cos(a) * .08; l.rotation.x = -Math.sin(a) * .08; } cyl(W / 2, W / 2, .035, main, 0, H - .02, 0, 32); }
  else if (['ctable', 'dtable', 'desk'].includes(t)) { box(W, .03, D, main, 0, H - .015, 0); legs(W, D, H - .03, V.M(sub, sub === '#2b2523' ? 'metal' : 'wood'), t === 'ctable' ? .02 : .022, .06); if (t === 'ctable') box(W - .12, .02, D - .12, main, 0, .1, 0); }
  else if (['ctround', 'dtround', 'side'].includes(t)) { cyl(W / 2, W / 2, .03, main, 0, H - .015, 0, 48); const sm = V.M(sub, sub === '#2b2523' ? 'metal' : 'wood'); cyl(.035, .045, H - .03, sm, 0, (H - .03) / 2, 0, 16); cyl(W * .22, W * .24, .02, sm, 0, .01, 0, 32); }
  else if (t === 'counter') { box(W, H - .04, D - .03, main, 0, (H - .04) / 2, .015); box(W + .02, .04, D, V.M(sub, 'stone'), 0, H - .02, 0); box(W - .02, .08, .005, V.M('#2b2523', 'plastic'), 0, .04, D / 2 + .005); }
  else if (t === 'tvboard' || t === 'cabinet' || t === 'chest' || t === 'night') { const lh = t === 'chest' ? .06 : .08; legs(W, D, lh, V.M('#2b2523', 'metal'), .012, .04); box(W, H - lh, D, main, 0, lh + (H - lh) / 2, 0); const dark = V.M(shade(col, -.35), 'plastic');
    if (t === 'tvboard') { for (let i = 1; i < 3; i++) box(.006, H - lh - .04, .004, dark, -W / 2 + W * i / 3, lh + (H - lh) / 2, D / 2 + .002); }
    else if (t === 'cabinet') { box(.006, H - lh - .04, .004, dark, 0, lh + (H - lh) / 2, D / 2 + .002); for (const s of [-1, 1]) box(.012, .12, .02, V.M('#c9c2b6', 'metal'), s * .04, lh + (H - lh) * .6, D / 2 + .01); }
    else { const n = t === 'night' ? 2 : 4; for (let i = 1; i < n; i++) box(W - .04, .006, .004, dark, 0, lh + (H - lh) * i / n, D / 2 + .002); for (let i = 0; i < n; i++) box(.12, .015, .02, V.M('#c9c2b6', 'metal'), 0, lh + (H - lh) * (i + .5) / n, D / 2 + .01); } }
  else if (t === 'tv') { box(W, H, .04, V.M('#111214', 'plastic'), 0, H / 2 + .06, 0); box(W - .02, H - .02, .003, V.M('#06070a', 'glass'), 0, H / 2 + .06, .022); for (const s of [-1, 1]) box(.05, .06, .2, V.M('#2b2523', 'metal'), s * W * .35, .03, 0); }
  else if (t === 'shelf' || t === 'lowshelf') { const th = .022, n = Math.max(2, Math.round(H / .36)); for (const s of [-1, 1]) box(th, H, D, main, s * (W / 2 - th / 2), H / 2, 0); for (let i = 0; i <= n; i++) box(W - th * 2, th, D, main, 0, Math.min(H - th / 2, .04 + i * (H - .04) / n), 0); box(W, H, .008, V.M(shade(col, -.15), 'wood'), 0, H / 2, -D / 2 + .004);
    const r = rng(it.id), BC = ['#2f3e57', '#a0604a', '#e7e1d6', '#6f7d64', '#2b2523', '#c9a3a0', '#d9a62e', '#9b8f80']; for (let i = 0; i < n; i++) { let x = -W / 2 + th + .02; const y0 = .04 + i * (H - .04) / n + th / 2, sh = (H - .04) / n - th - .03; const fill = W * (.35 + r() * .45); while (x < -W / 2 + fill) { const bw = .02 + r() * .025, bh = Math.min(sh, .18 + r() * .1); if (r() < .12) { x += .05; continue; } box(bw, bh, D * .75, V.M(BC[Math.floor(r() * BC.length)], 'paper'), x + bw / 2, y0 + bh / 2, .01); x += bw + .002; } if (r() > .4) cyl(.04, .05, .12, V.M('#e7e1d6', 'ceramic'), W / 2 - .12, y0 + .06, 0, 16); } }
  else if (t === 'bed1' || t === 'bed2') { const fr = V.M(sub, 'wood'); box(W, .26, D, fr, 0, .13, 0); box(W, .9, .06, fr, 0, .45, -D / 2 + .03); soft(W - .04, .2, D - .1, white, 0, .36, .02); soft(W + .02, .06, D * .62, main, 0, .48, D / 2 - D * .31 + .01); const n = W > 1.2 ? 2 : 1; for (let i = 0; i < n; i++) soft(W / n - .12, .12, .38, white, -W / 2 + W / n * (i + .5), .52, -D / 2 + .3); }
  else if (t === 'rug' || t === 'rugr') { const pat = it.pat || 'plain', m = pat === 'plain' ? main : V.M(col, mk, { tex: pat }); if (t === 'rugr') { const r = cyl(W / 2, W / 2, .012, m, 0, .006, 0, 56); r.scale.z = D / W; } else box(W, .012, D, m, 0, .006, 0); }
  else if (t === 'cushion') { const m = it.pat && it.pat !== 'plain' ? V.M(col, mk, { tex: it.pat }) : main; const b = soft(W, H, D, m, 0, H / 2, 0); b.rotation.x = -.18; b.scale.set(1, 1, 1); }
  else if (t === 'throw') { box(W, .025, D, main, 0, .012, 0).rotation.z = .05; }
  else if (t === 'flamp') { const m2 = V.M(sub, 'metal'); cyl(.15, .16, .02, m2, 0, .01, 0, 32); cyl(.011, .011, H - .3, m2, 0, (H - .3) / 2, 0, 8); lampShade(V, g, it, cyl(.2, .17, .3, null, 0, H - .15, 0, 32), H - .15); }
  else if (t === 'arc') { const m2 = V.M(sub, 'metal'); box(.3, .05, .3, V.M('#e7e1d6', 'stone'), 0, .025, -D / 2 + .15); const crv = new T.CatmullRomCurve3([new T.Vector3(0, .05, -D / 2 + .15), new T.Vector3(0, H * .7, -D / 2 + .1), new T.Vector3(0, H, -D * .1), new T.Vector3(0, H * .92, D / 2 - .15)]); V.mesh(new T.TubeGeometry(crv, 40, .012, 8), m2, 0, 0, 0, g); lampShade(V, g, it, (() => { const m = V.mesh(new T.SphereGeometry(.2, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), null, 0, H * .86, D / 2 - .15, g); return m; })(), H * .8, D / 2 - .15); }
  else if (t === 'tlamp') { cyl(W * .32, W * .25, H * .45, V.M(sub, 'ceramic'), 0, H * .225, 0, 24); cyl(.008, .008, H * .2, V.M('#c9c2b6', 'metal'), 0, H * .55, 0, 6); lampShade(V, g, it, cyl(W * .42, W * .5, H * .38, null, 0, H * .78, 0, 32), H * .74); }
  else if (t === 'pendant') { const ceil = V.p.room.h / 100 - (it.z || 0) / 100; cyl(.004, .004, Math.max(.05, ceil - H), V.M('#2b2523', 'plastic'), 0, H + (ceil - H) / 2, 0, 6); cyl(.05, .05, .03, V.M(sub, 'metal'), 0, ceil - .015, 0, 16); lampShade(V, g, it, (() => V.mesh(new T.SphereGeometry(W / 2, 32, 16, 0, Math.PI * 2, 0, Math.PI * .55), null, 0, 0, 0, g))(), H * .3); g.children[g.children.length - 1].scale.y = H / (W / 2) * .9; g.children[g.children.length - 1].position.y = H * .1; }
  else if (t.startsWith('plant')) { const r = rng(it.id), potH = Math.min(.38, H * .3), pr = W * .3, pot = V.M(sub, it.pot || 'ceramic'); cyl(pr, pr * .82, potH, pot, 0, potH / 2, 0, 28); cyl(pr * .95, pr * .95, .01, V.M('#3b2a20', 'fabric'), 0, potH - .01, 0, 28); const leaf = V.M(col, 'fabric'), dark = V.M(shade(col, -.25), 'fabric'), n = t === 'plantL' ? 34 : t === 'plantM' ? 22 : 12;
    if (t === 'plantL') cyl(.015, .02, H * .55, V.M('#6b5a44', 'wood'), 0, potH + H * .27, 0, 8);
    for (let i = 0; i < n; i++) { const hh = potH + (H - potH) * (t === 'plantL' ? .35 + r() * .62 : .15 + r() * .8), a = r() * Math.PI * 2, rad = W * (.12 + r() * .32) * (t === 'plantS' ? 1.2 : 1), ls = (t === 'plantS' ? .05 : t === 'plantM' ? .09 : .12) * (.7 + r() * .6); const m = V.mesh(new T.SphereGeometry(1, 10, 6), r() > .5 ? leaf : dark, Math.cos(a) * rad, hh, Math.sin(a) * rad, g); m.scale.set(ls * .55, ls * .08, ls); m.rotation.set(-.4 - r() * .6, -a + Math.PI / 2, (r() - .5) * .8); } }
  else if (t === 'art' || t === 'artv') { box(W, H, .03, V.M(sub, 'wood'), 0, H / 2, -D / 2 + .015); const pl = new T.Mesh(new T.PlaneGeometry(W - .06, H - .06), new T.MeshStandardMaterial({ map: artTex(it.art || c.art, col, sub, it.id), roughness: .85 })); pl.material._own = true; pl.position.set(0, H / 2, -D / 2 + .032); g.add(pl); }
  else if (t === 'mirror') { const gg = new T.Group(); gg.position.z = -D / 2 + .06; gg.rotation.x = -.07; g.add(gg); const fr = new T.Mesh(new T.BoxGeometry(W, H, .03), V.M(sub, 'metal')); fr.position.y = H / 2; gg.add(fr); const mr = new T.Mesh(new T.PlaneGeometry(W - .05, H - .05), new T.MeshStandardMaterial({ color: '#dfe6ea', metalness: 1, roughness: .04 })); mr.material._own = true; mr.position.set(0, H / 2, .016); gg.add(mr); }
  else if (t === 'wshelf') { box(W, .025, D, main, 0, 0, 0); box(.04, .02, .06, V.M('#2b2523', 'metal'), -W / 2 + .1, .03, 0); cyl(.035, .04, .14, V.M('#c8553d', 'ceramic'), W * .25, .085, 0, 16); for (let i = 0; i < 4; i++) box(.025, .18 - i * .01, D * .7, V.M(['#2f3e57', '#e7e1d6', '#a0604a', '#6f7d64'][i], 'paper'), -W * .2 + i * .027, .1, 0); }
  else if (t === 'vase') { const pts = []; for (let i = 0; i <= 10; i++) { const y = i / 10 * H; pts.push(new T.Vector2(W / 2 * (.55 + .45 * Math.sin(Math.PI * (i / 10) * .9 + .2)), y)); } V.mesh(new T.LatheGeometry(pts, 28), main, 0, 0, 0, g); }
  else if (c.struct) { const h = (V.p?.room.h || 240) / 100; box(W, h, D, V.M(V.p?.wall || col, 'fabric', { matte: 1 }), 0, h / 2, 0); }
  else box(W, H, D, main, 0, H / 2, 0);
}
function lampShade(V, g, it, mesh, ly, lz = 0) {
  const c = byType(it.t), on = it.on !== false, t = V.p.light.time, k = kv(it.k || c.light.k);
  const m = new T.MeshStandardMaterial({ color: it.color, roughness: .9, side: T.DoubleSide, emissive: on ? k : '#000000', emissiveIntensity: on ? (t === 'night' ? .95 : t === 'evening' ? .7 : .25) : 0, transparent: true, opacity: .96 });
  m._own = true; mesh.material = m; mesh.castShadow = false; g.userData.lamp = new T.Vector3(0, ly, lz);
}
