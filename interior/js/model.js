/* インテリア実験室 — データ・色・保存のしくみ */
export const uid = () => Math.random().toString(36).slice(2, 9);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clone = o => JSON.parse(JSON.stringify(o));
export const yen = n => '¥' + Math.round(n || 0).toLocaleString('ja-JP');

/* ---------- 色 ---------- */
export function hexRgb(h) { h = String(h || '#888').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export const rgbHex = (r, g, b) => '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
export function hsl(hex) { let [r, g, b] = hexRgb(hex).map(v => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return { h, s, l }; }
export function lab(hex) {
  const f = v => { v /= 255; return v > .04045 ? ((v + .055) / 1.055) ** 2.4 : v / 12.92; };
  const [r, g, b] = hexRgb(hex).map(f);
  let x = (r * .4124 + g * .3576 + b * .1805) / .95047, y = r * .2126 + g * .7152 + b * .0722, z = (r * .0193 + g * .1192 + b * .9505) / 1.08883;
  const p = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = p(x); y = p(y); z = p(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const dE = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
export function mix(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
/* 色温度(K) → 色（Tanner Helland の近似式） */
export function kelvin(k) {
  const t = k / 100; let r, g, b;
  r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return rgbHex(r, g, b);
}
/* 色の呼び名（ざっくり） */
export function colorName(hex) {
  const { h, s, l } = hsl(hex);
  if (l > .9) return 'ホワイト'; if (l < .14) return 'ブラック';
  if (s < .12) return l > .62 ? 'ライトグレー' : l > .38 ? 'グレー' : 'チャコール';
  if (s < .3 && l > .55 && (h < 60 || h > 330)) return l > .75 ? 'アイボリー' : 'ベージュ';
  const n = h < 15 || h >= 345 ? 'レッド' : h < 40 ? (l < .45 ? 'ブラウン' : 'テラコッタ') : h < 68 ? (l < .45 ? 'オリーブ' : 'イエロー') : h < 165 ? 'グリーン' : h < 200 ? 'ターコイズ' : h < 255 ? 'ブルー' : h < 290 ? 'パープル' : 'ピンク';
  return n;
}

/* ---------- 素材・色見本 ---------- */
export const MATS = {
  fabric: { n: 'ファブリック', rough: .95, metal: 0 },
  linen: { n: 'リネン', rough: .9, metal: 0, tex: 'weave' },
  velvet: { n: 'ベルベット', rough: .65, metal: 0, sheen: 1 },
  boucle: { n: 'ブークレ', rough: 1, metal: 0, tex: 'boucle' },
  leather: { n: 'レザー', rough: .42, metal: 0 },
  wood: { n: '木', rough: .62, metal: 0, tex: 'wood' },
  rattan: { n: 'ラタン', rough: .8, metal: 0, tex: 'weave' },
  metal: { n: '金属', rough: .32, metal: .9 },
  ceramic: { n: '陶器', rough: .28, metal: 0 },
  stone: { n: '石', rough: .5, metal: 0, tex: 'stone' },
  glass: { n: 'ガラス', rough: .05, metal: 0, glass: 1 },
  paper: { n: '和紙・布シェード', rough: .9, metal: 0 },
  plastic: { n: '樹脂', rough: .45, metal: 0 }
};
export const SWATCH = [
  ['壁・ベース', ['#f6f4ef', '#efebe3', '#e7e1d6', '#dcd6cb', '#d3cfc7', '#c9c2b6', '#e9e6e1', '#bfbcb5']],
  ['木', ['#e3c9a0', '#c49a6c', '#a67b52', '#7b5638', '#5a3e2b', '#3b2a20', '#d8b98f', '#2b2523']],
  ['布・ニュートラル', ['#efe9df', '#d9cfc0', '#b9ae9e', '#9b8f80', '#6f6a63', '#4a4846', '#2f2f31', '#8a8478']],
  ['ミュートカラー', ['#9aa58e', '#6f7d64', '#7c8b93', '#4e6273', '#2f3e57', '#b98b72', '#a0604a', '#c9a3a0']],
  ['アクセント', ['#d9a62e', '#e2b84a', '#c8553d', '#b23a48', '#2f5d9e', '#1f7a6c', '#e07b39', '#5b3f7a']]
];
export const FLOORS = {
  oak: { n: 'オーク', color: '#c8a172', tex: 'plank' },
  whiteoak: { n: 'ホワイトオーク', color: '#dcc4a0', tex: 'plank' },
  walnut: { n: 'ウォルナット', color: '#6e4b33', tex: 'plank' },
  herring: { n: 'ヘリンボーン', color: '#bf946a', tex: 'herring' },
  tatami: { n: '畳', color: '#c9c48a', tex: 'tatami' },
  tile: { n: 'タイル（白）', color: '#e8e5df', tex: 'tile' },
  concrete: { n: 'モルタル', color: '#a9a7a2', tex: 'stone' },
  carpet: { n: 'カーペット', color: '#bdb5a8', tex: 'boucle' }
};
export const CURTAINS = { none: 'なし', drape: 'ドレープ', sheer: 'レース', blind: 'ブラインド' };
export const TIMES = { day: '昼', evening: '夕方', night: '夜' };

/* ---------- 部屋 ---------- */
export function blankPlan(name = '新しい部屋', w = 420, d = 360) {
  return {
    id: uid(), name, at: Date.now(), room: { w, d, h: 240 },
    wall: '#efebe3', accent: { side: '', color: '#4e6273' }, ceil: '#f6f4ef', floor: 'oak',
    openings: [
      { id: uid(), type: 'window', wall: 'N', pos: Math.round(w / 2 - 90), width: 180, height: 140, sill: 70 },
      { id: uid(), type: 'door', wall: 'S', pos: Math.max(10, w - 100), width: 80, height: 200, sill: 0, hinge: 'R' }
    ],
    curtain: { style: 'drape', color: '#e7e1d6' },
    light: { time: 'day', ceil: true, ceilK: 4000, k: 2700, bright: 1 },
    items: [], under: null, note: ''
  };
}

/* ---------- 保存 ---------- */
const KEY = 'interior-lab-v1';
export const store = {
  data: null,
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }
    this.data = Object.assign({ plans: {}, cur: null, exps: [], journal: [], myItems: [], palettes: [], done: {}, thumbs: {}, ver: 1 }, d || {});
    return this.data;
  },
  ok: true,
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); this.ok = true; return true; }
    catch (e) { this.ok = false; return false; }
  }
};

/* ---------- 形と寸法 ---------- */
export function corners(it) {
  const a = (it.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), hw = it.w / 2, hd = it.d / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => [it.x + x * c - y * s, it.y + x * s + y * c]);
}
export function aabb(it) {
  const p = corners(it), xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
/* 壁ごとの向き（rot）と、壁の長さ */
export const WALL_ROT = { N: 0, E: 90, S: 180, W: 270 };
export const wallLen = (room, w) => (w === 'N' || w === 'S') ? room.w : room.d;
