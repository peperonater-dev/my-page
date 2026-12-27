/* インテリア実験室 — iPad向けの画面と操作 */
import { store, uid, clone, esc, yen, clamp, SWATCH, FLOORS, MATS, CURTAINS, TIMES, blankPlan, wallLen, colorName, aabb } from './model.js';
import { CATALOG, CATS, byType, blocks } from './catalog.js';
import { View3D } from './view3d.js';
import { Plan2D, iconSVG, snapItem, symbol } from './plan2d.js';
import { colorRatio, balance, openness, lighting, focal, diff, DIFF_N, tightSpots } from './analyze.js';
import { LESSONS, sampleRoom, mk, REASONS, EXP_VARS } from './lessons.js';
import { loadImage, analyze as fpAnalyze, detectRoom, detectOpenings, toRoom, JO } from './floorplan.js';

const $ = id => document.getElementById(id);
if (!window.THREE || !THREE.OrbitControls) { $('loading').textContent = '3D表示の部品を読み込めませんでした。もう一度開いてください。'; throw new Error('three missing'); }
document.addEventListener('gesturestart', e => e.preventDefault()); // iPadでページ全体が拡大されないように

const st = store.load();
st.ui = st.ui || {};
if (!Object.keys(st.plans).length) { const p = sampleRoom(); st.plans[p.id] = p; st.cur = p.id; }
if (!st.ui.home55) { st.ui.home55 = 1; const p = homeRoom(); st.plans[p.id] = p; st.cur = p.id; }
st.ui.homeAll = 1;
if (!st.ui.house1) { st.ui.house1 = 1; seedHouse(); }
const inHouse = id => !!st.house?.rooms.some(r => r.plan === id && st.plans[r.plan]);
if (!st.plans[st.cur]) st.cur = Object.keys(st.plans)[0];
let P = st.plans[st.cur], sel = null, selOp = null, screen = 'edit', view = st.ui.view || '3d', sheet = null, cat = 'すべて', hist = [], live = false, pillOpen = false;
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/* ---------- アイコン（線画） ---------- */
const I = d => `<svg class="i" viewBox="0 0 24 24">${d}</svg>`;
const IC = {
  add: I('<path d="M12 5v14M5 12h14"/>'), room: I('<path d="M4 20V8l8-4 8 4v12z"/><path d="M10 20v-6h4v6"/>'),
  light: I('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/>'),
  eye: I('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  rot: I('<path d="M20 12a8 8 0 11-2.3-5.7"/><path d="M20 4v5h-5"/>'), dup: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>'),
  del: I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'), more: I('<path d="M4 7h10M4 17h6M18 7h2M14 17h6"/><circle cx="16" cy="7" r="2"/><circle cx="12" cy="17" r="2"/>'),
  ok: I('<path d="M5 12l5 5 9-10"/>'), x: I('<path d="M6 6l12 12M18 6L6 18"/>'), minus: I('<path d="M5 12h14"/>'),
  swap: I('<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>'), plan: I('<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 12h7v9M14 3v6h7"/>')
};

/* ---------- 色のしぼりこみ ---------- */
const QUICK = ['#f1ede6', '#d9cfc0', '#9b8f80', '#4a4846', '#2b2523', '#c49a6c', '#7b5638', '#6f7d64', '#4e6273', '#2f3e57', '#b98b72', '#d9a62e'];
const WALLC = ['#f6f4ef', '#efebe3', '#e7e1d6', '#d3cfc7', '#c9c2b6', '#9aa58e', '#7c8b93', '#4e6273', '#2f3e57', '#b98b72', '#c9a3a0', '#4a4846'];
const KPRE = [[2700, '電球色'], [3500, '温白色'], [5000, '昼白色']];
const knear = k => KPRE.reduce((a, b) => Math.abs(b[0] - k) < Math.abs(a[0] - k) ? b : a)[0];

/* ---------- 新居の洋室5.5帖（手書きの間取り図から） ----------
   部屋 348×247cm、左下の柱を除くと 308×209cm。右上に収納（157・126）、上にキッチンへのドア、下がバルコニー。
   窓の正確な位置と幅は図面から読めないので目安です。 */
function homeRoom() {
  const p = blankPlan('新居：洋室5.5帖（348×247）', 348, 247), U = uid;
  p.openings = [
    { id: U(), type: 'door', wall: 'N', pos: 175, width: 67, height: 200, sill: 0, hinge: 'L' },
    { id: U(), type: 'door', wall: 'E', pos: 15, width: 63, height: 200, sill: 0, hinge: 'L' },
    { id: U(), type: 'door', wall: 'E', pos: 78, width: 63, height: 200, sill: 0, hinge: 'R' },
    { id: U(), type: 'window', wall: 'S', pos: 100, width: 180, height: 180, sill: 20, hinge: 'R' }
  ];
  p.items = [mk('pillar', 20, 228, 0, { w: 40, d: 38 })];
  p.note = '右の壁の2枚のドアは収納の扉です。';
  return p;
}
/* 洋室4.5帖：256×280。右上が少し広い段違い（下側は幅233）だが、長方形で近似。左（ルーフバルコニー側）に窓、左下に柱 */
function home45() {
  const p = blankPlan('新居：洋室4.5帖（256×280）', 256, 280), U = uid;
  p.openings = [
    { id: U(), type: 'door', wall: 'E', pos: 140, width: 67, height: 200, sill: 0, hinge: 'L' },
    { id: U(), type: 'window', wall: 'W', pos: 65, width: 130, height: 110, sill: 90, hinge: 'R' }
  ];
  p.items = [mk('pillar', 30, 258, 0, { w: 60, d: 45 })];
  return p;
}
/* キッチン5.6帖：254×255。上に流し台、右は廊下とつながっていて壁なし、下に洋室5.5帖へのドア、左に窓 */
function homeK() {
  const p = blankPlan('新居：キッチン5.6帖（254×255）', 254, 255), U = uid;
  p.openings = [
    { id: U(), type: 'open', wall: 'E', pos: 20, width: 215, height: 999, sill: 0 },
    { id: U(), type: 'open', wall: 'S', pos: 175, width: 67, height: 200, sill: 0 }, // 洋室5.5帖のドア（扉は洋室側に開く）
    { id: U(), type: 'window', wall: 'W', pos: 70, width: 150, height: 110, sill: 90, hinge: 'R' }
  ];
  p.items = [mk('counter', 75, 33, 0, { w: 150, d: 65, name: '流し台' })];
  return p;
}
const HOME = { home: homeRoom, home45, homeK };
/* 家全体の間取り（cm）。部屋どうしの位置は手書きの図面からの目安 */
const HOUSE_AREAS = [
  { n: '物入', x: 256, y: 55, w: 90, d: 70 }, { n: '廊下', x: 256, y: 125, w: 90, d: 410 }, { n: '玄関', x: 346, y: 125, w: 110, d: 110, door: 'E' },
  { n: 'トイレ', x: 346, y: 235, w: 150, d: 90 }, { n: '洗面所', x: 346, y: 325, w: 150, d: 85 }, { n: '浴室', x: 346, y: 410, w: 150, d: 125 },
  { n: '収納', x: 348, y: 535, w: 80, d: 157 },
  { n: 'ルーフバルコニー', x: -130, y: 30, w: 115, d: 752, out: 1 }, { n: 'バルコニー', x: 0, y: 792, w: 428, d: 80, out: 1 }
];
function seedHouse() {
  const find = re => Object.values(st.plans).find(p => re.test(p.name));
  const get = (re, f) => { let p = find(re); if (!p) { p = f(); st.plans[p.id] = p; } return p; };
  const p45 = get(/^新居：洋室4\.5帖/, home45), pk = get(/^新居：キッチン/, homeK), p55 = get(/^新居：洋室5\.5帖/, homeRoom);
  /* 以前の版のキッチン（右の壁にドア）は、廊下とつながる形に直す */
  if (pk.openings.some(o => o.wall === 'N' || (o.wall === 'S' && o.type === 'door'))) pk.openings = homeK().openings;
  st.house = { name: '新居', rooms: [{ plan: p45.id, x: 0, y: 0 }, { plan: pk.id, x: 0, y: 280 }, { plan: p55.id, x: 0, y: 535 }] };
}

/* ---------- 共通 ---------- */
let tt; function toast(t, ms = 2800) { document.querySelectorAll('.toast').forEach(n => n.remove()); const n = document.createElement('div'); n.className = 'toast'; n.textContent = t; document.body.appendChild(n); clearTimeout(tt); tt = setTimeout(() => n.remove(), ms); }
function modal(html, onMount) { closeModal(); const m = document.createElement('div'); m.className = 'mod'; m.innerHTML = `<div class="in" role="dialog" aria-modal="true">${html}</div>`; m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) closeModal(); }); document.body.appendChild(m); onMount?.(m); return m; }
function closeModal() { document.querySelectorAll('.mod').forEach(n => n.remove()); }
let saveT; function save() { clearTimeout(saveT); saveT = setTimeout(() => { P.at = Date.now(); if (!store.save()) toast('保存できませんでした（容量がいっぱいです）。「きろく」からデータを書き出して、いらない案を消してください', 5000); }, 300); }
const strip = p => JSON.stringify({ ...p, under: null });
function rec() { hist.push(strip(P)); if (hist.length > 80) hist.shift(); }
function undo() { if (!hist.length) return; const u = P.under, o = JSON.parse(hist.pop()); o.under = u; st.plans[o.id] = o; P = o; if (!P.items.find(i => i.id === sel)) sel = null; if (!P.openings.find(q => q.id === selOp)) selOp = null; refresh(); }
const cur = () => P.items.find(i => i.id === sel);
const curOp = () => P.openings.find(o => o.id === selOp);
const nm = it => it.name || byType(it.t).n;
const total = p => p.items.reduce((a, i) => a + (+i.price || 0), 0);
function clampIn(it) { if (byType(it.t).wall) return; const b = aabb(it), R = P.room; if (b.x0 < 0) it.x -= b.x0; if (b.x1 > R.w) it.x -= b.x1 - R.w; if (b.y0 < 0) it.y -= b.y0; if (b.y1 > R.d) it.y -= b.y1 - R.d; it.x = Math.round(it.x); it.y = Math.round(it.y); }
const swatches = (f, curc, list) => `<div class="sw">${list.map(c => `<button data-a="sw" data-f="${f}" data-v="${c}" style="background:${c}" class="${String(curc).toLowerCase() === c ? 'on' : ''}" aria-label="${colorName(c)}"></button>`).join('')}<label class="more" aria-label="ほかの色">＋<input type="color" data-f="${f}" value="${curc}"></label></div>`;
const tgl = (f, on) => `<label class="tgl"><input type="checkbox" data-f="${f}" ${on ? 'checked' : ''}><span></span></label>`;

/* ---------- 3Dと平面図 ---------- */
/* WebGLが使えない端末では3Dを止めて、平面図だけで動かす */
let NO3D = false;
const stub3 = () => new Proxy({ mode: 'orbit', views: () => ({}), snapshot: () => '', R: { domElement: { width: 0 } } }, { get: (o, k) => k in o ? o[k] : () => { } });
function make3D(el, o) { if (NO3D) return stub3(); try { return new View3D(el, o); } catch (e) { NO3D = true; el.innerHTML = '<p class="note" style="padding:20px">この端末では3D表示が使えないため、平面図で表示しています。</p>'; return stub3(); } }
const v3 = make3D($('v3d'), {
  bg: css('--stage') || '#ebe7e0', accent: '#2f4bd8',
  onPick(id) { select(id, null); },
  onDragStart() { rec(); },
  onDrag(id, x, y) { const it = P.items.find(i => i.id === id); if (!it) return; it.x = Math.round(x); it.y = Math.round(y); snapItem(P, it, false); clampIn(it); v3.moveItem(it); },
  onDragEnd() { refresh({ v3: false }); }
});
let rebuildQ = false; const rebuild = () => { if (rebuildQ) return; rebuildQ = true; requestAnimationFrame(() => { rebuildQ = false; v3.setPlan(P, { noCam: true }); }); };
const p2 = new Plan2D($('v2d'), {
  onSelect(id, op) { sel = id; selOp = op || null; v3.highlight(id); renderDock(); if (sheet === 'item' && !id) closeSheet(); },
  onBegin() { rec(); },
  onLive(it, k) { if (it) { clampIn(it); if (k === 'move') v3.moveItem(it); else rebuild(); } else rebuild(); },
  onCommit() { refresh(); },
  onDouble(id) { select(id, null); openSheet('item'); }
});
function select(id, op) { sel = id; selOp = op; p2.sel = id; p2.selOp = op; p2.draw(); v3.highlight(id); renderDock(); if (sheet === 'item') id ? renderSheet() : closeSheet(); }

function refresh(o = {}) {
  $('planname').textContent = P.name;
  if (screen !== 'edit') { save(); return; }
  p2.selOp = selOp; p2.set(P, sel);
  if (o.v3 !== false) v3.setPlan(P, { noCam: true }); v3.highlight(sel);
  renderView(); renderDock(); if (sheet && o.sheet !== false) renderSheet(); renderPill(); save(); thumbLater();
}
let thT; function thumbLater() { clearTimeout(thT); thT = setTimeout(thumb, 2500); }
function thumb() { try { if (screen !== 'edit' || view !== '3d' || !v3.R.domElement.width) return; v3.R.render(v3.scene, v3.cam); const s = v3.R.domElement, c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * s.height / s.width) || 200; c.getContext('2d').drawImage(s, 0, 0, c.width, c.height); st.thumbs[P.id] = c.toDataURL('image/jpeg', .72); save(); } catch (e) { } }

/* 表示の切り替えと3Dの視点 */
const CAMS = [['orbit', '全体'], ['top', '真上'], ['door', '入口から'], ['sofa', 'ソファから'], ['corner', '部屋の角から']];
function renderView() {
  if (NO3D) { view = '2d'; $('vtog').style.display = 'none'; }
  $('tohouse').style.display = inHouse(P.id) ? '' : 'none';
  $('v2d').classList.toggle('hide', view !== '2d'); $('v3d').classList.toggle('hide', view !== '3d');
  document.querySelectorAll('#vtog button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  $('undo').disabled = !hist.length;
  const vs = v3.views(P);
  $('cams').innerHTML = view === '3d' ? CAMS.filter(([k]) => k === 'corner' || vs[k]).map(([k, n]) => `<button class="cam glass${(v3.mode === k || (k === 'corner' && /^c\d/.test(v3.mode))) ? ' on' : ''}" data-a="cam" data-v="${k}">${n}</button>`).join('') : '';
}

/* ---------- 下のドック ---------- */
const db = (a, icon, label, o = {}) => `<button class="db${o.on ? ' on' : ''}${o.pri ? ' pri' : ''}" data-a="${a}"${o.v ? ` data-v="${o.v}"` : ''}>${icon}<span>${label}</span></button>`;
function renderDock() {
  const it = cur(), op = curOp(), D = $('dock');
  if (it) {
    const c = byType(it.t);
    D.innerHTML = `<span class="nm">${esc(nm(it))}</span>${c.t === 'tv' || c.struct ? '' : swatches('it.color', it.color, QUICK)}<span class="sep"></span>${c.wall ? '' : db('rot90', IC.rot, '回す')}${db('dup', IC.dup, '複製')}${db('del', IC.del, '削除')}${db('sheet', IC.more, 'くわしく', { v: 'item', on: sheet === 'item' })}${db('desel', IC.ok, '完了')}`;
  } else if (op) {
    const door = op.type === 'door', TN = { door: 'ドア', window: '窓', open: '壁なし' }, NEXT = { window: 'ドアにする', door: '壁なしにする', open: '窓にする' };
    D.innerHTML = `<span class="nm">${TN[op.type] || '窓'}・幅${op.width}cm</span>${db('opw', IC.minus, '狭く', { v: '-10' })}${db('opw', IC.add, '広く', { v: '10' })}${db('optype', IC.swap, NEXT[op.type] || 'ドアにする')}${door ? db('ophinge', IC.rot, '開く向き') : ''}${db('delop', IC.del, '削除')}${db('desel', IC.ok, '完了')}`;
  } else {
    D.innerHTML = `${db('sheet', IC.add, '家具を置く', { v: 'add', pri: sheet !== 'add', on: sheet === 'add' })}<span class="sep"></span>${db('sheet', IC.room, '部屋', { v: 'room', on: sheet === 'room' })}${db('sheet', IC.light, 'あかり', { v: 'light', on: sheet === 'light' })}${db('sheet', IC.eye, '観察', { v: 'obs', on: sheet === 'obs' })}`;
  }
}

/* ---------- パネル ---------- */
function openSheet(k) { sheet = k; $('ed').classList.add('open'); renderSheet(); renderDock(); $('sheet').querySelector('.sb')?.scrollTo(0, 0); }
function closeSheet() { sheet = null; $('ed').classList.remove('open'); renderDock(); }
const head = t => `<div class="sh"><h3>${t}</h3><button class="round" data-a="closesheet" aria-label="閉じる" style="background:var(--soft)">${IC.x}</button></div>`;
function renderSheet() {
  const S = $('sheet'); if (!sheet) return; const keep = S.querySelector('.sb')?.scrollTop || 0;
  if (sheet === 'item' && !cur()) { closeSheet(); return; }
  S.innerHTML = { add: sheetAdd, room: sheetRoom, light: sheetLight, obs: sheetObs, item: sheetItem }[sheet]();
  const sb = S.querySelector('.sb'); if (sb) sb.scrollTop = keep;
}
function sheetAdd() {
  const chips = ['すべて', ...(st.myItems.length ? ['マイ家具'] : []), ...CATS];
  const L = cat === 'マイ家具' ? st.myItems.map(m => ({ ...byType(m.t), ...m, n: m.name, my: m.id })) : CATALOG.filter(c => cat === 'すべて' || c.cat === cat);
  return head('家具を置く') + `<div class="sb"><div class="chips">${chips.map(c => `<button class="chip${c === cat ? ' on' : ''}" data-a="cat" data-v="${c}">${c}</button>`).join('')}</div>
   <div class="cards">${L.map(c => `<button class="card" data-a="add" data-t="${c.t}" data-my="${c.my || ''}">${iconSVG(c)}<span>${esc(c.n)}</span><small>${c.w}×${c.d}cm</small></button>`).join('')}</div>
   <p class="note">タップすると部屋の空いている所に置かれます。置いたあとはドラッグで動かせます。</p></div>`;
}
function sheetRoom() {
  return head('部屋') + `<div class="sb">
   <button class="btn big pri" data-a="fp">${IC.plan}間取り図から部屋をつくる</button>
   <div class="sec"><b>広さ（cm）</b><div class="row"><label class="fld">幅<input type="number" inputmode="numeric" data-f="room.w" value="${P.room.w}"></label><label class="fld">奥行き<input type="number" inputmode="numeric" data-f="room.d" value="${P.room.d}"></label><label class="fld">天井高<input type="number" inputmode="numeric" data-f="room.h" value="${P.room.h}"></label></div><p class="note" style="margin-top:6px">6畳 ≒ 360×270、8畳 ≒ 360×360</p></div>
   <div class="sec"><b>壁の色</b>${swatches('wall', P.wall, WALLC)}</div>
   <div class="sec"><b>1面だけ色を変える</b><div class="seg wide">${[['', 'なし'], ['N', '上'], ['E', '右'], ['S', '下'], ['W', '左']].map(([k, n]) => `<button data-a="set" data-f="accent.side" data-v="${k}" class="${(P.accent?.side || '') === k ? 'on' : ''}">${n}</button>`).join('')}</div>${P.accent?.side ? `<div style="margin-top:10px">${swatches('accent.color', P.accent.color, WALLC.slice(5))}</div>` : ''}</div>
   <div class="sec"><b>床</b><div class="floors">${Object.entries(FLOORS).map(([k, f]) => `<button data-a="set" data-f="floor" data-v="${k}" class="${P.floor === k ? 'on' : ''}"><i style="background:${f.color}"></i>${f.n}</button>`).join('')}</div></div>
   <div class="sec"><b>カーテン</b><div class="seg wide">${Object.entries(CURTAINS).map(([k, n]) => `<button data-a="set" data-f="curtain.style" data-v="${k}" class="${P.curtain.style === k ? 'on' : ''}">${n}</button>`).join('')}</div>${P.curtain.style !== 'none' ? `<div style="margin-top:10px">${swatches('curtain.color', P.curtain.color, ['#f6f4ef', '#e7e1d6', '#c9c2b6', '#9b8f80', '#6f7d64', '#4e6273', '#2f3e57', '#b98b72'])}</div>` : ''}</div>
   <div class="sec"><b>窓とドア</b><div class="acts"><button class="btn" data-a="addop" data-v="window">${IC.add}窓を足す</button><button class="btn" data-a="addop" data-v="door">${IC.add}ドアを足す</button></div><p class="note" style="margin-top:6px">平面図で窓やドアをタップすると、選んで動かせます（壁に沿ってドラッグ）。</p></div>
   ${P.under ? `<div class="sec"><b>下敷きの間取り図</b><label class="fld">濃さ<input type="range" min="0" max="1" step="0.05" data-f="under.op" value="${P.under.op}"></label><button class="btn" data-a="delunder">下敷きを外す</button></div>` : ''}
   <div class="sec"><b>案の名前</b><input type="text" data-f="name" value="${esc(P.name)}"></div>
   <div class="sec"><div class="budget"><b style="font-size:14px;font-family:inherit">家具の合計金額</b><b>${yen(total(P))}</b></div><p class="note">家具をタップ →「くわしく」で価格を入れると合計されます。</p></div></div>`;
}
function sheetLight() {
  const L = P.light, lamps = P.items.filter(i => byType(i.t).light);
  const pre = (f, k) => `<div class="seg wide">${KPRE.map(([v, n]) => `<button data-a="set" data-f="${f}" data-v="${v}" class="${knear(k) === v ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  return head('あかり') + `<div class="sb">
   <div class="sec"><b>時間帯</b><div class="seg wide">${Object.entries(TIMES).map(([k, n]) => `<button data-a="set" data-f="light.time" data-v="${k}" class="${L.time === k ? 'on' : ''}" style="min-height:50px;font-size:16px">${n}</button>`).join('')}</div></div>
   <div class="sec"><div class="line">天井のあかり ${tgl('light.ceil', L.ceil)}</div>${L.ceil ? `<div style="margin-top:8px">${pre('light.ceilK', L.ceilK)}</div>` : ''}</div>
   <div class="sec"><b>部屋のランプ</b>${lamps.length ? `<div style="display:grid;gap:8px">${lamps.map(i => `<div class="lamp"><b>${esc(nm(i))}</b>${tgl('lamp.' + i.id, i.on !== false)}${i.on !== false ? `<div style="grid-column:1/-1">${pre('lampk.' + i.id, i.k || byType(i.t).light.k)}</div>` : ''}</div>`).join('')}</div>` : '<p class="note">まだランプがありません。</p>'}
    <button class="btn" data-a="addlamp" style="margin-top:10px">${IC.add}ランプを置く</button></div>
   <p class="note">夜にして天井のあかりを消し、低い位置のランプを2〜3個にすると、雰囲気の違いがよく分かります。<br>照明は見た目の簡易シミュレーションです（明るさの計算はしていません）。</p></div>`;
}
function obsHtml(p, compact) {
  const cr = colorRatio(p), b = balance(p), o = openness(p), l = lighting(p), f = focal(p), ts = tightSpots(p), top = cr.groups.slice(0, 8);
  return `<div class="obs">
   <div><div class="ratio">${top.map(g => `<i style="width:${g.pct}%;background:${g.color}"></i>`).join('')}</div>
   <div class="legend">${top.slice(0, compact ? 4 : 6).map(g => `<span><i style="background:${g.color}"></i>${esc(g.name)} ${Math.round(g.pct)}%</span>`).join('')}</div>
   <p class="note" style="margin-top:4px">ベース ${Math.round(cr.base)}%・メイン ${Math.round(cr.main)}%・アクセント ${Math.round(cr.acc)}%（よく言われる目安 70:25:5）</p></div>
   <div class="meter"><span>左右の重さ</span><div class="t"><i style="width:${b.left}%"></i><span class="mid"></span></div><span>${Math.round(b.left)}:${Math.round(b.right)}</span></div>
   <div class="meter"><span>奥と手前</span><div class="t"><i style="width:${b.top}%"></i><span class="mid"></span></div><span>${Math.round(b.top)}:${Math.round(b.bottom)}</span></div>
   <div class="meter"><span>床の余白</span><div class="t"><i style="width:${o.freePct}%;background:var(--ok)"></i></div><span>${Math.round(o.freePct)}%</span></div>
   <p class="note">60cm未満のすき間：<b style="color:${ts.length ? 'var(--bad)' : 'var(--ok)'}">${ts.length}か所</b>／あかり：<b>${l.count}灯</b>${l.count ? `（平均 ${Math.round(l.avgK / 100) * 100}K${l.spread > 500 ? '・色がばらばら' : ''}）` : ''}<br>目が行きやすい所：${f.slice(0, 2).map(x => `<b>${esc(x.it.name || byType(x.it.t).n)}</b>`).join('、') || 'なし'}</p></div>`;
}
function sheetObs() {
  const L = [['flow', '動線（狭いすき間）'], ['weight', '重さの中心'], ['light', 'あかりの広がり']];
  return head('観察') + `<div class="sb"><p class="note">数字は見た目の目安で、採点ではありません。</p>${obsHtml(P)}
   <div class="sec"><b>平面図に重ねて表示</b><div style="display:grid;gap:10px">${L.map(([k, n]) => `<div class="line">${n} ${tgl('lens.' + k, p2.lens.has(k))}</div>`).join('')}</div></div>
   <button class="btn" data-a="savepal">この部屋の配色をパレットに保存</button></div>`;
}
function sheetItem() {
  const it = cur(), c = byType(it.t);
  if (c.struct) return head(esc(nm(it))) + `<div class="sb"><div class="sec"><b>大きさ（cm）</b><div class="row"><label class="fld">幅<input type="number" inputmode="numeric" data-f="it.w" value="${it.w}"></label><label class="fld">奥行き<input type="number" inputmode="numeric" data-f="it.d" value="${it.d}"></label></div></div><p class="note">柱や壁の出っぱりは、壁と同じ色で表示されます。</p><button class="btn danger" data-a="del">${IC.del}削除</button></div>`;
  return head(esc(nm(it))) + `<div class="sb">
   <div class="sec"><b>大きさ（cm）</b><div class="row"><label class="fld">幅<input type="number" inputmode="numeric" data-f="it.w" value="${it.w}"></label><label class="fld">奥行き<input type="number" inputmode="numeric" data-f="it.d" value="${it.d}"></label><label class="fld">高さ<input type="number" inputmode="numeric" data-f="it.h" value="${it.h}"></label></div>
   ${c.wall || c.hang ? `<label class="fld" style="margin-top:8px">床からの高さ<input type="number" inputmode="numeric" data-f="it.z" value="${it.z || 0}"></label>` : ''}</div>
   <div class="sec"><b>色</b>${swatches('it.color', it.color, [...new Set([...st.palettes.flatMap(p => p.colors).slice(0, 6), ...SWATCH.flatMap(g => g[1])])])}</div>
   ${c.t === 'tv' ? '' : `<div class="sec"><b>${c.cat === '植物' ? '鉢の色' : '脚・フレームの色'}</b>${swatches('it.sub', it.sub || c.sub, ['#e3c9a0', '#c49a6c', '#7b5638', '#3b2a20', '#2b2523', '#4a4846', '#c9c2b6', '#efebe3', '#d9a62e'])}</div>`}
   <div class="sec"><b>素材</b><div class="chips">${Object.entries(MATS).map(([k, m]) => `<button class="chip${it.mat === k ? ' on' : ''}" data-a="set" data-f="it.mat" data-v="${k}">${m.n}</button>`).join('')}</div></div>
   ${c.pat || it.t === 'cushion' ? `<div class="sec"><b>柄</b><div class="seg wide">${[['plain', '無地'], ['stripe', 'ストライプ'], ['border', 'ボーダー'], ['check', 'チェック']].map(([k, n]) => `<button data-a="set" data-f="it.pat" data-v="${k}" class="${(it.pat || 'plain') === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>` : ''}
   ${c.art ? `<div class="sec"><b>絵柄</b><div class="seg wide">${[['abstract', '抽象'], ['line', 'ライン'], ['photo', '写真風']].map(([k, n]) => `<button data-a="set" data-f="it.art" data-v="${k}" class="${(it.art || c.art) === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>` : ''}
   ${c.light ? `<div class="sec"><div class="line">点灯する ${tgl('it.on', it.on !== false)}</div><div style="margin-top:8px" class="seg wide">${KPRE.map(([v, n]) => `<button data-a="set" data-f="it.k" data-v="${v}" class="${knear(it.k || c.light.k) === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>` : ''}
   <div class="sec"><b>価格（円）</b><input type="number" inputmode="numeric" data-f="it.price" value="${it.price || 0}"></div>
   <div class="sec"><b>名前</b><input type="text" data-f="it.name" value="${esc(it.name || '')}" placeholder="${esc(c.n)}"></div>
   <div class="acts"><button class="btn" data-a="mine">マイ家具に登録</button><button class="btn danger" data-a="del">${IC.del}削除</button></div></div>`;
}

/* ---------- 課題・実験のピル ---------- */
function renderPill() {
  const L = P.task && LESSONS.find(l => l.id === P.task), base = P.exp && st.plans[P.exp.base], el = $('pill');
  if (L) {
    const res = L.task.checks.map(([t, fn]) => { let ok = false; try { ok = !!fn(P); } catch (e) { } return [t, ok]; });
    el.className = 'pill'; el.innerHTML = `<button class="glass" data-a="pill"><span>課題：${esc(L.title)}</span><span class="dots">${res.map(r => `<i class="${r[1] ? 'ok' : ''}"></i>`).join('')}</span></button>${pillOpen ? `<div class="card2"><b style="font-size:16px">${L.task.prompt}</b><p class="note">ヒント：${esc(L.task.hint)}</p><ul>${res.map(([t, ok]) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? '●' : '○'}</i><span>${esc(t)}</span></li>`).join('')}</ul><p class="note">チェックは観察の手がかりです。全部そろわなくても、自分が良いと思えたら完成です。</p><div class="acts"><button class="btn pri" data-a="taskdone">できた・ふりかえる</button><button class="btn" data-a="lesson" data-v="${L.id}">レッスンを読む</button><button class="btn ghost" data-a="pill">たたむ</button></div></div>` : ''}`;
  } else if (base) {
    const d = diff(base, P), v = P.exp.variable, cats = Object.keys(d).filter(k => d[k].length);
    el.className = 'pill exp'; el.innerHTML = `<button data-a="tocmp"><span>実験中：${esc(EXP_VARS[v] || '')}</span>${cats.map(k => `<span class="c${v !== 'free' && k !== v ? ' bad' : ''}">${DIFF_N[k]}</span>`).join('') || '<span class="c">まだ変化なし</span>'}<span class="c" style="background:var(--acc)">比べる →</span></button>`;
  } else { el.className = ''; el.innerHTML = ''; }
}

/* ---------- 家具を置く ---------- */
function freeSpot(it) {
  const R = P.room, B = P.items.filter(blocks).map(aabb);
  if (!blocks(it)) return { x: R.w / 2, y: R.d / 2 };
  for (let r = 0; r < Math.max(R.w, R.d); r += 20) for (let a = 0; a < 12; a++) {
    const x = R.w / 2 + Math.cos(a / 12 * Math.PI * 2) * r, y = R.d / 2 + Math.sin(a / 12 * Math.PI * 2) * r, b = aabb({ ...it, x, y });
    if (b.x0 < 0 || b.y0 < 0 || b.x1 > R.w || b.y1 > R.d) continue;
    if (!B.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)) return { x: Math.round(x), y: Math.round(y) };
  }
  return { x: R.w / 2, y: R.d / 2 };
}
function addItem(t, my) {
  rec(); const m = my ? st.myItems.find(x => x.id === my) : null;
  const it = mk(m ? m.t : t, 0, 0, 0, m ? { w: m.w, d: m.d, h: m.h, color: m.color, sub: m.sub, mat: m.mat, price: m.price || 0, name: m.name } : {});
  if (byType(it.t).hang) it.z = Math.max(150, P.room.h - 60 - it.h);
  const s = freeSpot(it); it.x = s.x; it.y = s.y; snapItem(P, it, false); clampIn(it);
  P.items.push(it); sel = it.id; selOp = null; sheet = null; $('ed').classList.remove('open'); refresh();
  if (!st.ui.tipMove) { st.ui.tipMove = 1; toast('ドラッグで動かせます。3Dでは、選んでいる家具だけが動きます'); }
}

/* ---------- 入力 ---------- */
function target(path) {
  if (path.startsWith('it.')) return [cur(), path.slice(3)];
  const ks = path.split('.'); let o = P; for (let i = 0; i < ks.length - 1; i++) { o[ks[i]] = o[ks[i]] ?? {}; o = o[ks[i]]; } return [o, ks[ks.length - 1]];
}
function setPath(path, val) {
  if (path.startsWith('lens.')) { const k = path.slice(5); val ? p2.lens.add(k) : p2.lens.delete(k); p2.draw(); return false; }
  if (path.startsWith('lamp.') || path.startsWith('lampk.')) { const [k, id] = path.split('.'), i = P.items.find(x => x.id === id); if (!i) return; if (k === 'lamp') i.on = !!val; else i.k = +val; return true; }
  const [o, k] = target(path); if (!o) return;
  if (['light.ceilK', 'it.k', 'room.w', 'room.d', 'room.h'].includes(path)) val = +val;
  o[k] = val; const it = cur();
  if (path.startsWith('room.')) { P.room.w = clamp(P.room.w || 360, 150, 2000); P.room.d = clamp(P.room.d || 270, 150, 2000); P.room.h = clamp(P.room.h || 240, 200, 400); P.openings.forEach(op => { op.pos = clamp(op.pos, 0, Math.max(0, wallLen(P.room, op.wall) - op.width)); }); P.items.forEach(i => { snapItem(P, i, true); clampIn(i); }); }
  if (it && path.startsWith('it.')) { if (['w', 'd', 'h'].includes(k)) it[k] = Math.max(1, +it[k] || 1); if (k === 'price' || k === 'z') it[k] = Math.max(0, +it[k] || 0); snapItem(P, it, true); clampIn(it); }
  return true;
}
const val = el => (el.type === 'number' || el.type === 'range') ? +el.value : el.value;
document.addEventListener('input', e => {
  const el = e.target, f = el.dataset.f; if (!f || screen !== 'edit' || !el.closest('#sheet,#dock') || el.type === 'checkbox') return;
  if (!live) { rec(); live = true; }
  if (setPath(f, val(el)) === false) return;
  p2.set(P, sel); rebuild(); renderPill(); save(); $('planname').textContent = P.name;
});
document.addEventListener('change', e => {
  const el = e.target, f = el.dataset.f; if (!f || screen !== 'edit' || !el.closest('#sheet,#dock')) return;
  if (el.type === 'checkbox') { if (!f.startsWith('lens.')) rec(); if (setPath(f, el.checked) === false) return; refresh(); return; }
  live = false; const typing = el.type === 'number' || el.type === 'text';
  refresh({ sheet: !typing });
});

/* ---------- タップ操作 ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el) return; const a = el.dataset.a, v = el.dataset.v, it = cur(), op = curOp();
  const A = {
    go: () => { if (v === 'learn') learnSel = null; go(v === 'edit' && screen !== 'edit' && inHouse(P.id) ? 'house' : v); },
    house: () => go('house'),
    view: () => { view = v; st.ui.view = v; renderView(); requestAnimationFrame(() => { v3.resize(); p2.fit(false); p2.draw(); }); save(); },
    cam: () => { if (v === 'corner') { const n = /^c(\d)$/.exec(v3.mode); v3.setView('c' + (n ? (+n[1] + 1) % 4 : 0)); } else v3.setView(v); renderView(); },
    sheet: () => sheet === v ? closeSheet() : openSheet(v), closesheet: closeSheet,
    cat: () => { cat = v; renderSheet(); }, add: () => addItem(el.dataset.t, el.dataset.my),
    addlamp: () => { cat = '照明'; openSheet('add'); },
    set: () => { rec(); setPath(el.dataset.f, v); refresh(); },
    sw: () => { rec(); setPath(el.dataset.f, v); refresh(); },
    undo,
    rot90: () => { if (!it) return; rec(); it.rot = ((it.rot || 0) + 45) % 360; snapItem(P, it, true); clampIn(it); refresh(); },
    dup: () => { if (!it) return; rec(); const n = { ...clone(it), id: uid(), x: it.x + 25, y: it.y + 25 }; clampIn(n); P.items.push(n); sel = n.id; refresh(); },
    del: () => { if (!it) return; rec(); P.items = P.items.filter(i => i.id !== sel); sel = null; if (sheet === 'item') closeSheet(); refresh(); },
    desel: () => { sel = null; selOp = null; if (sheet === 'item') closeSheet(); refresh({ v3: false }); },
    mine: () => { st.myItems.push({ id: uid(), t: it.t, name: nm(it), w: it.w, d: it.d, h: it.h, color: it.color, sub: it.sub, mat: it.mat, price: +it.price || 0 }); save(); toast('「マイ家具」に登録しました（家具を置く → マイ家具）'); },
    opw: () => { if (!op) return; rec(); op.width = clamp(op.width + +v, 40, wallLen(P.room, op.wall)); op.pos = clamp(op.pos, 0, wallLen(P.room, op.wall) - op.width); refresh(); },
    optype: () => { if (!op) return; rec(); if (op.type === 'door') { op.type = 'open'; op.sill = 0; op.height = 999; } else if (op.type === 'open') { op.type = 'window'; op.sill = 80; op.height = 120; } else { op.type = 'door'; op.sill = 0; op.height = 200; op.width = Math.min(op.width, 90); op.hinge = op.hinge || 'R'; } refresh(); },
    ophinge: () => { if (!op) return; rec(); op.hinge = op.hinge === 'L' ? 'R' : 'L'; refresh(); },
    delop: () => { rec(); P.openings = P.openings.filter(o => o.id !== selOp); selOp = null; refresh(); },
    addop: () => { rec(); const w = v === 'door' ? 80 : 120, wall = ['N', 'E', 'W', 'S'].find(s => !P.openings.some(o => o.wall === s)) || 'N', o = { id: uid(), type: v, wall, pos: Math.max(0, Math.round((wallLen(P.room, wall) - w) / 2)), width: w, height: v === 'door' ? 200 : 120, sill: v === 'door' ? 0 : 80, hinge: 'R' }; P.openings.push(o); selOp = o.id; sel = null; closeSheet(); view = '2d'; refresh(); toast('壁に沿ってドラッグして位置を合わせます'); },
    delunder: () => { rec(); P.under = null; refresh(); },
    savepal: () => { st.palettes.unshift({ id: uid(), name: P.name, colors: colorRatio(P).groups.slice(0, 6).map(x => x.color), at: Date.now() }); save(); toast('パレットに保存しました（家具の「くわしく」の色の先頭に出ます）'); },
    shot, fp: () => openFloorplan(), plans: () => plansModal(),
    pill: () => { pillOpen = !pillOpen; renderPill(); }, taskdone: () => taskDone(),
    lesson: () => { learnSel = v; go('learn'); }, tocmp: () => go('compare'),
    mkb: () => makeB(v), cmode: () => { cmp.mode = v; renderCompare(); }, ccam: () => { cmp.view = v === 'corner' ? (/^c(\d)$/.test(cmp.view) ? 'c' + ((+cmp.view[1] + 1) % 4) : 'c0') : v; vA?.setView(cmp.view); vB?.setView(cmp.view); renderCmpCams(); },
    pick: () => { cmp.pick = v; renderDecide(); }, reason: () => { cmp.reasons.has(v) ? cmp.reasons.delete(v) : cmp.reasons.add(v); renderDecide(); }, saveexp: () => saveExp(),
    edita: () => { switchPlan(cmp.A); go('edit'); }, editb: () => { switchPlan(cmp.B); go('edit'); }, newpair: () => { cmp.manual = true; cmp.A = P.id; cmp.B = null; renderCompare(); },
    lsel: () => { learnSel = v; renderLearn(); scrollTo(0, 0); }, lback: () => { learnSel = null; renderLearn(); }, lcam: () => exViews.forEach(x => x.setView(v)),
    ltask: () => startTask(v), delexp: () => { st.exps = st.exps.filter(x => x.id !== v); save(); renderLog(); }, deljr: () => { st.journal = st.journal.filter(x => x.id !== v); save(); renderLog(); },
    delmy: () => { st.myItems = st.myItems.filter(x => x.id !== v); save(); renderLog(); }, delpal: () => { st.palettes = st.palettes.filter(x => x.id !== v); save(); renderLog(); },
    exportd: () => exportData(), importd: () => importData(), wipe: () => wipeAll()
  };
  A[a]?.();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (document.querySelector('.fp')) return closeFloorplan(); if (document.querySelector('.mod')) return closeModal(); if (sheet) return closeSheet(); if (screen === 'edit') { sel = null; selOp = null; refresh({ v3: false }); } return; }
  if (screen !== 'edit' || document.querySelector('.mod,.fp') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  const it = cur(), mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (!it) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); document.querySelector('#dock [data-a="del"]')?.click(); }
  else if (e.key.toLowerCase() === 'r') { rec(); it.rot = ((it.rot || 0) + 15) % 360; snapItem(P, it, true); clampIn(it); refresh(); }
  else if (e.key.startsWith('Arrow')) { e.preventDefault(); if (!e.repeat) rec(); const s = e.shiftKey ? 10 : 1; if (e.key === 'ArrowLeft') it.x -= s; if (e.key === 'ArrowRight') it.x += s; if (e.key === 'ArrowUp') it.y -= s; if (e.key === 'ArrowDown') it.y += s; snapItem(P, it, true); clampIn(it); p2.draw(); v3.moveItem(it); save(); }
});

/* ---------- 画像にする ---------- */
function svgPng(cb) {
  const keepVb = p2.vb, keepSel = p2.sel, keepOp = p2.selOp, R = P.room;
  p2.vb = { x: -70, y: -70, w: R.w + 140, h: R.d + 140 }; p2.sel = null; p2.selOp = null; p2.draw();
  const s = p2.svg.cloneNode(true), vb = p2.vb; p2.vb = keepVb; p2.sel = keepSel; p2.selOp = keepOp; p2.draw();
  const W = 1600, H = Math.round(W * vb.h / vb.w), v = n => css(n) || '#000';
  s.setAttribute('width', W); s.setAttribute('height', H); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const st2 = `text{font-family:sans-serif}.dim line{stroke:${v('--sub')}}.dim text,.tag{fill:${v('--ink')};paint-order:stroke;stroke:${v('--bg')};stroke-width:3px;font-weight:700}.hd{display:none}`;
  const txt = new XMLSerializer().serializeToString(s).replace(/var\((--[\w-]+)\)/g, (m, n) => v(n)).replace(/currentColor/g, v('--ink')).replace('>', `><rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="${v('--bg')}"/><style>${st2}</style>`);
  const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(img, 0, 0); cb(c.toDataURL('image/png')); }; img.onerror = () => cb(null);
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(txt);
}
function shot() {
  const fn = s => `${P.name.replace(/[\\/:*?"<>|]/g, '')}-${s}.png`;
  const show = (m, u, k) => { m.querySelector('.shot').src = u; const a = m.querySelector('#shotdl'); a.href = u; a.download = fn(k); m.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x.dataset.k === k)); };
  modal(`<h3>画像にする</h3><div class="seg"><button data-k="3d">3D（今の視点）</button><button data-k="2d">平面図</button></div><img class="shot" alt="部屋の画像"><div class="acts"><a class="btn pri" id="shotdl">画像を保存</a><button class="btn" data-close>閉じる</button></div><p class="note">iPadでは画像を長押しして「"写真"に保存」もできます。</p>`, m => {
    const k3 = () => { if (view !== '3d') { view = '3d'; renderView(); v3.resize(); } show(m, v3.snapshot(), '3d'); };
    m.querySelector('[data-k="3d"]').onclick = k3; m.querySelector('[data-k="2d"]').onclick = () => svgPng(u => u ? show(m, u, '2d') : toast('平面図を画像にできませんでした'));
    if (NO3D) m.querySelector('[data-k="3d"]').remove(); view === '3d' && !NO3D ? k3() : m.querySelector('[data-k="2d"]').click();
  });
}

/* ---------- 案の管理 ---------- */
function plansModal() {
  const L = Object.values(st.plans).sort((a, b) => b.at - a.at);
  modal(`<h3>案</h3><div class="acts"><button class="btn pri" data-k="fp">${IC.plan}間取り図から</button><button class="btn" data-k="home">新居：洋室5.5帖</button><button class="btn" data-k="home45">新居：洋室4.5帖</button><button class="btn" data-k="homeK">新居：キッチン</button><button class="btn" data-k="sample">サンプルの部屋</button><button class="btn" data-k="blank">空の部屋</button><button class="btn" data-k="dup">今の案をコピー</button></div>
   <div class="pgrid">${L.map(p => `<div class="pcard${p.id === P.id ? ' on' : ''}"><button data-open="${p.id}" style="border:0;padding:0;background:none;text-align:left">${st.thumbs[p.id] ? `<img src="${st.thumbs[p.id]}" alt="">` : '<div class="ph"></div>'}<div class="b"><b>${esc(p.name)}</b><small>${p.room.w}×${p.room.d}cm・家具${p.items.length}点</small></div></button><div class="acts" style="padding:0 10px 10px"><button class="btn ghost" data-ren="${p.id}" style="min-height:36px;padding:0 8px">名前</button><button class="btn ghost danger" data-delp="${p.id}" style="min-height:36px;padding:0 8px">削除</button></div></div>`).join('')}</div><button class="btn" data-close>閉じる</button>`, m => {
    m.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { closeModal(); switchPlan(b.dataset.open); go('edit'); });
    m.querySelectorAll('[data-ren]').forEach(b => b.onclick = () => renamePlan(b.dataset.ren));
    m.querySelectorAll('[data-delp]').forEach(b => b.onclick = () => confirmDel(b.dataset.delp));
    m.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      const k = b.dataset.k; if (k === 'fp') { closeModal(); return openFloorplan(); }
      if (k === 'blank') return blankModal();
      const p = k === 'sample' ? sampleRoom() : HOME[k] ? HOME[k]() : clone(P); if (k === 'dup') { p.id = uid(); p.name += ' のコピー'; delete p.exp; delete p.task; }
      p.at = Date.now(); st.plans[p.id] = p; closeModal(); switchPlan(p.id); go('edit'); toast('新しい案をつくりました');
    });
  });
}
function blankModal() {
  modal(`<h3>空の部屋</h3><div class="row"><label class="fld">幅(cm)<input type="number" inputmode="numeric" id="nw" value="360"></label><label class="fld">奥行き(cm)<input type="number" inputmode="numeric" id="nd" value="270"></label><label class="fld">天井高<input type="number" inputmode="numeric" id="nh" value="240"></label></div><div class="acts"><button class="btn pri" id="mk">つくる</button><button class="btn" data-close>やめる</button></div>`, m => m.querySelector('#mk').onclick = () => {
    const p = blankPlan('新しい部屋', clamp(+m.querySelector('#nw').value || 360, 150, 2000), clamp(+m.querySelector('#nd').value || 270, 150, 2000)); p.room.h = clamp(+m.querySelector('#nh').value || 240, 200, 400);
    st.plans[p.id] = p; closeModal(); view = '2d'; switchPlan(p.id); go('edit');
  });
}
function renamePlan(id) { const p = st.plans[id]; modal(`<h3>名前を変える</h3><input type="text" id="rn" value="${esc(p.name)}"><div class="acts"><button class="btn pri" id="ok">変える</button><button class="btn" data-close>やめる</button></div>`, m => m.querySelector('#ok').onclick = () => { p.name = m.querySelector('#rn').value.trim() || p.name; save(); $('planname').textContent = P.name; plansModal(); }); }
function confirmDel(id) { const p = st.plans[id]; modal(`<h3>「${esc(p.name)}」を消しますか？</h3><p class="note">元に戻せません。</p><div class="acts"><button class="btn pri" id="yes" style="background:var(--bad);border-color:var(--bad)">消す</button><button class="btn" data-close>やめる</button></div>`, m => m.querySelector('#yes').onclick = () => { delete st.plans[id]; delete st.thumbs[id]; if (!Object.keys(st.plans).length) { const s = sampleRoom(); st.plans[s.id] = s; } if (P.id === id) switchPlan(Object.values(st.plans)[0].id); save(); if (screen === 'log') renderLog(); plansModal(); }); }
function switchPlan(id) { if (!st.plans[id]) return; if (screen === 'edit') thumb(); st.cur = id; P = st.plans[id]; sel = null; selOp = null; hist = []; pillOpen = false; save(); $('planname').textContent = P.name; if (screen === 'edit') refresh(); }

/* ---------- 間取り図から部屋をつくる ---------- */
let FP = null;
function closeFloorplan() { document.querySelector('.fp')?.remove(); FP = null; }
async function fpLoad(file) {
  if (!file) return;
  try { const r = await loadImage(file); Object.assign(FP, { canvas: r.canvas, src: r.src, A: fpAnalyze(r.canvas), rect: null, ops: [] }); fpDraw(); fpFoot('使いたい部屋の<b>真ん中あたりをタップ</b>してください。'); }
  catch (x) { toast('画像を読み込めませんでした'); }
}
function openFloorplan() {
  closeFloorplan(); closeSheet();
  const el = document.createElement('div'); el.className = 'fp'; document.body.appendChild(el);
  FP = { el, mode: 'jo', jo: '', wcm: '' };
  el.innerHTML = `<div class="fh"><h3>間取り図から部屋をつくる</h3><label class="btn" id="fprepick" style="display:none">別の画像<input type="file" accept="image/*" style="display:none"></label><button class="btn" data-fx="close">やめる</button></div>
   <div class="fa" id="fa"><div class="pick"><p style="font-size:19px;font-weight:700;margin:0">間取り図の画像を選んでください</p><p class="note">不動産サイトの間取り図のスクリーンショットや、紙の図面を撮った写真が使えます。読み取りはこの端末の中だけで行い、画像はどこにも送りません。</p><label class="btn big pri">${IC.plan}画像を選ぶ・撮る<input type="file" accept="image/*"></label></div></div>
   <div class="ff" id="ff"><p class="msg note">1部屋ずつ読み取ります。長方形の部屋向けです（L字の部屋は、ずれた枠を手で合わせてください）。</p></div>`;
  el.querySelector('[data-fx="close"]').onclick = closeFloorplan;
  el.querySelectorAll('input[type=file]').forEach(i => i.onchange = e => { fpLoad(e.target.files[0]); e.target.value = ''; });
}
function fpDraw() {
  const { canvas: c, rect: r, ops } = FP, W = c.width, H = c.height, s = Math.max(W, H) / 700, fa = FP.el.querySelector('#fa');
  FP.el.querySelector('#fprepick').style.display = '';
  let o = `<svg viewBox="0 0 ${W} ${H}" id="fpsvg" style="width:100%;height:100%"><image href="${FP.src}" width="${W}" height="${H}"/>`;
  if (r) {
    o += `<path d="M0 0H${W}V${H}H0Z M${r.x0} ${r.y0}V${r.y1}H${r.x1}V${r.y0}Z" fill="rgba(0,0,0,.35)" fill-rule="evenodd"/><rect x="${r.x0}" y="${r.y0}" width="${r.x1 - r.x0}" height="${r.y1 - r.y0}" fill="rgba(47,75,216,.08)" stroke="#2f4bd8" stroke-width="${3 * s}"/>`;
    for (const q of ops) { const [x1, y1, x2, y2] = q.side === 'N' ? [r.x0 + q.a, r.y0, r.x0 + q.b, r.y0] : q.side === 'S' ? [r.x0 + q.a, r.y1, r.x0 + q.b, r.y1] : q.side === 'W' ? [r.x0, r.y0 + q.a, r.x0, r.y0 + q.b] : [r.x1, r.y0 + q.a, r.x1, r.y0 + q.b]; o += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${q.type === 'door' ? '#e07b39' : '#27a0d8'}" stroke-width="${8 * s}" stroke-linecap="round"/>`; }
    const hs = 15 * s;
    for (const [k, x, y] of [['x0', r.x0, (r.y0 + r.y1) / 2], ['x1', r.x1, (r.y0 + r.y1) / 2], ['y0', (r.x0 + r.x1) / 2, r.y0], ['y1', (r.x0 + r.x1) / 2, r.y1]]) o += `<circle cx="${x}" cy="${y}" r="${hs}" fill="#fff" stroke="#2f4bd8" stroke-width="${3 * s}" style="pointer-events:none"/><circle data-edge="${k}" cx="${x}" cy="${y}" r="${hs * 2.4}" fill="transparent"/>`;
  }
  fa.innerHTML = o + '</svg>';
  const svg = fa.querySelector('svg'), pt = e => { const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return { x: q.x, y: q.y }; };
  let drag = null;
  svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); drag = { edge: e.target.closest('[data-edge]')?.dataset.edge, x: e.clientX, y: e.clientY, moved: false }; });
  svg.addEventListener('pointermove', e => {
    if (!drag) return; if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true; if (!drag.edge || !drag.moved) return;
    const q = pt(e), r2 = FP.rect, k = drag.edge; r2[k] = Math.round(k[0] === 'x' ? clamp(q.x, 0, W) : clamp(q.y, 0, H));
    if (r2.x1 - r2.x0 < 10) r2[k] = k === 'x0' ? r2.x1 - 10 : r2.x0 + 10; if (r2.y1 - r2.y0 < 10) r2[k] = k === 'y0' ? r2.y1 - 10 : r2.y0 + 10;
    FP.ops = []; const d = drag; fpDraw(); fpFoot(); drag = d; FP.el.querySelector('#fpsvg').setPointerCapture?.(e.pointerId);
  });
  svg.addEventListener('pointerup', e => {
    const d = drag; drag = null; if (!d) return;
    if (d.edge && d.moved) { FP.ops = detectOpenings(FP.A, FP.rect); fpDraw(); fpFoot(); return; }
    if (d.moved) return;
    const q = pt(e), r2 = detectRoom(FP.A, Math.round(q.x), Math.round(q.y));
    if (r2) { FP.rect = r2; FP.ops = detectOpenings(FP.A, r2); fpDraw(); fpFoot(); }
    else { const w = W * .12, h = H * .12; FP.rect = { x0: Math.round(clamp(q.x - w, 0, W)), y0: Math.round(clamp(q.y - h, 0, H)), x1: Math.round(clamp(q.x + w, 0, W)), y1: Math.round(clamp(q.y + h, 0, H)) }; FP.ops = []; fpDraw(); fpFoot('壁をうまく読み取れませんでした。青い枠の<b>○をドラッグ</b>して、部屋の内側の壁に合わせてください。'); }
  });
}
function fpScale() { const r = FP.rect; if (!r) return 0; const wpx = r.x1 - r.x0, hpx = r.y1 - r.y0; if (FP.mode === 'jo') { const j = parseFloat(String(FP.jo).replace(/[^\d.]/g, '')); return j > 0 ? Math.sqrt(j * JO * 1e4 / (wpx * hpx)) : 0; } const w = parseFloat(FP.wcm); return w > 0 ? w / wpx : 0; }
function fpFoot(msg) {
  const ff = FP.el.querySelector('#ff');
  if (!FP.rect) { ff.innerHTML = `<p class="msg">${msg}</p>`; return; }
  const nd = FP.ops.filter(o => o.type === 'door').length, nw = FP.ops.length - nd;
  ff.innerHTML = `<div class="msg">${msg || '青い枠がずれていたら<b>○をドラッグ</b>して直せます。別の部屋をタップすると選び直せます。'}<br><span class="note">見つけたもの：窓 ${nw}・ドア ${nd}（<span style="color:#27a0d8">━</span> 窓　<span style="color:#e07b39">━</span> ドア）。あとから平面図で直せます。</span></div>
   <div style="display:grid;gap:6px"><div class="seg"><button data-m="jo" class="${FP.mode === 'jo' ? 'on' : ''}">帖数で</button><button data-m="w" class="${FP.mode === 'w' ? 'on' : ''}">横幅で</button></div>
   ${FP.mode === 'jo' ? `<label class="fld">この部屋の広さ（帖）<input type="text" inputmode="decimal" id="fpin" value="${esc(FP.jo)}" placeholder="例：8"></label>` : `<label class="fld">枠の横幅（cm）<input type="text" inputmode="numeric" id="fpin" value="${esc(FP.wcm)}" placeholder="例：360"></label>`}</div>
   <div style="display:grid;gap:6px"><span class="note" id="fpdim"></span><button class="btn big pri" id="fpgo">この部屋でつくる</button></div>`;
  const upd = () => { const s = fpScale(), r = FP.rect, d = ff.querySelector('#fpdim'), b = ff.querySelector('#fpgo'); if (s) { d.textContent = `幅 ${Math.round((r.x1 - r.x0) * s / 5) * 5} × 奥行き ${Math.round((r.y1 - r.y0) * s / 5) * 5} cm`; b.disabled = false; } else { d.textContent = FP.mode === 'jo' ? '図面の「〇帖」を入れてください' : '横幅を入れてください'; b.disabled = true; } };
  ff.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { FP.mode = b.dataset.m; fpFoot(msg); });
  const inp = ff.querySelector('#fpin'); inp.oninput = () => { if (FP.mode === 'jo') FP.jo = inp.value; else FP.wcm = inp.value; upd(); };
  ff.querySelector('#fpgo').onclick = fpCreate; upd();
}
function fpCreate() {
  const s = fpScale(), r = FP.rect; if (!s) return;
  const room = toRoom(r, FP.ops, s); room.w = clamp(room.w, 150, 2000); room.d = clamp(room.d, 150, 2000);
  const label = FP.mode === 'jo' ? `${String(FP.jo).replace(/[^\d.]/g, '')}帖` : `${room.w}×${room.d}`;
  const p = blankPlan(`間取り図の部屋（${label}）`, room.w, room.d);
  if (room.openings.length) p.openings = room.openings.map(o => ({ ...o, pos: clamp(o.pos, 0, Math.max(0, wallLen(p.room, o.wall) - o.width)) }));
  /* 下敷き：部屋の枠と図面が重なるように置く（小さくして保存） */
  const c = FP.canvas, k = Math.min(1, 1000 / Math.max(c.width, c.height)), c2 = document.createElement('canvas'); c2.width = Math.round(c.width * k); c2.height = Math.round(c.height * k); c2.getContext('2d').drawImage(c, 0, 0, c2.width, c2.height);
  const sx = room.w / (r.x1 - r.x0), sy = room.d / (r.y1 - r.y0);
  p.under = { src: c2.toDataURL('image/jpeg', .7), x: -r.x0 * sx, y: -r.y0 * sy, w: c.width * sx, h: c.height * sy, op: .35 };
  p.at = Date.now(); st.plans[p.id] = p; closeFloorplan(); view = '2d'; switchPlan(p.id); go('edit');
  toast('部屋ができました。窓やドアが違っていたら、平面図でタップして直せます', 4500);
}

/* ---------- 画面切り替え ---------- */
function go(s) {
  if (screen === 'edit' && s !== 'edit') thumb();
  if (screen === 'compare') disposeCmp(); if (screen === 'learn') disposeEx();
  screen = s; document.querySelectorAll('.screen').forEach(x => x.classList.toggle('on', x.id === 's-' + s)); document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.v === s));
  if (s === 'edit') { refresh(); requestAnimationFrame(() => { v3.resize(); p2.fit(false); p2.draw(); }); }
  if (s === 'compare') renderCompare(); if (s === 'learn') renderLearn(); if (s === 'log') renderLog(); if (s === 'house') renderHouse();
  document.querySelectorAll('.nav button').forEach(b => { if (s === 'house' && b.dataset.v === 'edit') b.classList.add('on'); });
  scrollTo(0, 0);
}

/* ---------- 家全体の間取り ---------- */
function roomSVG(p) {
  const R = p.room, T = 10, f = FLOORS[p.floor]?.color || '#c8a172';
  let o = `<rect width="${R.w}" height="${R.d}" fill="${f}" fill-opacity=".38"/>`;
  for (const it of [...p.items].sort((a, b) => (byType(a.t).flat ? 0 : 1) - (byType(b.t).flat ? 0 : 1))) o += `<g transform="translate(${it.x} ${it.y}) rotate(${it.rot || 0})">${symbol(it)}</g>`;
  /* 壁（開口部の所は抜く） */
  const band = (s, a, b) => s === 'N' ? [a, -T, b - a, T] : s === 'S' ? [a, R.d, b - a, T] : s === 'W' ? [-T, a, T, b - a] : [R.w, a, T, b - a];
  for (const s of ['N', 'E', 'S', 'W']) {
    const L = s === 'N' || s === 'S' ? R.w : R.d, ops = p.openings.filter(q => q.wall === s).sort((a, b) => a.pos - b.pos);
    let u = s === 'N' || s === 'S' ? -T : 0; const end = s === 'N' || s === 'S' ? L + T : L;
    for (const q of ops) { if (q.pos > u) { const [x, y, w, h] = band(s, u, q.pos); o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--wall2d)"/>`; } u = Math.max(u, q.pos + q.width); }
    if (end > u) { const [x, y, w, h] = band(s, u, end); o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--wall2d)"/>`; }
    for (const q of ops) {
      const [x, y, w, h] = band(s, q.pos, q.pos + q.width), hor = s === 'N' || s === 'S';
      if (q.type === 'window') o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--bg)" stroke="var(--ink)" stroke-width="1" vector-effect="non-scaling-stroke"/>` + (hor ? `<line x1="${x}" x2="${x + w}" y1="${y + h / 2}" y2="${y + h / 2}"` : `<line y1="${y}" y2="${y + h}" x1="${x + w / 2}" x2="${x + w / 2}"`) + ` stroke="var(--ink)" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
      else if (q.type === 'open') o += `<rect x="${x - (hor ? 0 : 4)}" y="${y - (hor ? 4 : 0)}" width="${w + (hor ? 0 : 8)}" height="${h + (hor ? 8 : 0)}" fill="var(--stage)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" fill-opacity=".38"/>`;
      else if (q.type === 'door') {
        const Lw = q.width, hL = q.hinge === 'L'; let hx, hy, ex, ey, sw;
        if (s === 'N') { hx = hL ? q.pos : q.pos + Lw; hy = 0; ex = hx; ey = Lw; sw = hL ? 0 : 1; }
        if (s === 'S') { hx = hL ? q.pos : q.pos + Lw; hy = R.d; ex = hx; ey = R.d - Lw; sw = hL ? 1 : 0; }
        if (s === 'W') { hx = 0; hy = hL ? q.pos : q.pos + Lw; ex = Lw; ey = hy; sw = hL ? 1 : 0; }
        if (s === 'E') { hx = R.w; hy = hL ? q.pos : q.pos + Lw; ex = R.w - Lw; ey = hy; sw = hL ? 0 : 1; }
        const fx = hor ? (hL ? q.pos + Lw : q.pos) : hx, fy = hor ? hy : (hL ? q.pos + Lw : q.pos);
        o += `<path d="M ${hx} ${hy} L ${ex} ${ey} A ${Lw} ${Lw} 0 0 ${sw} ${fx} ${fy}" fill="var(--ink)" fill-opacity=".04" stroke="var(--ink)" stroke-opacity=".55" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
      }
    }
  }
  return o;
}
function renderHouse() {
  const H = st.house, el = $('house'); if (!H) { go('edit'); return; }
  const rooms = H.rooms.filter(r => st.plans[r.plan]); let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
  const ext = (x, y, w, d) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + d); };
  rooms.forEach(r => ext(r.x, r.y, st.plans[r.plan].room.w, st.plans[r.plan].room.d)); HOUSE_AREAS.forEach(a => ext(a.x, a.y, a.w, a.d));
  const pad = 30, vb = `${x0 - pad} ${y0 - pad} ${x1 - x0 + pad * 2} ${y1 - y0 + pad * 2}`;
  let o = '';
  for (const a of HOUSE_AREAS) {
    o += a.out ? `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.d}" rx="6" fill="none" stroke="var(--sub)" stroke-opacity=".5" stroke-dasharray="6 5" stroke-width="1" vector-effect="non-scaling-stroke"/>`
      : `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.d}" fill="var(--soft)" stroke="var(--wall2d)" stroke-width="6"/>`;
    const v = a.d > a.w * 1.6 && a.w < 130; o += `<text x="${a.x + a.w / 2}" y="${a.y + a.d / 2}" class="hlab sub" ${v ? `transform="rotate(90 ${a.x + a.w / 2} ${a.y + a.d / 2})"` : ''}>${a.n}</text>`;
    if (a.door === 'E') o += `<rect x="${a.x + a.w - 3}" y="${a.y + 15}" width="6" height="80" fill="var(--bg)"/><text x="${a.x + a.w + 6}" y="${a.y + 58}" class="hlab sub" text-anchor="start" style="font-size:14px">入口</text>`;
  }
  for (const r of rooms) {
    const p = st.plans[r.plan], R = p.room, short = p.name.replace(/^新居：/, '').replace(/（.*?）$/, '');
    o += `<g class="hroom" data-room="${p.id}" transform="translate(${r.x} ${r.y})" role="button" tabindex="0" aria-label="${esc(short)}を開く">${roomSVG(p)}
      <rect class="hl" x="2" y="2" width="${R.w - 4}" height="${R.d - 4}" rx="4" fill="transparent"/>
      <text x="${R.w / 2}" y="${R.d / 2 - 6}" class="hlab big">${esc(short)}</text><text x="${R.w / 2}" y="${R.d / 2 + 20}" class="hlab small">${R.w}×${R.d}cm・家具${p.items.filter(i => !byType(i.t).struct).length}点</text></g>`;
  }
  el.innerHTML = `<div class="hero" style="margin-bottom:8px"><div><h1>${esc(H.name)}の間取り</h1><p>部屋をタップすると、その部屋の家具の配置や色を編集できます。</p></div></div>
   <div class="house"><svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet">${o}</svg></div>
   <p class="note">手書きの図面から読み取った目安の配置です。部屋の中の家具や色は、各部屋で変えるとここにも反映されます。</p>`;
  el.querySelectorAll('[data-room]').forEach(g => { const open = () => { switchPlan(g.dataset.room); go('edit'); }; g.addEventListener('click', open); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }); });
}

/* ---------- くらべる ---------- */
const cmp = { A: null, B: null, mode: 'side', view: 'orbit', pick: null, reasons: new Set(), manual: false };
let vA = null, vB = null;
function disposeCmp() { vA?.dispose(); vB?.dispose(); vA = vB = null; }
const VAR_NOTE = { color: '壁・床・家具の色や素材だけを変える', layout: '家具の位置や向き・大きさだけを変える', light: '時間帯やランプ・光の色だけを変える', set: '家具を足したり減らしたりする', free: '何でも自由に変える' };
function makeB(v) {
  const A = st.plans[cmp.A] || P, B = clone(A); B.id = uid(); B.name = `${A.name.replace(/（B：.*?）/, '')}（B：${EXP_VARS[v].replace('だけ', '')}）`; B.exp = { base: A.id, variable: v }; delete B.task; B.at = Date.now();
  st.plans[B.id] = B; if (st.thumbs[A.id]) st.thumbs[B.id] = st.thumbs[A.id]; cmp.A = A.id; cmp.B = B.id; cmp.manual = false;
  switchPlan(B.id); go('edit'); toast(`${EXP_VARS[v]}変えてみましょう。終わったら上の「比べる →」をタップ`, 4000);
}
function pair() {
  if (cmp.manual && st.plans[cmp.A]) return [st.plans[cmp.A], st.plans[cmp.B] || null];
  if (P.exp && st.plans[P.exp.base]) return [st.plans[P.exp.base], P];
  const kid = Object.values(st.plans).filter(p => p.exp?.base === P.id).sort((a, b) => b.at - a.at)[0];
  return [P, kid || null];
}
function renderCompare() {
  disposeCmp(); const [A, B] = pair(); cmp.A = A.id; cmp.B = B?.id || null; const el = $('cmp');
  const ids = Object.values(st.plans).sort((a, b) => b.at - a.at), opt = s => ids.map(p => `<option value="${p.id}"${p.id === s ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
  const chooser = `<details class="box" style="margin-top:12px"${cmp.manual && !B ? ' open' : ''}><summary style="font-weight:700;cursor:pointer;min-height:32px">ほかの案どうしを比べる</summary><div class="row2" style="margin-top:10px"><label class="fld">A<select id="ca">${opt(A.id)}</select></label><label class="fld">B<select id="cb"><option value="">（えらぶ）</option>${opt(B?.id)}</select></label></div></details>`;
  if (!B) {
    el.innerHTML = `<div class="hero"><div><h1>くらべる</h1><p>「${esc(A.name)}」をコピーして、<b>ひとつだけ</b>変えた案Bをつくります。同じ視点で並べると、何が印象を変えたのかが見えてきます。</p></div></div>
     <h3 style="font-size:19px;margin-bottom:10px">何を変えてみる？</h3><div class="vars">${Object.entries(EXP_VARS).map(([k, n]) => `<button data-a="mkb" data-v="${k}"><b>${n.replace('だけ', '')}</b><span>${VAR_NOTE[k]}</span></button>`).join('')}</div>${chooser}`;
  } else {
    el.innerHTML = `<div class="hero"><div><h1>くらべる</h1></div><div class="acts"><button class="btn" data-a="edita">Aを編集</button><button class="btn" data-a="editb">Bを編集</button></div></div>
     <div class="acts" style="margin-bottom:10px;align-items:center"><div class="seg">${[['side', '並べる'], ['slide', 'スライダー']].map(([k, n]) => `<button data-a="cmode" data-v="${k}" class="${cmp.mode === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="chips" id="ccams"></div></div>
     <div class="panes" id="panes"></div><div class="box" id="cdiff" style="margin-top:12px"></div><div class="box" id="decide" style="margin-top:12px"></div>
     <details class="box" style="margin-top:12px"><summary style="font-weight:700;cursor:pointer;min-height:32px">観察の数字を見比べる</summary><div class="grid2"><div><b class="note">A</b>${obsHtml(A, true)}</div><div><b class="note">B</b>${obsHtml(B, true)}</div></div><p class="note" style="margin-top:8px">合計金額 A ${yen(total(A))}／B ${yen(total(B))}</p></details>
     ${chooser}<button class="btn" data-a="newpair" style="margin-top:12px">${IC.add}今の案から新しい実験をはじめる</button>`;
    const o3 = { bg: css('--stage'), readonly: true };
    if (cmp.mode === 'side') $('panes').innerHTML = `<div class="pane"><span class="badge"><b>A</b>${esc(A.name)}</span><div class="v" id="va"></div></div><div class="pane"><span class="badge"><b>B</b>${esc(B.name)}</span><div class="v" id="vb"></div></div>`;
    else $('panes').innerHTML = `<div class="pane slide" id="slide"><span class="badge"><b>A</b>${esc(A.name)}</span><span class="badge r"><b>B</b>${esc(B.name)}</span><div class="v" id="va"></div><div class="v" id="vb" style="clip-path:inset(0 0 0 50%);pointer-events:none"></div><div class="divider" id="div" role="slider" aria-label="AとBの境目" tabindex="0" aria-valuenow="50"><span class="hit"></span></div></div>`;
    vA = make3D($('va'), { ...o3, onCam: v => vB?.follow(v) }); vB = make3D($('vb'), { ...o3, onCam: v => vA?.follow(v) });
    vA.mode = vB.mode = cmp.view; vA.setPlan(A); vB.setPlan(B); vB.follow(vA);
    if (cmp.mode === 'slide') {
      const s = $('slide'), dv = $('div'); let drag = false; const setX = pct => { pct = clamp(pct, 2, 98); dv.style.left = pct + '%'; $('vb').style.clipPath = `inset(0 0 0 ${pct}%)`; dv.setAttribute('aria-valuenow', Math.round(pct)); };
      dv.addEventListener('pointerdown', e => { drag = true; dv.setPointerCapture(e.pointerId); e.stopPropagation(); e.preventDefault(); });
      dv.addEventListener('pointermove', e => { if (!drag) return; const r = s.getBoundingClientRect(); setX((e.clientX - r.left) / r.width * 100); });
      dv.addEventListener('pointerup', () => drag = false); dv.addEventListener('pointercancel', () => drag = false);
      dv.addEventListener('keydown', e => { const n = parseFloat(dv.style.left || '50'); if (e.key === 'ArrowLeft') setX(n - 5); if (e.key === 'ArrowRight') setX(n + 5); });
    }
    renderCmpCams(); renderDiff(A, B); renderDecide();
  }
  const ca = $('ca'), cb = $('cb');
  ca.onchange = () => { cmp.manual = true; cmp.A = ca.value; cmp.B = cb.value && cb.value !== ca.value ? cb.value : null; renderCompare(); };
  cb.onchange = () => { cmp.manual = true; cmp.A = ca.value; cmp.B = cb.value && cb.value !== ca.value ? cb.value : null; renderCompare(); };
}
function renderCmpCams() { const el = $('ccams'); if (!el || !vA) return; const vs = vA.views(st.plans[cmp.A]); el.innerHTML = CAMS.filter(([k]) => k === 'corner' || vs[k]).map(([k, n]) => `<button class="chip${cmp.view === k || (k === 'corner' && /^c\d/.test(cmp.view)) ? ' on' : ''}" data-a="ccam" data-v="${k}">${n}</button>`).join(''); }
function renderDiff(A, B) {
  const d = diff(A, B), cats = Object.keys(d).filter(k => d[k].length), intended = B.exp?.base === A.id ? B.exp.variable : null;
  let msg = !cats.length ? ['warn', 'AとBに違いがありません。「Bを編集」で何か変えてみましょう。'] : cats.length === 1 ? ['ok', `変わったのは<b>${DIFF_N[cats[0]]}</b>だけ。印象の違いは、ほぼこれによるものです。`] : ['warn', `${cats.map(k => DIFF_N[k]).join('・')}が変わっています。どれが効いたか知りたいときは、1つずつ変えた案で比べましょう。`];
  if (intended && intended !== 'free' && cats.length && !cats.includes(intended)) msg = ['warn', `「${EXP_VARS[intended]}」の予定でしたが、変わったのは${cats.map(k => DIFF_N[k]).join('・')}です。`];
  $('cdiff').innerHTML = `<h3>違い</h3>${cats.map(k => `<div class="diff"><span><b>${DIFF_N[k]}</b></span>${d[k].slice(0, 8).map(x => `<span>${esc(x)}</span>`).join('')}${d[k].length > 8 ? `<span>ほか${d[k].length - 8}</span>` : ''}</div>`).join('')}<div class="alert ${msg[0]}">${msg[1]}</div>`;
}
function renderDecide() {
  const el = $('decide'); if (!el) return; const keep = $('cnote')?.value || '';
  el.innerHTML = `<h3>どちらが好き？</h3><p class="note">正解はありません。直感で選んで、理由を残しておくと、自分の好みが見えてきます。</p>
   <div class="choose">${[['A', 'A が好き'], ['B', 'B が好き'], ['=', '決められない']].map(([k, n]) => `<button class="btn big${cmp.pick === k ? ' on' : ''}" data-a="pick" data-v="${k}">${n}</button>`).join('')}</div>
   <div class="chips">${REASONS.map(r => `<button class="chip${cmp.reasons.has(r) ? ' on' : ''}" data-a="reason" data-v="${r}">${r}</button>`).join('')}</div>
   <textarea id="cnote" placeholder="気づいたこと（なくてもOK）" style="margin-top:10px">${esc(keep)}</textarea>
   <button class="btn big pri" data-a="saveexp" style="margin-top:10px;width:100%" ${cmp.pick ? '' : 'disabled'}>記録する</button>`;
}
function small(v) { try { v.R.render(v.scene, v.cam); const s = v.R.domElement, c = document.createElement('canvas'); c.width = 240; c.height = Math.round(240 * s.height / s.width) || 160; c.getContext('2d').drawImage(s, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .7); } catch (e) { return ''; } }
function saveExp() {
  const A = st.plans[cmp.A], B = st.plans[cmp.B], d = diff(A, B);
  st.exps.unshift({ id: uid(), at: Date.now(), a: { id: A.id, name: A.name }, b: { id: B.id, name: B.name }, cats: Object.keys(d).filter(k => d[k].length), changes: Object.values(d).flat().slice(0, 12), intended: B.exp?.variable || null, pick: cmp.pick, reasons: [...cmp.reasons], note: $('cnote').value.trim(), ta: vA ? small(vA) : '', tb: vB ? small(vB) : '' });
  save(); cmp.pick = null; cmp.reasons = new Set(); $('cnote').value = ''; renderDecide(); toast('記録しました。「きろく」で好みの傾向が見られます');
}

/* ---------- まなぶ ---------- */
let learnSel = null, exViews = [];
function disposeEx() { exViews.forEach(v => v.dispose()); exViews = []; }
function renderLearn() {
  disposeEx(); const el = $('learn');
  if (!learnSel) {
    const n = LESSONS.filter(l => st.done[l.id]).length;
    el.innerHTML = `<div class="hero"><div><h1>なぜ、おしゃれに見えるのか。</h1><p>8つのテーマを「見比べて」「手を動かして」学びます。どの課題にも正解は1つではありません。</p></div><div class="stats"><div><b>${n}/${LESSONS.length}</b><span>取り組んだテーマ</span></div></div></div>
     <div class="lgrid">${LESSONS.map(l => `<button class="lcard" data-a="lsel" data-v="${l.id}"><span class="tagl">${l.tag}</span><h3>${l.title}</h3><p>${l.lead}</p>${st.done[l.id] ? '<span class="done">取り組み済み</span>' : ''}</button>`).join('')}</div>`;
    return;
  }
  const L = LESSONS.find(l => l.id === learnSel);
  el.innerHTML = `<button class="btn ghost" data-a="lback" style="padding-left:0">← テーマ一覧</button><div class="lesson" style="margin-top:8px"><div class="txt"><span style="color:var(--acc);font-weight:700;font-size:13px">${L.tag}</span><h1 style="font-size:38px;margin:4px 0 14px">${L.title}</h1><p class="lead">${L.lead}</p>${L.body.map(b => `<p>${b}</p>`).join('')}<div class="view2"><b>見方は一つじゃない</b><br>${L.view}</div>
    <div class="box" style="margin-top:16px"><span style="color:var(--acc);font-weight:700;font-size:12px">課題</span><p style="margin:4px 0 12px;font-size:16px">${L.task.prompt}</p><button class="btn big pri" data-a="ltask" data-v="${L.id}" style="width:100%">この課題に挑戦する</button></div></div>
    <div><div class="acts" style="justify-content:space-between;align-items:center"><h3 style="font-size:20px">見比べる</h3><div class="chips">${[['orbit', '全体'], ['door', '入口から'], ['sofa', 'ソファから'], ['top', '真上']].map(([k, n]) => `<button class="chip" data-a="lcam" data-v="${k}">${n}</button>`).join('')}</div></div>
    <div class="exs" style="margin-top:10px">${L.ex.map((x, i) => `<div class="ex"><div class="pane"><span class="badge">${esc(x.name)}</span><div class="v" id="ex${i}"></div></div><p>${x.note}</p></div>`).join('')}</div><p class="note">指でぐるっと回すと、全部の例が同じ視点で動きます。</p></div></div>`;
  L.ex.forEach((x, i) => { const v = make3D($('ex' + i), { bg: css('--stage'), readonly: true, onCam: me => exViews.forEach(o => o !== me && o.follow(me)) }); v.setPlan(x.make()); exViews.push(v); });
}
function startTask(id) {
  const L = LESSONS.find(l => l.id === id), p = L.task.start(); p.task = id; p.at = Date.now(); st.plans[p.id] = p;
  const lens = { weight: 'weight', flow: 'flow', light: 'light' }[L.lens]; p2.lens = new Set(['dims', ...(lens ? [lens] : [])]);
  view = lens === 'weight' || lens === 'flow' ? '2d' : '3d';
  switchPlan(p.id); go('edit'); pillOpen = true; renderPill();
  if (L.id === 'focal') setTimeout(() => { v3.setView('door'); renderView(); }, 80); if (L.lens === 'light') setTimeout(() => { v3.setView('c1'); renderView(); }, 80);
}
function taskDone() {
  const L = LESSONS.find(l => l.id === P.task); if (!L) return;
  const res = L.task.checks.map(([t, fn]) => { let ok = false; try { ok = !!fn(P); } catch (e) { } return { t, ok }; });
  modal(`<h3>ふりかえり：${esc(L.title)}</h3><p class="note">工夫したところ、迷ったところ、意外だったことを一言。</p><textarea id="jr" placeholder="例：黄色をクッションとアートに散らしたら、なじんだ。"></textarea><div class="acts"><button class="btn pri big" id="jsave">記録する</button><button class="btn big" data-close>まだ続ける</button></div>`, m => m.querySelector('#jsave').onclick = () => {
    thumb(); st.journal.unshift({ id: uid(), at: Date.now(), lesson: L.id, title: L.title, planId: P.id, note: m.querySelector('#jr').value.trim(), checks: res, thumb: st.thumbs[P.id] || '' }); st.done[L.id] = true; save(); closeModal(); pillOpen = false; renderPill(); toast('記録しました。おつかれさまでした');
  });
}

/* ---------- きろく ---------- */
function renderLog() {
  const plans = Object.values(st.plans), E = st.exps, J = st.journal;
  const rc = {}; E.forEach(x => x.reasons.forEach(r => rc[r] = (rc[r] || 0) + 1)); const rs = Object.entries(rc).sort((a, b) => b[1] - a[1]), mx = rs[0]?.[1] || 1;
  const d = dt => new Date(dt).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' });
  $('log').innerHTML = `<div class="hero"><div><h1>きろく</h1><p>比べて選んだ理由と、課題のふりかえりがたまっていきます。データはこの端末の中だけに保存されます。</p></div><div class="stats"><div><b>${plans.length}</b><span>案</span></div><div><b>${E.length}</b><span>比較</span></div><div><b>${J.length}</b><span>ふりかえり</span></div></div></div>
   <div class="box"><h3>あなたが「好き」を選んだ理由</h3>${rs.length ? `<div class="bars">${rs.slice(0, 8).map(([r, n]) => `<div class="bar"><span>${esc(r)}</span><span class="t"><i style="width:${n / mx * 100}%"></i></span><span>${n}</span></div>`).join('')}</div><p class="note" style="margin-top:8px">よく選ぶ言葉が、あなたのインテリアの「軸」の候補です。</p>` : '<p class="note">「くらべる」で好きな方を記録すると、ここに傾向が出ます。</p>'}</div>
   <h2 style="margin:26px 0 10px">比べた記録</h2><div class="elist">${E.map(x => `<div class="erow"><div class="thumbs"><div class="${x.pick === 'A' ? 'win' : ''}">${x.ta ? `<img src="${x.ta}" alt="">` : ''}<span>A</span></div><div class="${x.pick === 'B' ? 'win' : ''}">${x.tb ? `<img src="${x.tb}" alt="">` : ''}<span>B</span></div></div><div><b>${x.pick === '=' ? '決められない' : x.pick + 'が好き'}</b> <span class="note">${d(x.at)}・${x.cats.map(k => DIFF_N[k]).join('・') || '変化なし'}</span><div class="diff">${x.reasons.map(r => `<span>${esc(r)}</span>`).join('')}</div>${x.note ? `<p style="margin:4px 0 0;font-size:14px">${esc(x.note)}</p>` : ''}</div><button class="btn ghost" data-a="delexp" data-v="${x.id}">削除</button></div>`).join('') || '<p class="note">まだありません。</p>'}</div>
   <h2 style="margin:26px 0 10px">ふりかえり</h2><div class="elist">${J.map(x => `<div class="erow"><div class="thumbs">${x.thumb ? `<div class="win"><img src="${x.thumb}" alt=""></div>` : ''}</div><div><b>${esc(x.title)}</b> <span class="note">${d(x.at)}</span>${x.note ? `<p style="margin:4px 0 0;font-size:14px">${esc(x.note)}</p>` : ''}</div><button class="btn ghost" data-a="deljr" data-v="${x.id}">削除</button></div>`).join('') || '<p class="note">まだありません。「まなぶ」の課題に挑戦してみましょう。</p>'}</div>
   <div class="grid2" style="margin-top:26px"><div class="box"><h3>予算：${esc(P.name)}</h3>${P.items.length ? `<div class="bars">${P.items.map(i => `<div class="bar" style="grid-template-columns:minmax(0,1fr) auto"><span>${esc(nm(i))} <span class="note">${i.w}×${i.d}×${i.h}</span></span><span>${+i.price ? yen(i.price) : '<span class="note">未入力</span>'}</span></div>`).join('')}</div><div class="budget" style="margin-top:12px"><span>合計</span><b>${yen(total(P))}</b></div>` : '<p class="note">家具がありません。</p>'}</div>
   <div class="box"><h3>お気に入り</h3><b class="note">マイ家具</b><div class="diff">${st.myItems.map(m => `<span>${esc(m.name)} <button class="btn ghost" data-a="delmy" data-v="${m.id}" style="min-height:28px;padding:0 6px">×</button></span>`).join('') || '<span>家具の「くわしく」→「マイ家具に登録」</span>'}</div>
    <b class="note" style="display:block;margin-top:12px">パレット</b>${st.palettes.map(p => `<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><div class="ratio" style="width:160px;height:20px">${p.colors.map(c => `<i style="flex:1;background:${c}"></i>`).join('')}</div><span class="note">${esc(p.name)}</span><button class="btn ghost" data-a="delpal" data-v="${p.id}" style="min-height:32px;padding:0 8px">×</button></div>`).join('') || '<p class="note">「観察」から保存できます。</p>'}</div></div>
   <div class="box" style="margin-top:12px"><h3>データ</h3><p class="note" style="margin-bottom:10px">ブラウザのデータを消すと記録も消えます。ときどき書き出して保管してください。</p><div class="acts"><button class="btn" data-a="exportd">書き出す</button><button class="btn" data-a="importd">読み込む</button><button class="btn ghost danger" data-a="wipe">すべて消す</button></div></div>`;
}
function exportData() {
  const json = JSON.stringify({ app: 'interior-lab', ver: 1, at: Date.now(), data: st }), url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  modal(`<h3>データを書き出す</h3><p class="note">ファイルに保存するか、文字をコピーして保管してください（${Math.round(json.length / 1024)}KB）。</p><div class="acts"><a class="btn pri" href="${url}" download="interior-lab-${new Date().toISOString().slice(0, 10)}.json">ファイルに保存</a><button class="btn" id="cp">文字をコピー</button><button class="btn ghost" data-close>閉じる</button></div>`, m => m.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(json); toast('コピーしました'); } catch (e) { toast('コピーできませんでした。「ファイルに保存」を使ってください'); } });
}
function importData() {
  modal(`<h3>データを読み込む</h3><input type="file" accept=".json,application/json" id="imf"><textarea id="imt" placeholder="または、書き出した文字をここに貼り付け"></textarea><div class="seg wide"><button data-im="merge" class="on">今のデータに追加</button><button data-im="replace">置き換える</button></div><div class="acts"><button class="btn pri" id="imgo">読み込む</button><button class="btn" data-close>やめる</button></div>`, m => {
    let mode = 'merge'; m.querySelectorAll('[data-im]').forEach(b => b.onclick = () => { mode = b.dataset.im; m.querySelectorAll('[data-im]').forEach(x => x.classList.toggle('on', x === b)); });
    m.querySelector('#imf').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(t => m.querySelector('#imt').value = t); };
    m.querySelector('#imgo').onclick = () => {
      let o; try { o = JSON.parse(m.querySelector('#imt').value); o = o.data || o; if (!o.plans) throw 0; } catch (e) { return toast('読み込めませんでした。書き出したデータか確かめてください'); }
      if (mode === 'replace') { Object.keys(st).forEach(k => delete st[k]); Object.assign(st, { plans: {}, exps: [], journal: [], myItems: [], palettes: [], done: {}, thumbs: {}, ui: {} }, o); }
      else { Object.assign(st.plans, o.plans || {}); st.exps = [...(o.exps || []), ...st.exps]; st.journal = [...(o.journal || []), ...st.journal]; st.myItems = [...st.myItems, ...(o.myItems || [])]; st.palettes = [...st.palettes, ...(o.palettes || [])]; Object.assign(st.done, o.done || {}); Object.assign(st.thumbs, o.thumbs || {}); }
      store.data = st; if (!st.plans[st.cur]) st.cur = Object.keys(st.plans)[0]; P = st.plans[st.cur]; sel = null; hist = []; save(); closeModal(); renderLog(); $('planname').textContent = P.name; toast('読み込みました');
    };
  });
}
function wipeAll() { modal(`<h3>すべてのデータを消しますか？</h3><p class="note">案・比べた記録・ふりかえり・マイ家具がすべて消えます。</p><div class="acts"><button class="btn pri" id="yes" style="background:var(--bad);border-color:var(--bad)">すべて消す</button><button class="btn" data-close>やめる</button></div>`, m => m.querySelector('#yes').onclick = () => { Object.keys(st).forEach(k => delete st[k]); Object.assign(st, { plans: {}, exps: [], journal: [], myItems: [], palettes: [], done: {}, thumbs: {}, ui: {}, ver: 1 }); const s = sampleRoom(); st.plans[s.id] = s; st.cur = s.id; P = s; sel = null; hist = []; save(); closeModal(); renderLog(); $('planname').textContent = P.name; }); }

/* ---------- 起動 ---------- */
function start() {
  v3.setPlan(P); refresh(); $('loading')?.remove();
  if (inHouse(P.id)) go('house');
  if (!st.ui.welcomed) { st.ui.welcomed = 1; save(); toast(screen === 'house' ? '部屋をタップすると、その部屋を編集できます' : '下の「家具を置く」から始めましょう。間取り図からつくるときは「部屋」へ', 4500); }
}
const hot = window.claude && window.claude.hot;
hot && hot.ready ? hot.ready(start) : start();
window.__lab = { st, get P() { return P; }, v3, p2, go, LESSONS };
