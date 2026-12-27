/* インテリア実験室 — 画面と操作 */
import { store, uid, clone, esc, yen, clamp, SWATCH, FLOORS, MATS, CURTAINS, TIMES, blankPlan, wallLen, colorName, kelvin, aabb } from './model.js';
import { CATALOG, CATS, byType, blocks } from './catalog.js';
import { View3D } from './view3d.js';
import { Plan2D, iconSVG, snapItem } from './plan2d.js';
import { colorRatio, balance, openness, lighting, focal, diff, DIFF_N, tightSpots } from './analyze.js';
import { LESSONS, sampleRoom, mk, REASONS, EXP_VARS } from './lessons.js';

const $ = id => document.getElementById(id);
if (!window.THREE || !THREE.OrbitControls) { $('loading').textContent = '3D表示の部品を読み込めませんでした。通信状況を確認して、もう一度開いてください。'; throw new Error('three missing'); }
const st = store.load();
if (!Object.keys(st.plans).length) { const p = sampleRoom(); st.plans[p.id] = p; st.cur = p.id; }
if (!st.plans[st.cur]) st.cur = Object.keys(st.plans)[0];
let P = st.plans[st.cur], sel = null, selOp = null, screen = 'edit', view = 'split', cat = 'すべて', q = '', hist = [], fut = [], live = false;
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/* ---------- 共通 ---------- */
let tt; function toast(t) { document.querySelectorAll('.toast').forEach(n => n.remove()); const n = document.createElement('div'); n.className = 'toast'; n.textContent = t; document.body.appendChild(n); clearTimeout(tt); tt = setTimeout(() => n.remove(), 2600); }
function modal(html, onMount) { closeModal(); const m = document.createElement('div'); m.className = 'mod'; m.innerHTML = `<div class="in" role="dialog" aria-modal="true">${html}</div>`; m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) closeModal(); }); document.body.appendChild(m); onMount?.(m); m.querySelector('input,textarea,button')?.focus(); return m; }
function closeModal() { document.querySelectorAll('.mod').forEach(n => n.remove()); }
let saveT; function save() { clearTimeout(saveT); saveT = setTimeout(() => { P.at = Date.now(); const ok = store.save(); const s = $('savest'); s.textContent = ok ? 'この端末に保存済み' : '保存できません（容量がいっぱい。下敷き画像を外すか、データを書き出して整理してください）'; s.classList.toggle('bad', !ok); }, 300); }
const strip = p => JSON.stringify({ ...p, under: null });
function rec() { hist.push(strip(P)); if (hist.length > 80) hist.shift(); fut = []; }
function restore(s) { const u = P.under, o = JSON.parse(s); o.under = u; st.plans[o.id] = o; P = o; if (!P.items.find(i => i.id === sel)) sel = null; }
function undo() { if (!hist.length) return; fut.push(strip(P)); restore(hist.pop()); refresh(); }
function redo() { if (!fut.length) return; hist.push(strip(P)); restore(fut.pop()); refresh(); }
const cur = () => P.items.find(i => i.id === sel);
const nm = it => it.name || byType(it.t).n;
const total = p => p.items.reduce((a, i) => a + (+i.price || 0), 0);
function clampIn(it) { if (byType(it.t).wall) return; const b = aabb(it), R = P.room; if (b.x0 < 0) it.x -= b.x0; if (b.x1 > R.w) it.x -= b.x1 - R.w; if (b.y0 < 0) it.y -= b.y0; if (b.y1 > R.d) it.y -= b.y1 - R.d; it.x = Math.round(it.x); it.y = Math.round(it.y); }

/* ---------- 編集画面 ---------- */
const v3 = new View3D($('v3d'), {
  bg: css('--stage') || '#ebe7e0', accent: '#2f4bd8',
  onPick(id) { sel = id; selOp = null; p2.sel = id; p2.selOp = null; p2.draw(); v3.highlight(id); renderIns(); },
  onDragStart() { rec(); },
  onDrag(id, x, y) { const it = P.items.find(i => i.id === id); if (!it) return; it.x = Math.round(x); it.y = Math.round(y); snapItem(P, it, false); clampIn(it); if (sel !== id) { sel = id; p2.sel = id; } p2.draw(); v3.moveItem(it); },
  onDragEnd() { refresh({ v3: false }); }
});
const keep2d = [...$('v2d').querySelectorAll('.vlabel,.zoom')];
let rebuildQ = false; const rebuild = () => { if (rebuildQ) return; rebuildQ = true; requestAnimationFrame(() => { rebuildQ = false; v3.setPlan(P, { noCam: true }); }); };
const p2 = new Plan2D($('v2d'), {
  onSelect(id, op) { sel = id; selOp = op || null; v3.highlight(id); renderIns(); },
  onBegin() { rec(); },
  onLive(it, k) { if (it) { clampIn(it); if (k === 'move') v3.moveItem(it); else rebuild(); } else rebuild(); },
  onCommit() { refresh(); }
});
$('v2d').append(...keep2d);
function refresh(o = {}) {
  renderPlanSel();
  if (screen !== 'edit') { save(); return; }
  p2.selOp = selOp; p2.set(P, sel);
  if (o.v3 !== false) v3.setPlan(P, { noCam: true }); v3.highlight(sel);
  if (o.ins !== false) renderIns(); renderObs(); renderTask(); renderExp(); renderTools(); save(); thumbLater();
}
let thT; function thumbLater() { clearTimeout(thT); thT = setTimeout(thumb, 2500); }
function thumb() { try { if (screen !== 'edit' || !v3.R.domElement.width) return; v3.R.render(v3.scene, v3.cam); const s = v3.R.domElement, c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * s.height / s.width) || 200; c.getContext('2d').drawImage(s, 0, 0, c.width, c.height); st.thumbs[P.id] = c.toDataURL('image/jpeg', .72); save(); } catch (e) { } }

/* カタログ */
function renderCat() {
  const chips = ['すべて', ...(st.myItems.length ? ['マイ家具'] : []), ...CATS];
  $('catchips').innerHTML = chips.map(c => `<button class="chip${c === cat ? ' on' : ''}" data-a="cat" data-v="${c}">${c}</button>`).join('');
  let L = cat === 'マイ家具' ? st.myItems.map(m => ({ ...byType(m.t), ...m, n: m.name, my: m.id })) : CATALOG.filter(c => cat === 'すべて' || c.cat === cat);
  if (q) L = (cat === 'すべて' ? [...st.myItems.map(m => ({ ...byType(m.t), ...m, n: m.name, my: m.id })), ...CATALOG] : L).filter(c => (c.n + c.cat).includes(q));
  $('cards').innerHTML = L.map(c => `<div class="card" draggable="true" data-a="add" data-t="${c.t}" data-my="${c.my || ''}" title="クリックで追加／ドラッグで好きな場所へ" role="button" tabindex="0">${iconSVG(c)}<span>${esc(c.n)}</span><small>${c.w}×${c.d}${c.price ? '・' + yen(c.price) : ''}</small></div>`).join('') || '<p class="note">見つかりませんでした</p>';
}
function freeSpot(it) {
  const R = P.room, B = P.items.filter(blocks).map(aabb);
  if (!blocks(it)) return { x: R.w / 2, y: R.d / 2 };
  for (let r = 0; r < Math.max(R.w, R.d); r += 20) for (let a = 0; a < 12; a++) {
    const x = R.w / 2 + Math.cos(a / 12 * Math.PI * 2) * r, y = R.d / 2 + Math.sin(a / 12 * Math.PI * 2) * r, t = { ...it, x, y }, b = aabb(t);
    if (b.x0 < 0 || b.y0 < 0 || b.x1 > R.w || b.y1 > R.d) continue;
    if (!B.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)) return { x: Math.round(x), y: Math.round(y) };
  }
  return { x: R.w / 2, y: R.d / 2 };
}
function addItem(t, my, at) {
  rec(); const m = my ? st.myItems.find(x => x.id === my) : null;
  const it = mk(m ? m.t : t, 0, 0, 0, m ? { w: m.w, d: m.d, h: m.h, color: m.color, sub: m.sub, mat: m.mat, price: m.price || 0, name: m.name } : {});
  if (byType(it.t).hang) it.z = Math.max(150, P.room.h - 60 - it.h);
  const s = at || freeSpot(it); it.x = Math.round(s.x); it.y = Math.round(s.y); snapItem(P, it, false); clampIn(it);
  P.items.push(it); sel = it.id; selOp = null; refresh();
}
$('cards').addEventListener('dragstart', e => { const c = e.target.closest('.card'); if (!c) return; e.dataTransfer.setData('text/plain', JSON.stringify({ t: c.dataset.t, my: c.dataset.my })); e.dataTransfer.effectAllowed = 'copy'; });
$('cards').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.closest('.card')?.click(); });
$('views').addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
$('views').addEventListener('drop', e => {
  e.preventDefault(); let d; try { d = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (x) { return; }
  const at = e.target.closest('#v3d') ? v3.floorPoint(e) : e.target.closest('#v2d') ? p2.pt(e) : null; addItem(d.t, d.my, at);
});
$('q').addEventListener('input', e => { q = e.target.value.trim(); renderCat(); });

/* ツールバー */
const LENS = { dims: '寸法', flow: '動線', weight: '重さ', light: '光' };
const VIEWN = { orbit: '全体', top: '真上', door: '入口から', sofa: 'ソファから', c0: '角1', c1: '角2', c2: '角3', c3: '角4' };
function renderTools() {
  $('tools').innerHTML = `<div class="seg" role="group" aria-label="表示">${[['2d', '平面図'], ['split', '並べる'], ['3d', '3D']].map(([k, n]) => `<button data-a="view" data-v="${k}" class="${view === k ? 'on' : ''}">${n}</button>`).join('')}</div>
   <span class="lbl">観察レンズ</span><div class="seg">${Object.entries(LENS).map(([k, n]) => `<button data-a="lens" data-v="${k}" class="${p2.lens.has(k) ? 'on' : ''}" aria-pressed="${p2.lens.has(k)}">${n}</button>`).join('')}</div>
   <span class="lbl">時間</span><div class="seg">${Object.entries(TIMES).map(([k, n]) => `<button data-a="set" data-f="light.time" data-v="${k}" class="${P.light.time === k ? 'on' : ''}">${n}</button>`).join('')}</div>
   <div class="grow"></div>
   <button class="btn sm ghost" data-a="undo" ${hist.length ? '' : 'disabled'} title="元に戻す (Ctrl+Z)">↶ 戻す</button><button class="btn sm ghost" data-a="redo" ${fut.length ? '' : 'disabled'} title="やり直す">↷</button>
   <button class="btn sm" data-a="shot">画像にする</button>`;
  const vs = v3.views(P);
  $('views3d').innerHTML = Object.entries(VIEWN).filter(([k]) => vs[k]).map(([k, n]) => `<button data-a="cam" data-v="${k}" class="${v3.mode === k ? 'on' : ''}">${n}</button>`).join('');
  $('views').className = 'views ' + (view === '2d' ? 'v2d' : view === '3d' ? 'v3d' : '');
}

/* 右パネル */
const sw = (f, cur, groups = SWATCH) => groups.map(([g, cs]) => `<div class="swl">${g}</div><div class="sw">${cs.map(c => `<button data-a="sw" data-f="${f}" data-v="${c}" style="background:${c}" class="${String(cur).toLowerCase() === c ? 'on' : ''}" title="${colorName(c)}" aria-label="${colorName(c)}"></button>`).join('')}</div>`).join('') + `<div class="sw"><input type="color" data-f="${f}" value="${cur}" aria-label="自由に色をえらぶ"><span class="note">自由に選ぶ</span></div>`;
const myPal = () => st.palettes.length ? [['マイパレット', [...new Set(st.palettes.flatMap(p => p.colors))].slice(0, 16)]] : [];
const num = (f, v, label, min = 0, step = 1) => `<label class="fld">${label}<input type="number" data-f="${f}" value="${v}" min="${min}" step="${step}"></label>`;
const seg = (f, cur, opts) => `<div class="seg">${Object.entries(opts).map(([k, n]) => `<button data-a="set" data-f="${f}" data-v="${k}" class="${String(cur) === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
function renderIns() {
  if (!$('insMain')) $('ins').innerHTML = '<div id="insMain"></div><div class="sec" id="obs"></div>';
  const it = cur(), op = P.openings.find(o => o.id === selOp), M = $('insMain');
  if (it) {
    const c = byType(it.t), subLabel = c.cat === '植物' ? '鉢の色' : c.light ? '支柱・金具の色' : c.t.startsWith('bed') ? 'フレームの色' : '脚・フレームの色';
    M.innerHTML = `<h3>${esc(nm(it))}</h3><p class="note" style="margin:0 0 8px">${esc(c.cat)}・ドラッグで移動、Deleteで削除、Rで回転</p>
     <label class="fld">名前<input type="text" data-f="it.name" value="${esc(it.name || '')}" placeholder="${esc(c.n)}"></label>
     <div class="sec"><b>大きさ（cm）</b><div class="row">${num('it.w', it.w, '幅', 1)}${num('it.d', it.d, '奥行き', 1)}${num('it.h', it.h, '高さ', 1)}</div>
     <div class="row" style="margin-top:6px">${num('it.rot', it.rot || 0, '向き（度）', 0, 15)}${num('it.z', it.z || 0, '床からの高さ', 0)}${num('it.price', it.price || 0, '価格（円）', 0, 100)}</div></div>
     <div class="sec"><b>色</b>${sw('it.color', it.color, [...myPal(), ...SWATCH])}</div>
     ${c.t === 'tv' ? '' : `<div class="sec"><b>${subLabel}</b>${sw('it.sub', it.sub || c.sub, [SWATCH[1], ['その他', ['#2b2523', '#4a4846', '#c9c2b6', '#efebe3', '#d9a62e', '#c8553d', '#6f6a63', '#e7e1d6']]])}</div>`}
     <div class="sec"><b>素材</b><select data-f="it.mat" aria-label="素材">${Object.entries(MATS).map(([k, m]) => `<option value="${k}"${it.mat === k ? ' selected' : ''}>${m.n}</option>`).join('')}</select>
      ${c.pat || it.t === 'cushion' ? `<div style="margin-top:8px">${seg('it.pat', it.pat || 'plain', { plain: '無地', stripe: 'ストライプ', border: 'ボーダー', check: 'チェック' })}</div>` : ''}
      ${c.art ? `<div style="margin-top:8px">${seg('it.art', it.art || c.art, { abstract: '抽象', line: 'ライン', photo: '写真風' })}</div>` : ''}</div>
     ${c.light ? `<div class="sec"><b>あかり</b><label class="tg"><input type="checkbox" data-f="it.on" ${it.on !== false ? 'checked' : ''}> 点灯する</label>
      <label class="fld" style="margin-top:6px">色温度 <span id="kv">${it.k || c.light.k}K・${kname(it.k || c.light.k)}</span><input type="range" min="2200" max="6500" step="100" data-f="it.k" value="${it.k || c.light.k}"></label>
      <p class="note">照明は見た目の簡易シミュレーションです（明るさの計算はしていません）。</p></div>` : ''}
     <div class="sec" style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-a="dup">複製</button><button class="btn sm" data-a="rot90">90°回す</button><button class="btn sm" data-a="mine">マイ家具に登録</button><button class="btn sm" data-a="del" style="color:var(--bad)">削除</button></div>`;
  } else if (op) {
    M.innerHTML = `<h3>${op.type === 'door' ? 'ドア' : '窓'}</h3><p class="note" style="margin:0 0 8px">平面図で窓やドアをドラッグすると、壁に沿って動かせます。</p>
     <div class="sec"><b>種類と位置</b>${seg('op.type', op.type, { window: '窓', door: 'ドア' })}<div style="margin-top:6px">${seg('op.wall', op.wall, { N: '上の壁', E: '右の壁', S: '下の壁', W: '左の壁' })}</div>
     <div class="row2" style="margin-top:8px">${num('op.pos', op.pos, '壁の端から（cm）')}${num('op.width', op.width, '幅', 30)}${num('op.height', op.height, '高さ', 30)}${op.type === 'window' ? num('op.sill', op.sill, '床からの高さ') : ''}</div>
     ${op.type === 'door' ? `<div style="margin-top:8px">${seg('op.hinge', op.hinge || 'R', { L: '左に吊る', R: '右に吊る' })}</div>` : ''}</div>
     <div class="sec"><button class="btn sm" data-a="delop" style="color:var(--bad)">この${op.type === 'door' ? 'ドア' : '窓'}を消す</button> <button class="btn sm" data-a="desel">部屋の設定に戻る</button></div>`;
  } else {
    const L = P.light;
    M.innerHTML = `<h3>部屋</h3><label class="fld">案の名前<input type="text" data-f="name" value="${esc(P.name)}"></label>
     <div class="sec"><b>大きさ（cm）</b><div class="row">${num('room.w', P.room.w, '幅', 150, 5)}${num('room.d', P.room.d, '奥行き', 150, 5)}${num('room.h', P.room.h, '天井高', 200, 5)}</div><p class="note">6畳 ≒ 360×270、8畳 ≒ 360×360、10畳 ≒ 450×360</p></div>
     <div class="sec"><b>壁の色</b>${sw('wall', P.wall, [...myPal(), SWATCH[0], SWATCH[2], SWATCH[3]])}
      <div style="margin-top:8px"><span class="note">アクセントウォール（1面だけ色を変える）</span><div style="margin-top:4px">${seg('accent.side', P.accent?.side || '', { '': 'なし', N: '上', E: '右', S: '下', W: '左' })}</div></div>
      ${P.accent?.side ? sw('accent.color', P.accent.color, [SWATCH[3], SWATCH[4], SWATCH[1]]) : ''}</div>
     <div class="sec"><b>床</b><div class="floors">${Object.entries(FLOORS).map(([k, f]) => `<button data-a="set" data-f="floor" data-v="${k}" class="${P.floor === k ? 'on' : ''}"><i style="background:${f.color}"></i>${f.n}</button>`).join('')}</div></div>
     <div class="sec"><b>カーテン</b>${seg('curtain.style', P.curtain.style, CURTAINS)}${P.curtain.style !== 'none' ? sw('curtain.color', P.curtain.color, [SWATCH[0], SWATCH[2], SWATCH[3]]) : ''}</div>
     <div class="sec"><b>照明（簡易シミュレーション）</b>${seg('light.time', L.time, TIMES)}
      <label class="tg" style="margin-top:8px"><input type="checkbox" data-f="light.ceil" ${L.ceil ? 'checked' : ''}> 天井のシーリングライト</label>
      ${L.ceil ? `<label class="fld">天井の色温度 <span>${L.ceilK}K・${kname(L.ceilK)}</span><input type="range" min="2200" max="6500" step="100" data-f="light.ceilK" value="${L.ceilK}"></label>` : ''}
      <label class="fld" style="margin-top:6px">全体の明るさ<input type="range" min="0.4" max="1.6" step="0.05" data-f="light.bright" value="${L.bright ?? 1}"></label>
      <p class="note">ランプは家具一覧の「照明」から置けます。選ぶと色温度を変えられます。</p></div>
     <div class="sec"><b>窓とドア</b>${P.openings.map(o => `<button class="btn sm" data-a="selop" data-v="${o.id}" style="margin:0 4px 4px 0">${o.type === 'door' ? 'ドア' : '窓'}（${{ N: '上', E: '右', S: '下', W: '左' }[o.wall]}・${o.width}cm）</button>`).join('')}<div style="display:flex;gap:6px;margin-top:4px"><button class="btn sm" data-a="addop" data-v="window">＋ 窓</button><button class="btn sm" data-a="addop" data-v="door">＋ ドア</button></div></div>
     <div class="sec"><b>間取り図を下敷きにする</b><input type="file" accept="image/*" data-f="under" aria-label="間取り画像">
      ${P.under ? `<label class="fld">濃さ<input type="range" min="0.1" max="1" step="0.05" data-f="under.op" value="${P.under.op}"></label><div class="row">${num('under.w', Math.round(P.under.w), '画像の幅(cm)', 10)}${num('under.x', Math.round(P.under.x || 0), '横ずらし')}${num('under.y', Math.round(P.under.y || 0), '縦ずらし')}</div><p class="note">図面の壁と、部屋の枠が重なるように「画像の幅」とずらしを調整します。</p><button class="btn sm" data-a="delunder">下敷きを外す</button>` : '<p class="note">不動産サイトの間取り図などを読み込むと、寸法を合わせる目安にできます。画像はこの端末にだけ保存されます。</p>'}</div>
     <div class="sec"><b>予算</b><div class="budget"><span class="note">${P.items.length}点のうち価格入力 ${P.items.filter(i => +i.price).length}点</span><b>${yen(total(P))}</b></div><p class="note">家具を選んで価格を入れると合計されます。一覧は「記録」画面に。</p></div>
     <div class="sec"><b>メモ</b><textarea data-f="note" placeholder="この案で試したいこと、気づいたこと">${esc(P.note || '')}</textarea></div>`;
  }
  renderObs();
}
const kname = k => k <= 3000 ? '電球色' : k <= 3800 ? '温白色' : k <= 4500 ? '白色' : k <= 5500 ? '昼白色' : '昼光色';
function obsHtml(p, compact) {
  const cr = colorRatio(p), b = balance(p), o = openness(p), l = lighting(p), f = focal(p), ts = tightSpots(p);
  const top = cr.groups.slice(0, 8);
  return `<div class="obs">
   <div><div class="ratio" title="見えている面積の目安">${top.map(g => `<i style="width:${g.pct}%;background:${g.color}" title="${esc(g.name)} ${Math.round(g.pct)}%"></i>`).join('')}</div>
   <div class="legend" style="margin-top:4px">${top.slice(0, compact ? 4 : 6).map(g => `<span><i style="background:${g.color}"></i>${esc(g.name)} ${Math.round(g.pct)}%</span>`).join('')}</div>
   <p class="note" style="margin:4px 0 0">ベース ${Math.round(cr.base)}%・メイン ${Math.round(cr.main)}%・アクセント ${Math.round(cr.acc)}%（よく言われる目安 70:25:5）</p></div>
   <div class="meter"><span>左右の重さ</span><div class="t"><i style="width:${b.left}%;opacity:.75"></i><span class="mid"></span></div><span>${Math.round(b.left)}:${Math.round(b.right)}</span></div>
   <div class="meter"><span>奥と手前</span><div class="t"><i style="width:${b.top}%;opacity:.75"></i><span class="mid"></span></div><span>${Math.round(b.top)}:${Math.round(b.bottom)}</span></div>
   <div class="meter"><span>床の余白</span><div class="t"><i style="width:${o.freePct}%;background:var(--ok)"></i></div><span>${Math.round(o.freePct)}%</span></div>
   <p class="note" style="margin:0">60cm未満のすき間：<b style="color:${ts.length ? 'var(--bad)' : 'var(--ok)'}">${ts.length}か所</b>／あかり：<b>${l.count}灯</b>${l.count ? `（平均 ${Math.round(l.avgK / 100) * 100}K${l.spread > 500 ? '・色温度がばらばら' : ''}）` : ''}<br>目が行きやすい候補：${f.slice(0, 2).map(x => `<b>${esc(x.it.name || byType(x.it.t).n)}</b>`).join('、') || 'なし'}</p></div>`;
}
function renderObs() { if (!$('obs')) return; $('obs').innerHTML = `<b>観察メモ</b><p class="note" style="margin:-4px 0 8px">数字は見た目の目安で、採点ではありません。</p>${obsHtml(P)}<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><button class="btn sm" data-a="savepal">この配色をパレットに保存</button></div>`; }

/* 課題カード・実験バナー */
let taskMin = false;
function renderTask() {
  const L = P.task && LESSONS.find(l => l.id === P.task); if (!L) { $('taskbox').innerHTML = ''; return; }
  const res = L.task.checks.map(([t, fn]) => { let ok = false; try { ok = !!fn(P); } catch (e) { } return [t, ok]; });
  $('taskbox').innerHTML = `<div class="task${taskMin ? ' min' : ''}"><div style="display:flex;justify-content:space-between;gap:8px;align-items:start"><div><div class="lab">課題・${esc(L.title)}</div><h3>${L.task.prompt.replace(/<\/?b>/g, '')}</h3></div><button class="btn sm ghost" data-a="taskmin" aria-label="たたむ">${taskMin ? '▾' : '▴'}</button></div>
   <div class="body"><p class="note" style="margin:6px 0 0">ヒント：${esc(L.task.hint)}</p><ul>${res.map(([t, ok]) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? '●' : '○'}</i><span>${esc(t)}</span></li>`).join('')}</ul>
   <p class="note" style="margin:0 0 8px">チェックは観察の手がかりです。全部そろわなくても、自分が良いと思えたら完成です。</p>
   <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm pri" data-a="taskdone">できた・ふりかえる</button><button class="btn sm" data-a="lesson" data-v="${L.id}">レッスンを読む</button></div></div></div>`;
}
function renderExp() {
  const base = P.exp && st.plans[P.exp.base]; if (!base) { $('expbox').innerHTML = ''; return; }
  const d = diff(base, P), v = P.exp.variable, cats = Object.keys(d).filter(k => d[k].length);
  $('expbox').innerHTML = `<div class="exp"><span>実験中：${esc(EXP_VARS[v] || '')}</span>${cats.length ? cats.map(k => `<span class="c${v !== 'free' && k !== v ? ' bad' : ''}">${DIFF_N[k]} ${d[k].length}</span>`).join('') : '<span class="c">まだ変化なし</span>'}<button class="btn sm" data-a="tocmp">比較する</button></div>`;
}

/* 入力欄 */
function target(path) { if (path.startsWith('it.')) return [cur(), path.slice(3)]; if (path.startsWith('op.')) return [P.openings.find(o => o.id === selOp), path.slice(3)]; const ks = path.split('.'); let o = P; for (let i = 0; i < ks.length - 1; i++) { o[ks[i]] = o[ks[i]] ?? {}; o = o[ks[i]]; } return [o, ks[ks.length - 1]]; }
function setPath(path, val) {
  const [o, k] = target(path); if (!o) return; o[k] = val;
  const it = cur();
  if (path.startsWith('room.')) { P.room.w = clamp(P.room.w, 150, 2000); P.room.d = clamp(P.room.d, 150, 2000); P.room.h = clamp(P.room.h, 200, 400); P.openings.forEach(op => { op.pos = clamp(op.pos, 0, Math.max(0, wallLen(P.room, op.wall) - op.width)); }); P.items.forEach(i => { snapItem(P, i, true); clampIn(i); }); }
  if (it && path.startsWith('it.')) { if (['w', 'd', 'h'].includes(k)) it[k] = Math.max(1, it[k] || 1); if (k === 'rot') it.rot = ((it.rot % 360) + 360) % 360; snapItem(P, it, true); clampIn(it); }
  if (path.startsWith('op.')) { const op = P.openings.find(x => x.id === selOp); op.pos = clamp(op.pos, 0, Math.max(0, wallLen(P.room, op.wall) - op.width)); if (path === 'op.type') { if (op.type === 'door') { op.sill = 0; op.height = 200; op.width = Math.min(op.width, 90); op.hinge = op.hinge || 'R'; } else { op.sill = 80; op.height = 120; } } }
}
const val = el => el.type === 'checkbox' ? el.checked : (el.type === 'number' || el.type === 'range') ? +el.value : el.value;
$('ins').addEventListener('input', e => {
  const f = e.target.dataset.f; if (!f || e.target.type === 'file') return; if (!live) { rec(); live = true; }
  setPath(f, val(e.target));
  if (f === 'it.k') { const s = $('kv'); if (s) s.textContent = `${e.target.value}K・${kname(+e.target.value)}`; }
  p2.set(P, sel); rebuild(); renderObs(); renderTask(); renderExp(); save();
  if (f === 'name') renderPlanSel();
});
$('ins').addEventListener('change', e => {
  live = false; const el = e.target, f = el.dataset.f; if (!f) return;
  if (el.type === 'file') return loadUnder(el.files[0]);
  const keep = el.type === 'number' || el.type === 'text' || el.tagName === 'TEXTAREA';
  refresh({ ins: !keep });
});
function loadUnder(file) {
  if (!file) return; const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); rec(); P.under = { src: c.toDataURL('image/jpeg', .8), w: P.room.w, h: P.room.w * img.height / img.width, x: 0, y: 0, op: .5 }; refresh(); toast('図面の壁と部屋の枠が重なるよう、「画像の幅」を調整してください'); }; img.src = r.result; }; r.readAsDataURL(file);
}

/* ---------- クリック操作 ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el) return; const a = el.dataset.a, v = el.dataset.v, it = cur();
  const A = {
    go: () => { if (v === 'learn') learnSel = null; go(v); }, cat: () => { cat = v; renderCat(); }, add: () => addItem(el.dataset.t, el.dataset.my),
    view: () => { view = v; renderTools(); setTimeout(() => { p2.fit(true); p2.draw(); }, 30); },
    lens: () => { p2.lens.has(v) ? p2.lens.delete(v) : p2.lens.add(v); p2.draw(); renderTools(); },
    cam: () => { v3.setView(v); renderTools(); },
    set: () => { rec(); const f = el.dataset.f; setPath(f, v); if (f === 'light.ceil') P.light.ceil = v === 'true'; refresh(); },
    sw: () => { rec(); setPath(el.dataset.f, v); refresh(); },
    undo, redo, zin: () => p2.zoom(1 / 1.25), zout: () => p2.zoom(1.25), zfit: () => { p2.fit(true); p2.draw(); },
    dup: () => { if (!it) return; rec(); const n = { ...clone(it), id: uid(), x: it.x + 20, y: it.y + 20 }; clampIn(n); P.items.push(n); sel = n.id; refresh(); },
    rot90: () => { if (!it) return; rec(); it.rot = ((it.rot || 0) + 90) % 360; snapItem(P, it, true); clampIn(it); refresh(); },
    del: () => delSel(),
    mine: () => { if (!it) return; st.myItems.push({ id: uid(), t: it.t, name: nm(it), w: it.w, d: it.d, h: it.h, color: it.color, sub: it.sub, mat: it.mat, price: +it.price || 0 }); save(); renderCat(); toast('「マイ家具」に登録しました（家具一覧から何度でも置けます）'); },
    selop: () => { selOp = v; sel = null; p2.selOp = v; p2.sel = null; p2.draw(); v3.highlight(null); renderIns(); },
    desel: () => { selOp = null; sel = null; p2.selOp = null; p2.sel = null; p2.draw(); renderIns(); },
    delop: () => { rec(); P.openings = P.openings.filter(o => o.id !== selOp); selOp = null; refresh(); },
    addop: () => { rec(); const w = v === 'door' ? 80 : 120, wall = P.openings.some(o => o.wall === 'N') ? (P.openings.some(o => o.wall === 'E') ? 'W' : 'E') : 'N', o = { id: uid(), type: v, wall, pos: Math.max(0, Math.round((wallLen(P.room, wall) - w) / 2)), width: w, height: v === 'door' ? 200 : 120, sill: v === 'door' ? 0 : 80, hinge: 'R' }; P.openings.push(o); selOp = o.id; sel = null; refresh(); },
    delunder: () => { rec(); P.under = null; refresh(); },
    shot: () => shot(), savepal: () => { const g = colorRatio(P).groups.slice(0, 6).map(x => x.color); st.palettes.unshift({ id: uid(), name: P.name, colors: g, at: Date.now() }); save(); toast('パレットに保存しました（色見本の「マイパレット」に出ます）'); renderIns(); },
    taskmin: () => { taskMin = !taskMin; renderTask(); }, taskdone: () => taskDone(),
    lesson: () => { learnSel = v; go('learn'); }, tocmp: () => { cmp.a = P.exp.base; cmp.b = P.id; go('compare'); },
    newplan: () => newPlan(), open: () => { switchPlan(v); go('edit'); }, dupplan: () => { const n = clone(st.plans[v]); n.id = uid(); n.name += ' のコピー'; delete n.exp; delete n.task; st.plans[n.id] = n; if (st.thumbs[v]) st.thumbs[n.id] = st.thumbs[v]; save(); renderLog(); renderPlanSel(); },
    delplan: () => confirmDel(v), mkb: () => makeB(), cmode: () => { cmp.mode = v; renderCompare(); }, ccam: () => { cmp.view = v; vA?.setView(v); vB?.setView(v); renderCmpViews(); },
    pick: () => { cmp.pick = v; renderDecide(); }, reason: () => { cmp.reasons.has(v) ? cmp.reasons.delete(v) : cmp.reasons.add(v); renderDecide(); }, saveexp: () => saveExp(),
    edita: () => { switchPlan(cmp.a); go('edit'); }, editb: () => { switchPlan(cmp.b); go('edit'); },
    lsel: () => { learnSel = v; renderLearn(); scrollTo(0, 0); }, lback: () => { learnSel = null; renderLearn(); }, lcam: () => { exViews.forEach(x => x.setView(v)); },
    ltask: () => startTask(v), delexp: () => { st.exps = st.exps.filter(x => x.id !== v); save(); renderLog(); }, deljr: () => { st.journal = st.journal.filter(x => x.id !== v); save(); renderLog(); },
    delmy: () => { st.myItems = st.myItems.filter(x => x.id !== v); save(); renderLog(); renderCat(); }, delpal: () => { st.palettes = st.palettes.filter(x => x.id !== v); save(); renderLog(); },
    exportd: () => exportData(), importd: () => importData(), wipe: () => wipeAll()
  };
  A[a]?.();
});
function delSel() { if (!cur()) return; rec(); P.items = P.items.filter(i => i.id !== sel); sel = null; refresh(); }
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (document.querySelector('.mod')) return closeModal(); if (screen === 'edit') { sel = null; selOp = null; refresh(); } return; }
  if (screen !== 'edit' || document.querySelector('.mod') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  const it = cur(), mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (!it) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delSel(); }
  else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); document.querySelector('[data-a="dup"]')?.click(); }
  else if (e.key.toLowerCase() === 'r') { rec(); it.rot = ((it.rot || 0) + (e.shiftKey ? 90 : 15)) % 360; snapItem(P, it, true); clampIn(it); refresh(); }
  else if (e.key.startsWith('Arrow')) { e.preventDefault(); if (!e.repeat) rec(); const s = e.shiftKey ? 10 : 1; if (e.key === 'ArrowLeft') it.x -= s; if (e.key === 'ArrowRight') it.x += s; if (e.key === 'ArrowUp') it.y -= s; if (e.key === 'ArrowDown') it.y += s; snapItem(P, it, true); clampIn(it); p2.draw(); v3.moveItem(it); renderObs(); save(); }
});

/* ---------- 画像の書き出し ---------- */
function svgPng(cb) {
  const keepVb = p2.vb, keepSel = p2.sel, keepOp = p2.selOp, R = P.room;
  p2.vb = { x: -70, y: -70, w: R.w + 140, h: R.d + 140 }; p2.sel = null; p2.selOp = null; p2.draw();
  const s = p2.svg.cloneNode(true), vb = p2.vb;
  p2.vb = keepVb; p2.sel = keepSel; p2.selOp = keepOp; p2.draw();
  const W = 1600, H = Math.round(W * vb.h / vb.w);
  s.setAttribute('width', W); s.setAttribute('height', H); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const v = n => css(n) || '#000', st2 = `text{font-family:sans-serif}.dim line{stroke:${v('--sub')}}.dim text,.tag{fill:${v('--ink')};paint-order:stroke;stroke:${v('--bg')};stroke-width:3px;font-weight:700}.tag.bad{fill:#d6453a}.tag.warn{fill:#c98a12}.tag.acc{fill:#2f4bd8}.clr line{stroke:#2e8a5c;stroke-width:1.5px;stroke-dasharray:3 2}.clr.bad line{stroke:#d6453a}.hd{display:none}`;
  let txt = new XMLSerializer().serializeToString(s).replace(/var\((--[\w-]+)\)/g, (m, n) => v(n)).replace('>', `><rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="${v('--bg')}"/><style>${st2}</style>`);
  txt = txt.replace(/currentColor/g, v('--ink'));
  const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(img, 0, 0); cb(c.toDataURL('image/png')); }; img.onerror = () => cb(null);
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(txt);
}
function shot() {
  const d3 = v3.snapshot();
  const fn = (s) => `${P.name.replace(/[\\/:*?"<>|]/g, '')}-${s}.png`;
  modal(`<h3>画像にする</h3><div class="seg"><button class="on" data-k="3d">3D</button><button data-k="2d">平面図</button></div><img id="shotimg" src="${d3}" alt="部屋の画像"><div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn pri" id="shotdl" href="${d3}" download="${esc(fn('3d'))}">画像を保存</a><button class="btn" data-close>閉じる</button></div><p class="note">3Dは今の視点のまま保存されます。保存ボタンが効かない環境では、画像を右クリック（スマホは長押し）して保存してください。</p>`, m => {
    m.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { m.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b)); if (b.dataset.k === '3d') { m.querySelector('#shotimg').src = d3; m.querySelector('#shotdl').href = d3; m.querySelector('#shotdl').download = fn('3d'); } else svgPng(u => { if (!u) return toast('平面図を画像にできませんでした'); m.querySelector('#shotimg').src = u; m.querySelector('#shotdl').href = u; m.querySelector('#shotdl').download = fn('plan'); }); });
  });
}

/* ---------- 案の管理 ---------- */
function renderPlanSel() { const L = Object.values(st.plans).sort((a, b) => b.at - a.at); $('plansel').innerHTML = L.map(p => `<option value="${p.id}"${p.id === P.id ? ' selected' : ''}>${esc(p.name)}</option>`).join(''); }
$('plansel').addEventListener('change', e => { switchPlan(e.target.value); if (screen !== 'edit') go('edit'); });
function switchPlan(id) { if (!st.plans[id]) return; if (screen === 'edit') thumb(); st.cur = id; P = st.plans[id]; sel = null; selOp = null; hist = []; fut = []; save(); if (screen === 'edit') { v3.built = false; refresh(); } renderPlanSel(); }
function newPlan() {
  modal(`<h3>新しい案</h3><div class="grid2" style="margin:0"><button class="box" data-k="sample" style="text-align:left"><b>サンプルのリビング</b><p class="note">家具の入った4.2×3.6mの部屋から始める</p></button><button class="box" data-k="dup" style="text-align:left"><b>今の案を複製</b><p class="note">「${esc(P.name)}」をコピーして別の案に</p></button></div>
   <div class="box"><b>空の部屋から</b><div class="row" style="margin-top:8px"><label class="fld">幅<input type="number" id="nw" value="360"></label><label class="fld">奥行き<input type="number" id="nd" value="270"></label><label class="fld">天井高<input type="number" id="nh" value="240"></label></div><label class="fld" style="margin-top:6px">名前<input type="text" id="nn" value="新しい部屋"></label><button class="btn pri" data-k="blank" style="margin-top:8px">この大きさでつくる</button></div><button class="btn" data-close>やめる</button>`, m => {
    m.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { let p; const k = b.dataset.k; if (k === 'sample') p = sampleRoom(); else if (k === 'dup') { p = clone(P); p.id = uid(); p.name += ' のコピー'; delete p.exp; delete p.task; } else { p = blankPlan(m.querySelector('#nn').value || '新しい部屋', clamp(+m.querySelector('#nw').value || 360, 150, 2000), clamp(+m.querySelector('#nd').value || 270, 150, 2000)); p.room.h = clamp(+m.querySelector('#nh').value || 240, 200, 400); }
      p.at = Date.now(); st.plans[p.id] = p; closeModal(); switchPlan(p.id); go('edit'); toast('新しい案をつくりました'); });
  });
}
function confirmDel(id) { const p = st.plans[id]; modal(`<h3>「${esc(p.name)}」を消しますか？</h3><p class="note">この案は元に戻せません。比較実験の記録は残ります。</p><div style="display:flex;gap:8px"><button class="btn pri" id="yes" style="background:var(--bad);border-color:var(--bad)">消す</button><button class="btn" data-close>やめる</button></div>`, m => m.querySelector('#yes').onclick = () => { delete st.plans[id]; delete st.thumbs[id]; if (!Object.keys(st.plans).length) { const s = sampleRoom(); st.plans[s.id] = s; } if (P.id === id) { P = Object.values(st.plans)[0]; st.cur = P.id; sel = null; hist = []; } save(); closeModal(); renderLog(); renderPlanSel(); }); }

/* ---------- 画面切り替え ---------- */
function go(s) {
  if (screen === 'edit' && s !== 'edit') thumb();
  if (screen === 'compare') disposeCmp(); if (screen === 'learn') disposeEx();
  screen = s; document.querySelectorAll('.screen').forEach(x => x.classList.toggle('on', x.id === 's-' + s)); document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.v === s));
  if (s === 'edit') { refresh(); setTimeout(() => { v3.resize(); p2.fit(false); p2.draw(); }, 20); }
  if (s === 'compare') renderCompare(); if (s === 'learn') renderLearn(); if (s === 'log') renderLog();
  scrollTo(0, 0);
}

/* ---------- 比較実験 ---------- */
const cmp = { a: null, b: null, mode: 'side', view: 'orbit', pick: null, reasons: new Set() };
let vA = null, vB = null, pA = null, pB = null;
function disposeCmp() { vA?.dispose(); vB?.dispose(); pA?.dispose(); pB?.dispose(); vA = vB = pA = pB = null; }
function makeB() {
  const A = st.plans[cmp.a]; if (!A) return;
  modal(`<h3>実験案Bをつくる</h3><p>「${esc(A.name)}」をコピーして、Bをつくります。<b>何を変えるか</b>を1つ決めると、印象の違いの原因がわかりやすくなります。</p><div class="reasons">${Object.entries(EXP_VARS).map(([k, n]) => `<button class="btn" data-k="${k}">${n}</button>`).join('')}</div><button class="btn ghost" data-close>やめる</button>`, m => {
    m.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const B = clone(A); B.id = uid(); B.name = `${A.name}（B：${EXP_VARS[b.dataset.k].replace('だけ', '')}）`; B.exp = { base: A.id, variable: b.dataset.k }; delete B.task; B.at = Date.now(); st.plans[B.id] = B; if (st.thumbs[A.id]) st.thumbs[B.id] = st.thumbs[A.id]; closeModal(); switchPlan(B.id); go('edit'); toast(`${EXP_VARS[b.dataset.k]}変えてみましょう。終わったら上の「比較する」へ`); });
  });
}
function renderCompare() {
  disposeCmp();
  const ids = Object.values(st.plans).sort((a, b) => b.at - a.at).map(p => p.id);
  if (!cmp.a || !st.plans[cmp.a]) cmp.a = P.exp && st.plans[P.exp.base] ? P.exp.base : P.id;
  if (!cmp.b || !st.plans[cmp.b] || cmp.b === cmp.a) cmp.b = P.exp && P.exp.base === cmp.a ? P.id : ids.find(i => i !== cmp.a && st.plans[i].exp?.base === cmp.a) || ids.find(i => i !== cmp.a) || null;
  const opt = sel => ids.map(i => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(st.plans[i].name)}</option>`).join('');
  const A = st.plans[cmp.a], B = cmp.b && st.plans[cmp.b];
  $('cmp').innerHTML = `<div class="hero" style="margin-top:0"><div><h1>比較実験</h1><p>同じ部屋の2つの案を、同じ視点で並べます。変える要素を1つにしぼると、「なぜ印象が変わったのか」が見えてきます。</p></div>
    <div class="cmpbar"><label class="fld">A（基準）<select id="ca">${opt(cmp.a)}</select></label><label class="fld">B（実験）<select id="cb">${B ? opt(cmp.b) : '<option>案がありません</option>'}</select></label><button class="btn pri" data-a="mkb">Aから実験案Bをつくる</button></div></div>
   ${B ? `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div class="seg">${[['side', '並べる'], ['slide', 'スライダー'], ['plan', '平面図']].map(([k, n]) => `<button data-a="cmode" data-v="${k}" class="${cmp.mode === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="cmpviews" id="cmpviews"></div><div class="grow"></div><button class="btn sm" data-a="edita">Aを編集</button><button class="btn sm" data-a="editb">Bを編集</button></div>
   <div class="panes" id="panes"></div>
   <div class="grid2"><div class="box" id="cdiff"></div><div class="box"><h3>観察の比較</h3><div class="grid2" style="margin:0"><div><b class="note">A</b>${obsHtml(A, true)}</div><div><b class="note">B</b>${obsHtml(B, true)}</div></div><p class="note" style="margin:8px 0 0">合計金額 A ${yen(total(A))}／B ${yen(total(B))}</p></div></div>
   <div class="box" id="decide" style="margin-top:12px"></div>` : `<div class="box"><p>比べる案がまだ1つしかありません。「Aから実験案Bをつくる」で、コピーを作って一部だけ変えてみましょう。</p></div>`}`;
  $('ca').onchange = e => { cmp.a = e.target.value; if (cmp.b === cmp.a) cmp.b = null; renderCompare(); };
  if ($('cb')) $('cb').onchange = e => { cmp.b = e.target.value; renderCompare(); };
  if (!B) return;
  const panes = $('panes');
  if (cmp.mode === 'plan') {
    panes.innerHTML = `<div class="pane" style="background:var(--bg)"><span class="badge"><b>A</b>${esc(A.name)}</span><div class="v" id="pa"></div></div><div class="pane" style="background:var(--bg)"><span class="badge"><b>B</b>${esc(B.name)}</span><div class="v" id="pb"></div></div>`;
    pA = new Plan2D($('pa'), {}); pB = new Plan2D($('pb'), {}); [pA, pB].forEach(x => { x.el.style.pointerEvents = 'none'; x.lens = new Set(['flow']); }); pA.set(A, null); pB.set(B, null);
  } else {
    const opt3 = { bg: css('--stage'), readonly: true };
    if (cmp.mode === 'side') { panes.innerHTML = `<div class="pane"><span class="badge"><b>A</b>${esc(A.name)}</span><div class="v" id="va"></div></div><div class="pane"><span class="badge"><b>B</b>${esc(B.name)}</span><div class="v" id="vb"></div></div>`; }
    else { panes.innerHTML = `<div class="pane slide" id="slide"><span class="badge"><b>A</b>${esc(A.name)}</span><span class="badge r"><b>B</b>${esc(B.name)}</span><div class="v" id="va"></div><div class="v top3" id="vb"></div><div class="divider" id="div" role="slider" aria-label="AとBの境目" tabindex="0" aria-valuenow="50"></div></div>`; }
    vA = new View3D($('va'), { ...opt3, onCam: v => vB?.follow(v) }); vB = new View3D($('vb'), { ...opt3, onCam: v => vA?.follow(v) });
    vA.mode = vB.mode = cmp.view; vA.setPlan(A); vB.setPlan(B); vB.follow(vA);
    if (cmp.mode === 'slide') {
      const s = $('slide'), dv = $('div'); let drag = false; const setX = pct => { pct = clamp(pct, 2, 98); dv.style.left = pct + '%'; $('vb').style.clipPath = `inset(0 0 0 ${pct}%)`; dv.setAttribute('aria-valuenow', Math.round(pct)); };
      dv.addEventListener('pointerdown', e => { drag = true; dv.setPointerCapture(e.pointerId); e.stopPropagation(); });
      dv.addEventListener('pointermove', e => { if (!drag) return; const r = s.getBoundingClientRect(); setX((e.clientX - r.left) / r.width * 100); });
      dv.addEventListener('pointerup', () => drag = false);
      dv.addEventListener('keydown', e => { const n = parseFloat(dv.style.left || '50'); if (e.key === 'ArrowLeft') setX(n - 5); if (e.key === 'ArrowRight') setX(n + 5); });
      $('vb').style.pointerEvents = 'none';
    }
  }
  renderCmpViews(); renderDiff(); renderDecide();
}
function renderCmpViews() { const el = $('cmpviews'); if (!el) return; if (cmp.mode === 'plan') { el.innerHTML = ''; return; } const vs = (vA || {}).views?.(st.plans[cmp.a]) || {}; el.innerHTML = Object.entries(VIEWN).filter(([k]) => vs[k]).map(([k, n]) => `<button class="chip${cmp.view === k ? ' on' : ''}" data-a="ccam" data-v="${k}">${n}</button>`).join(''); }
function renderDiff() {
  const A = st.plans[cmp.a], B = st.plans[cmp.b], d = diff(A, B), cats = Object.keys(d).filter(k => d[k].length), intended = B.exp?.base === A.id ? B.exp.variable : null;
  let msg = !cats.length ? ['warn', 'AとBに違いがありません。Bを編集して、何か1つ変えてみましょう。'] : cats.length === 1 ? ['ok', `変わったのは<b>${DIFF_N[cats[0]]}</b>だけ。印象の違いは、ほぼこの要素によるものと考えられます。`] : ['warn', `${cats.map(k => DIFF_N[k]).join('・')}の${cats.length}種類が変わっています。どれが効いたのか切り分けたいときは、1つずつ変えた案をつくって比べましょう。`];
  if (intended && intended !== 'free' && cats.length && !cats.includes(intended)) msg = ['warn', `この実験は「${EXP_VARS[intended]}」の予定でしたが、変わったのは${cats.map(k => DIFF_N[k]).join('・')}です。`];
  $('cdiff').innerHTML = `<h3>AとBの違い</h3>${cats.map(k => `<div class="diff"><span><b>${DIFF_N[k]}</b></span>${d[k].slice(0, 10).map(x => `<span>${esc(x)}</span>`).join('')}${d[k].length > 10 ? `<span>ほか${d[k].length - 10}</span>` : ''}</div>`).join('')}<div class="alert ${msg[0]}">${msg[1]}</div>`;
}
function renderDecide() {
  const el = $('decide'); if (!el) return;
  el.innerHTML = `<h3>どちらが好き？</h3><p class="note" style="margin:0">正解はありません。直感で選んで、理由を言葉にしておくと、自分の好みの傾向が見えてきます。</p>
   <div class="choose">${[['A', 'Aが好き'], ['B', 'Bが好き'], ['=', 'どちらも／決められない']].map(([k, n]) => `<button class="btn${cmp.pick === k ? ' on' : ''}" data-a="pick" data-v="${k}">${n}</button>`).join('')}</div>
   <div class="reasons">${REASONS.map(r => `<button class="chip${cmp.reasons.has(r) ? ' on' : ''}" data-a="reason" data-v="${r}">${r}</button>`).join('')}</div>
   <textarea id="cnote" placeholder="気づいたこと（例：黄色が2か所にあると、ばらばらに見えなかった）"></textarea>
   <button class="btn pri" data-a="saveexp" style="margin-top:8px" ${cmp.pick ? '' : 'disabled'}>記録する</button>`;
}
function small(v) { try { v.R.render(v.scene, v.cam); const s = v.R.domElement, c = document.createElement('canvas'); c.width = 240; c.height = Math.round(240 * s.height / s.width) || 160; c.getContext('2d').drawImage(s, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .7); } catch (e) { return ''; } }
function saveExp() {
  const A = st.plans[cmp.a], B = st.plans[cmp.b], d = diff(A, B);
  st.exps.unshift({ id: uid(), at: Date.now(), a: { id: A.id, name: A.name }, b: { id: B.id, name: B.name }, cats: Object.keys(d).filter(k => d[k].length), changes: Object.values(d).flat().slice(0, 12), intended: B.exp?.variable || null, pick: cmp.pick, reasons: [...cmp.reasons], note: $('cnote').value.trim(), ta: vA ? small(vA) : st.thumbs[A.id] || '', tb: vB ? small(vB) : st.thumbs[B.id] || '' });
  save(); cmp.pick = null; cmp.reasons = new Set(); renderDecide(); toast('記録しました。「記録」画面で好みの傾向が見られます');
}

/* ---------- 学ぶ ---------- */
let learnSel = null, exViews = [];
function disposeEx() { exViews.forEach(v => v.dispose()); exViews = []; }
function renderLearn() {
  disposeEx(); const el = $('learn');
  if (!learnSel) {
    const n = LESSONS.filter(l => st.done[l.id]).length;
    el.innerHTML = `<div class="hero"><div><h1>なぜ、おしゃれに見えるのか。</h1><p>8つのテーマを、読むだけでなく「見比べて」「手を動かして」学びます。どの課題にも正解は1つではありません。気づいたことを記録して、自分の好みの軸を育てましょう。</p></div><div class="stats" style="justify-content:flex-end"><div><b>${n}/${LESSONS.length}</b><span>取り組んだテーマ</span></div><div><b>${st.journal.length}</b><span>ふりかえり</span></div></div></div>
     <div class="lgrid">${LESSONS.map(l => `<button class="lcard" data-a="lsel" data-v="${l.id}"><span class="tagl">${l.tag}</span><h3>${l.title}</h3><p>${l.lead}</p>${st.done[l.id] ? '<span class="done">取り組み済み</span>' : ''}</button>`).join('')}</div>`;
    return;
  }
  const L = LESSONS.find(l => l.id === learnSel);
  el.innerHTML = `<button class="btn sm ghost" data-a="lback">← テーマ一覧</button><div class="lesson" style="margin-top:10px"><div class="txt"><span class="tagl" style="color:var(--acc);font-weight:700;font-size:13px">${L.tag}</span><h1 style="font-size:40px;margin:4px 0 14px">${L.title}</h1><p class="lead">${L.lead}</p>${L.body.map(b => `<p>${b}</p>`).join('')}<div class="view"><b>見方は一つじゃない</b><br>${L.view}</div>
    <div class="box" style="margin-top:16px"><span class="lab" style="color:var(--acc);font-weight:700;font-size:12px">課題</span><p style="margin:4px 0 10px;font-size:16px">${L.task.prompt}</p><button class="btn pri" data-a="ltask" data-v="${L.id}">この課題に挑戦する</button><p class="note" style="margin:8px 0 0">課題用の部屋が新しい案として作られ、編集画面に移ります。</p></div></div>
    <div><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h3 style="font-size:20px">見比べる</h3><div class="cmpviews" style="margin:0">${[['orbit', '全体'], ['door', '入口から'], ['sofa', 'ソファから'], ['top', '真上']].map(([k, n]) => `<button class="chip" data-a="lcam" data-v="${k}">${n}</button>`).join('')}</div></div>
    <div class="exs n${L.ex.length}" style="margin-top:8px">${L.ex.map((x, i) => `<div class="ex"><div class="pane"><span class="badge">${esc(x.name)}</span><div class="v" id="ex${i}"></div></div><p>${x.note}</p></div>`).join('')}</div><p class="note">ドラッグで回転、ホイールで拡大。視点は全部の例で連動します。</p></div></div>`;
  L.ex.forEach((x, i) => { const v = new View3D($('ex' + i), { bg: css('--stage'), readonly: true, onCam: me => exViews.forEach(o => o !== me && o.follow(me)) }); v.setPlan(x.make()); exViews.push(v); });
}
function startTask(id) {
  const L = LESSONS.find(l => l.id === id), p = L.task.start(); p.task = id; p.at = Date.now(); st.plans[p.id] = p;
  const lens = { weight: 'weight', flow: 'flow', light: 'light' }[L.lens]; p2.lens = new Set(['dims', ...(lens ? [lens] : [])]); taskMin = false;
  switchPlan(p.id); go('edit'); if (L.lens === 'light') { view = 'split'; setTimeout(() => { v3.setView('c1'); renderTools(); }, 80); } if (L.id === 'focal') setTimeout(() => { v3.setView('door'); renderTools(); }, 80);
}
function taskDone() {
  const L = LESSONS.find(l => l.id === P.task); if (!L) return;
  const res = L.task.checks.map(([t, fn]) => { let ok = false; try { ok = !!fn(P); } catch (e) { } return { t, ok }; });
  modal(`<h3>ふりかえり：${esc(L.title)}</h3><p class="note">どこを工夫しましたか？ 迷ったところ、意外だったことも書いておくと、あとで見返したときに役立ちます。</p><textarea id="jr" placeholder="例：黄色をクッションとアートと花瓶に散らしたら、なじんだ。ラグまで黄色にすると主張しすぎた。"></textarea><ul class="note" style="margin:0;padding-left:18px">${res.map(r => `<li>${r.ok ? '●' : '○'} ${esc(r.t)}</li>`).join('')}</ul><div style="display:flex;gap:8px"><button class="btn pri" id="jsave">記録する</button><button class="btn" data-close>まだ続ける</button></div>`, m => m.querySelector('#jsave').onclick = () => {
    thumb(); st.journal.unshift({ id: uid(), at: Date.now(), lesson: L.id, title: L.title, planId: P.id, note: m.querySelector('#jr').value.trim(), checks: res, thumb: st.thumbs[P.id] || '' }); st.done[L.id] = true; save(); closeModal(); toast('記録しました。おつかれさまでした'); renderTask();
  });
}

/* ---------- 記録 ---------- */
function renderLog() {
  const plans = Object.values(st.plans).sort((a, b) => b.at - a.at), E = st.exps, J = st.journal;
  const rc = {}; E.forEach(x => x.reasons.forEach(r => rc[r] = (rc[r] || 0) + 1)); const rs = Object.entries(rc).sort((a, b) => b[1] - a[1]), mx = rs[0]?.[1] || 1;
  const byVar = {}; E.forEach(x => (x.cats.length === 1 ? x.cats : ['複数']).forEach(c => byVar[c] = (byVar[c] || 0) + 1));
  const d = dt => new Date(dt).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' });
  $('log').innerHTML = `<div class="hero" style="margin-top:0"><div><h1>記録</h1><p>比較実験で選んだ理由と、課題のふりかえりがたまっていきます。データはこのブラウザの中にだけ保存されます。</p></div><div class="stats" style="justify-content:flex-end"><div><b>${plans.length}</b><span>保存した案</span></div><div><b>${E.length}</b><span>比較実験</span></div><div><b>${J.length}</b><span>ふりかえり</span></div></div></div>
   <div class="grid2" style="margin-top:0"><div class="box"><h3>あなたが「好き」を選んだ理由</h3>${rs.length ? `<div class="bars">${rs.slice(0, 8).map(([r, n]) => `<div class="bar"><span>${esc(r)}</span><span class="t"><i style="width:${n / mx * 100}%"></i></span><span>${n}</span></div>`).join('')}</div><p class="note" style="margin:8px 0 0">よく選ぶ言葉が、あなたのインテリアの「軸」の候補です。</p>` : '<p class="note">比較実験で「どちらが好き？」を記録すると、ここに傾向が出ます。</p>'}</div>
   <div class="box"><h3>何を変えて比べたか</h3>${Object.keys(byVar).length ? `<div class="diff">${Object.entries(byVar).map(([k, n]) => `<span><b>${DIFF_N[k] || k}</b> ${n}回</span>`).join('')}</div>` : '<p class="note">まだありません。</p>'}<p class="note" style="margin:8px 0 0">配色・配置・照明をまんべんなく試すと、自分がどの要素に敏感かがわかります。</p></div></div>
   <h2 style="margin:28px 0 10px">比較実験の記録</h2><div class="elist">${E.map(x => `<div class="erow"><div class="thumbs"><div class="${x.pick === 'A' ? 'win' : ''}">${x.ta ? `<img src="${x.ta}" alt="">` : ''}<span>A</span></div><div class="${x.pick === 'B' ? 'win' : ''}">${x.tb ? `<img src="${x.tb}" alt="">` : ''}<span>B</span></div></div><div><b>${x.pick === '=' ? '決められない' : x.pick + 'が好き'}</b> <span class="note">${d(x.at)}・変えたもの：${x.cats.map(k => DIFF_N[k]).join('・') || 'なし'}</span><div class="diff">${x.reasons.map(r => `<span>${esc(r)}</span>`).join('')}</div>${x.note ? `<p style="margin:4px 0 0;font-size:14px">${esc(x.note)}</p>` : ''}</div><button class="btn sm ghost" data-a="delexp" data-v="${x.id}" aria-label="削除">削除</button></div>`).join('') || '<p class="note">まだありません。</p>'}</div>
   <h2 style="margin:28px 0 10px">学習のふりかえり</h2><div class="elist">${J.map(x => `<div class="erow"><div class="thumbs">${x.thumb ? `<div class="win"><img src="${x.thumb}" alt=""></div>` : ''}</div><div><b>${esc(x.title)}</b> <span class="note">${d(x.at)}・観察ポイント ${x.checks.filter(c => c.ok).length}/${x.checks.length}</span>${x.note ? `<p style="margin:4px 0 0;font-size:14px">${esc(x.note)}</p>` : ''}</div><button class="btn sm ghost" data-a="deljr" data-v="${x.id}">削除</button></div>`).join('') || '<p class="note">まだありません。「学ぶ」から課題に挑戦してみましょう。</p>'}</div>
   <h2 style="margin:28px 0 10px">保存した案</h2><div class="pgrid">${plans.map(p => `<div class="pcard">${st.thumbs[p.id] ? `<img src="${st.thumbs[p.id]}" alt="">` : '<div class="ph"></div>'}<div class="b"><b>${esc(p.name)}</b><small>${p.room.w}×${p.room.d}cm・家具${p.items.length}点・${yen(total(p))}${p.task ? '・課題' : ''}${p.exp ? '・実験案' : ''}</small><div class="act"><button class="btn sm pri" data-a="open" data-v="${p.id}">開く</button><button class="btn sm" data-a="dupplan" data-v="${p.id}">複製</button><button class="btn sm ghost" data-a="delplan" data-v="${p.id}">削除</button></div></div></div>`).join('')}</div>
   <div class="grid2" style="margin-top:28px"><div class="box"><h3>予算：${esc(P.name)}</h3>${P.items.length ? `<div class="bars">${P.items.map(i => `<div class="bar" style="grid-template-columns:minmax(0,1fr) auto"><span>${esc(nm(i))} <span class="note">${i.w}×${i.d}×${i.h}</span></span><span>${+i.price ? yen(i.price) : '<span class="note">未入力</span>'}</span></div>`).join('')}</div><div class="budget sec"><span>合計</span><b>${yen(total(P))}</b></div>` : '<p class="note">家具がありません。</p>'}<p class="note">価格は編集画面で家具を選んで入力します。</p></div>
   <div class="box"><h3>お気に入り</h3><b class="note">マイ家具</b><div class="diff">${st.myItems.map(m => `<span>${esc(m.name)}（${m.w}×${m.d}${m.price ? '・' + yen(m.price) : ''}） <button class="btn sm ghost" data-a="delmy" data-v="${m.id}" aria-label="削除">×</button></span>`).join('') || '<span>家具を選んで「マイ家具に登録」</span>'}</div>
    <b class="note" style="display:block;margin-top:12px">パレット</b>${st.palettes.map(p => `<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><div class="ratio" style="width:160px;height:18px">${p.colors.map(c => `<i style="flex:1;background:${c}"></i>`).join('')}</div><span class="note">${esc(p.name)}</span><button class="btn sm ghost" data-a="delpal" data-v="${p.id}">×</button></div>`).join('') || '<p class="note">編集画面の「この配色をパレットに保存」で追加できます。</p>'}</div></div>
   <div class="box" style="margin-top:12px"><h3>データ</h3><p class="note" style="margin:0 0 8px">ブラウザのデータを消すと記録も消えます。ときどき書き出して保管してください。</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-a="exportd">書き出す（エクスポート）</button><button class="btn" data-a="importd">読み込む（インポート）</button><button class="btn ghost" data-a="wipe" style="color:var(--bad)">すべて消す</button></div></div>`;
}
function exportData() {
  const json = JSON.stringify({ app: 'interior-lab', ver: 1, at: Date.now(), data: st }), url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  modal(`<h3>データを書き出す</h3><p class="note">ファイルとして保存するか、下の文字をコピーして保管してください（${Math.round(json.length / 1024)}KB）。</p><textarea readonly style="min-height:120px;font-size:12px" id="exj">${esc(json.slice(0, 200000))}</textarea><div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn pri" href="${url}" download="interior-lab-${new Date().toISOString().slice(0, 10)}.json">ファイルに保存</a><button class="btn" id="cp">文字をコピー</button><button class="btn ghost" data-close>閉じる</button></div><p class="note">ファイル保存が効かない環境では「文字をコピー」を使ってください。</p>`, m => m.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(json); toast('コピーしました'); } catch (e) { m.querySelector('#exj').select(); toast('選択しました。Ctrl+Cでコピーしてください'); } });
}
function importData() {
  modal(`<h3>データを読み込む</h3><input type="file" accept=".json,application/json" id="imf"><textarea id="imt" placeholder="または、書き出した文字をここに貼り付け"></textarea><div class="reasons"><label class="tg"><input type="radio" name="im" value="merge" checked> 今のデータに追加する</label><label class="tg"><input type="radio" name="im" value="replace"> 置き換える</label></div><div style="display:flex;gap:8px"><button class="btn pri" id="imgo">読み込む</button><button class="btn" data-close>やめる</button></div>`, m => {
    m.querySelector('#imf').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(t => m.querySelector('#imt').value = t); };
    m.querySelector('#imgo').onclick = () => {
      let o; try { o = JSON.parse(m.querySelector('#imt').value); o = o.data || o; if (!o.plans) throw 0; } catch (e) { return toast('読み込めませんでした。書き出したデータか確認してください'); }
      if (m.querySelector('[name=im]:checked').value === 'replace') { Object.keys(st).forEach(k => delete st[k]); Object.assign(st, { plans: {}, exps: [], journal: [], myItems: [], palettes: [], done: {}, thumbs: {} }, o); }
      else { Object.assign(st.plans, o.plans || {}); st.exps = [...(o.exps || []), ...st.exps]; st.journal = [...(o.journal || []), ...st.journal]; st.myItems = [...st.myItems, ...(o.myItems || [])]; st.palettes = [...st.palettes, ...(o.palettes || [])]; Object.assign(st.done, o.done || {}); Object.assign(st.thumbs, o.thumbs || {}); }
      store.data = st; if (!st.plans[st.cur]) st.cur = Object.keys(st.plans)[0]; P = st.plans[st.cur]; sel = null; hist = []; save(); closeModal(); renderLog(); renderPlanSel(); renderCat(); toast('読み込みました');
    };
  });
}
function wipeAll() { modal(`<h3>すべてのデータを消しますか？</h3><p class="note">案・実験・ふりかえり・マイ家具がすべて消えます。先に書き出しておくと安心です。</p><div style="display:flex;gap:8px"><button class="btn pri" id="yes" style="background:var(--bad);border-color:var(--bad)">すべて消す</button><button class="btn" data-close>やめる</button></div>`, m => m.querySelector('#yes').onclick = () => { Object.keys(st).forEach(k => delete st[k]); Object.assign(st, { plans: {}, exps: [], journal: [], myItems: [], palettes: [], done: {}, thumbs: {}, ver: 1 }); const s = sampleRoom(); st.plans[s.id] = s; st.cur = s.id; P = s; sel = null; hist = []; save(); closeModal(); renderLog(); renderPlanSel(); renderCat(); }); }

/* ---------- 起動 ---------- */
function start() { renderCat(); renderPlanSel(); v3.setPlan(P); refresh(); $('loading')?.remove(); }
const hot = window.claude && window.claude.hot;
hot && hot.ready ? hot.ready(start) : start();
window.__lab = { st, get P() { return P; }, v3, p2, go, LESSONS };
