/* 2D平面図エディタ（SVG、単位はcm） */
import { byType } from './catalog.js';
import { esc, mix, kelvin, aabb, corners, clamp, WALL_ROT, wallLen, FLOORS } from './model.js';
import { clearances, tightSpots, balance } from './analyze.js';

const dk = (c, f = .3) => mix(c, '#000000', f), lt = (c, f = .3) => mix(c, '#ffffff', f);
const NS = 'vector-effect="non-scaling-stroke"';
/* 上から見た家具の記号（中心が原点） */
export function symbol(it, night = false) {
  const c = byType(it.t), w = it.w, d = it.d, hw = w / 2, hd = d / 2, f = it.color, s = dk(f, .45), t = c.t;
  const R = (x, y, ww, hh, fill, r = 2, extra = '') => `<rect x="${x}" y="${y}" width="${Math.max(.5, ww)}" height="${Math.max(.5, hh)}" rx="${r}" fill="${fill}" stroke="${s}" stroke-width="1" ${NS} ${extra}/>`;
  const L = (x1, y1, x2, y2, col = s, sw = 1, extra = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${sw}" ${NS} ${extra}/>`;
  const E = (cx, cy, rx, ry, fill, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${Math.max(.5, rx)}" ry="${Math.max(.5, ry)}" fill="${fill}" stroke="${s}" stroke-width="1" ${NS} ${extra}/>`;
  if (/^sofa|^arm$/.test(t)) {
    const n = t === 'sofa3' || t === 'sofaL' ? 3 : t === 'sofa2' ? 2 : 1, d0 = t === 'sofaL' ? Math.min(92, d) : d, a = Math.min(17, w * .12), bd = Math.min(24, d0 * .28);
    let o = R(-hw, -hd, w, d0, f, 6) + R(-hw + a, -hd, w - 2 * a, bd, dk(f, .12), 3) + R(-hw, -hd, a, d0, dk(f, .08), 4) + R(hw - a, -hd, a, d0, dk(f, .08), 4);
    for (let i = 1; i < n; i++) { const x = -hw + a + (w - 2 * a) * i / n; o += L(x, -hd + bd, x, -hd + d0); }
    if (t === 'sofaL' && d > d0) o += R(hw - Math.min(80, w * .38), -hd + d0 - 4, Math.min(80, w * .38), d - d0 + 4, f, 5) + L(hw - Math.min(80, w * .38) + 2, -hd + d0, hw - a, -hd + d0, s, 1, 'stroke-dasharray="3 3"');
    return o;
  }
  if (['lounge', 'chair', 'dchair', 'bench', 'ottoman'].includes(t)) return R(-hw, -hd, w, d, f, t === 'dchair' ? 8 : 3) + (t === 'bench' || t === 'ottoman' ? '' : R(-hw, -hd, w, Math.max(4, d * .18), dk(f, .18), 2));
  if (c.shape === 'round' && ['stool', 'ctround', 'dtround', 'side', 'vase'].includes(t)) return E(0, 0, hw, hd, f) + (t === 'vase' || t === 'stool' ? '' : E(0, 0, hw * .82, hd * .82, 'none', 'stroke-opacity=".4"'));
  if (['ctable', 'dtable', 'desk'].includes(t)) return R(-hw, -hd, w, d, f, 2) + R(-hw + 4, -hd + 4, w - 8, d - 8, 'none', 1, 'stroke-opacity=".35"');
  if (['tvboard', 'cabinet', 'chest', 'night', 'counter'].includes(t)) return R(-hw, -hd, w, d, f, 1.5) + L(-hw, hd - 1.5, hw, hd - 1.5, s, 2.2);
  if (t === 'tv') return R(-hw, -hd, w, d, '#1c1c1e', 1) + L(-hw * .5, hd + 1, hw * .5, hd + 1, '#888', 1.5);
  if (t === 'shelf' || t === 'lowshelf') { let o = R(-hw, -hd, w, d, f, 1); for (let x = -hw + 20; x < hw - 5; x += 20) o += L(x, -hd + 2, x, hd - 2, s, 1, 'stroke-opacity=".5"'); return o + L(-hw, hd - 1, hw, hd - 1, s, 2); }
  if (t === 'bed1' || t === 'bed2') { const n = w > 120 ? 2 : 1, sub = it.sub || c.sub; let o = R(-hw, -hd, w, d, sub, 2) + R(-hw + 2, -hd + 6, w - 4, d - 8, '#f4f1ec', 3) + R(-hw + 1, -hd + d * .38, w - 2, d * .62 - 1, f, 3); for (let i = 0; i < n; i++) o += R(-hw + w / n * i + 6, -hd + 9, w / n - 12, 26, '#fbfaf7', 6); return o; }
  if (t === 'rug' || t === 'rugr') { const dash = 'stroke-dasharray="4 3" stroke-opacity=".55"'; const pat = it.pat || 'plain'; let o = c.shape === 'round' ? E(0, 0, hw, hd, f, 'fill-opacity=".85"') + E(0, 0, hw - 6, hd - 6, 'none', dash) : R(-hw, -hd, w, d, f, 2, 'fill-opacity=".85"') + R(-hw + 6, -hd + 6, w - 12, d - 12, 'none', 1, dash); if (pat === 'stripe' && c.shape !== 'round') for (let x = -hw + 12; x < hw - 6; x += 24) o += `<rect x="${x}" y="${-hd + 2}" width="8" height="${d - 4}" fill="${dk(f, .3)}" opacity=".5"/>`; if (pat === 'border' && c.shape !== 'round') o += R(-hw + 10, -hd + 10, w - 20, d - 20, 'none', 1, `stroke="${dk(f, .35)}" stroke-width="3"`); return o; }
  if (t === 'cushion' || t === 'throw') return R(-hw, -hd, w, d, f, 3);
  if (c.light) { const on = it.on !== false, k = kelvin(it.k || c.light.k); if (t === 'pendant') return E(0, 0, hw, hd, f, `stroke-dasharray="3 2" fill-opacity=".75"`) + L(-hw * .6, 0, hw * .6, 0) + L(0, -hd * .6, 0, hd * .6); if (t === 'arc') return E(0, -hd + 15, 15, 15, '#d3cfc7') + L(0, -hd + 15, 0, hd - 18, s, 1.5) + E(0, hd - 18, 18, 18, on ? lt(k, .3) : f); return E(0, 0, hw, hd, on ? lt(k, .35) : f) + L(-hw * .7, -hd * .7, hw * .7, hd * .7) + L(hw * .7, -hd * .7, -hw * .7, hd * .7); }
  if (t.startsWith('plant')) { let o = E(0, 0, hw * .55, hd * .55, it.sub || c.sub); const n = 7; for (let i = 0; i < n; i++) { const a = i / n * 360; o += `<ellipse cx="0" cy="${-hd * .55}" rx="${hw * .22}" ry="${hd * .42}" fill="${i % 2 ? f : dk(f, .18)}" stroke="${dk(f, .4)}" stroke-width=".8" ${NS} transform="rotate(${a})" opacity=".92"/>`; } return o; }
  if (c.struct) return R(-hw, -hd, w, d, '#3a3836', 0) + L(-hw, -hd, hw, hd, '#6b6863', 1) + L(-hw, hd, hw, -hd, '#6b6863', 1);
  if (c.wall) return R(-hw, -hd, w, Math.max(d, 3), t === 'mirror' ? '#cfd6da' : f, .5) + L(-hw, -hd, hw, -hd, dk(f, .5), 2.5) + `<path d="M -5 ${hd + 3} L 5 ${hd + 3} L 0 ${hd + 9} Z" fill="${s}" opacity=".6"/>`;
  return R(-hw, -hd, w, d, f, 2);
}
export function iconSVG(c) {
  const it = { ...c, x: 0, y: 0, rot: 0, id: 'icon' }, m = Math.max(c.w, c.d, 30) * .62 + 4;
  return `<svg viewBox="${-m} ${-m} ${m * 2} ${m * 2}" aria-hidden="true">${symbol(it)}</svg>`;
}

export class Plan2D {
  constructor(el, opt) {
    this.el = el; this.opt = opt; this.lens = new Set(['dims']); this.vb = null;
    el.innerHTML = '<svg class="plan" tabindex="0" aria-label="平面図"></svg>'; this.svg = el.firstChild;
    this.ro = new ResizeObserver(() => { const W = el.clientWidth; if (!W) return; /* 向きを変えた・隠れていた → 全体が見えるように合わせなおす */ this.fit(!this.lastW || this.lastW === 400 || Math.abs(W - this.lastW) / this.lastW > .15); this.draw(); }); this.ro.observe(el);
    this.bind();
  }
  dispose() { this.ro.disconnect(); }
  set(p, sel) { const resized = !this.p || this.p.room.w !== p.room.w || this.p.room.d !== p.room.d || this.p.id !== p.id; this.p = p; this.sel = sel; if (resized || !this.vb) this.fit(true); this.draw(); }
  fit(force) {
    if (!this.p) return; const W = this.el.clientWidth || 400, H = this.el.clientHeight || 300, pad = 70, rw = this.p.room.w + pad * 2, rh = this.p.room.d + pad * 2, s = Math.max(rw / W, rh / H);
    if (force || !this.vb) this.vb = { x: -pad - (W * s - rw) / 2, y: -pad - (H * s - rh) / 2, w: W * s, h: H * s };
    else { const s2 = this.vb.w / (this.lastW || W); this.vb.w = W * s2; this.vb.h = H * s2; }
    this.lastW = W;
  }
  zoom(f, cx, cy) { const v = this.vb; if (cx == null) { cx = v.x + v.w / 2; cy = v.y + v.h / 2; } const nw = clamp(v.w * f, 80, 4000); const k = nw / v.w; v.x = cx - (cx - v.x) * k; v.y = cy - (cy - v.y) * k; v.w = nw; v.h *= k; this.draw(); }
  pt(e) { const r = this.svg.getBoundingClientRect(), v = this.vb; return { x: v.x + (e.clientX - r.left) / r.width * v.w, y: v.y + (e.clientY - r.top) / r.height * v.h }; }
  get px() { return this.vb.w / (this.svg.clientWidth || 400); }
  draw() {
    const p = this.p; if (!p || !this.vb) return; const v = this.vb, R = p.room, px = this.px, night = p.light.time === 'night', T = 12;
    const fl = FLOORS[p.floor] || FLOORS.oak;
    let o = `<defs><pattern id="g10" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="currentColor" stroke-opacity=".07" stroke-width="1" ${NS}/></pattern><pattern id="g50" width="50" height="50" patternUnits="userSpaceOnUse"><rect width="50" height="50" fill="url(#g10)"/><path d="M50 0H0V50" fill="none" stroke="currentColor" stroke-opacity=".13" stroke-width="1" ${NS}/></pattern><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3.5" height="8" fill="#d6453a" fill-opacity=".45"/></pattern></defs>`;
    o += `<rect x="${v.x}" y="${v.y}" width="${v.w}" height="${v.h}" fill="url(#g50)"/>`;
    o += `<rect x="0" y="0" width="${R.w}" height="${R.d}" fill="${lt(fl.color, .55)}"/>`;
    if (p.under?.src) o += `<image href="${esc(p.under.src)}" x="${p.under.x || 0}" y="${p.under.y || 0}" width="${p.under.w}" height="${p.under.h}" opacity="${p.under.op ?? .5}" preserveAspectRatio="none" style="pointer-events:none"/>`;
    o += `<rect x="0" y="0" width="${R.w}" height="${R.d}" fill="url(#g10)" opacity=".8"/>`;
    /* 壁 */
    const segs = { N: [], E: [], S: [], W: [] };
    for (const s in segs) { const L = wallLen(R, s), ops = p.openings.filter(q => q.wall === s).sort((a, b) => a.pos - b.pos); let u = 0; ops.forEach(q => { if (q.pos > u) segs[s].push([u, q.pos]); u = Math.max(u, q.pos + q.width); }); if (u < L) segs[s].push([u, L]); }
    const band = (s, u0, u1) => s === 'N' ? [u0 - (u0 === 0 ? T : 0), -T, u1 - u0 + (u0 === 0 ? T : 0) + (u1 === R.w ? T : 0), T] : s === 'S' ? [u0 - (u0 === 0 ? T : 0), R.d, u1 - u0 + (u0 === 0 ? T : 0) + (u1 === R.w ? T : 0), T] : s === 'W' ? [-T, u0, T, u1 - u0] : [R.w, u0, T, u1 - u0];
    const accent = p.accent?.side;
    for (const s in segs) segs[s].forEach(([a, b]) => { const [x, y, w, h] = band(s, a, b); o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${accent === s ? p.accent.color : 'var(--wall2d)'}"/>`; });
    for (const q of p.openings) {
      const [x, y, w, h] = band(q.wall, q.pos, q.pos + q.width), hor = q.wall === 'N' || q.wall === 'S', on = this.selOp === q.id;
      o += `<g data-k="op" data-id="${q.id}" class="op${on ? ' on' : ''}" style="cursor:${hor ? 'ew' : 'ns'}-resize">`;
      if (q.type === 'window') { o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--bg)" stroke="var(--ink)" stroke-width="1" ${NS}/>`; o += hor ? `<line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" stroke="var(--ink)" stroke-width="1" ${NS}/>` : `<line x1="${x + w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y + h}" stroke="var(--ink)" stroke-width="1" ${NS}/>`; }
      else if (q.type === 'open') o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--bg)"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="var(--ink)" stroke-opacity=".35" stroke-dasharray="4 3" stroke-width="1" ${NS}/>`;
      else {
        const L = q.width, hL = q.hinge === 'L'; let hx, hy, ex, ey, sweep;
        if (q.wall === 'N') { hx = hL ? q.pos : q.pos + L; hy = 0; ex = hx; ey = L; sweep = hL ? 0 : 1; }
        if (q.wall === 'S') { hx = hL ? q.pos : q.pos + L; hy = R.d; ex = hx; ey = R.d - L; sweep = hL ? 1 : 0; }
        if (q.wall === 'W') { hx = 0; hy = hL ? q.pos : q.pos + L; ex = L; ey = hy; sweep = hL ? 1 : 0; }
        if (q.wall === 'E') { hx = R.w; hy = hL ? q.pos : q.pos + L; ex = R.w - L; ey = hy; sweep = hL ? 0 : 1; }
        const fx = q.wall === 'N' || q.wall === 'S' ? (hL ? q.pos + L : q.pos) : hx, fy = q.wall === 'N' || q.wall === 'S' ? hy : (hL ? q.pos + L : q.pos);
        o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--bg)"/><path d="M ${hx} ${hy} L ${ex} ${ey} A ${L} ${L} 0 0 ${sweep} ${fx} ${fy}" fill="var(--ink)" fill-opacity=".04" stroke="var(--ink)" stroke-width="1" stroke-opacity=".6" ${NS}/>`;
      }
      o += `<rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" fill="transparent"/></g>`;
    }
    /* 部屋の寸法 */
    const fs = 12 * px;
    o += `<g class="dim" font-size="${fs}"><line x1="0" y1="${-T - 22 * px}" x2="${R.w}" y2="${-T - 22 * px}" ${NS}/><text x="${R.w / 2}" y="${-T - 27 * px}" text-anchor="middle">${R.w} cm</text><line x1="${-T - 22 * px}" y1="0" x2="${-T - 22 * px}" y2="${R.d}" ${NS}/><text transform="translate(${-T - 28 * px} ${R.d / 2}) rotate(-90)" text-anchor="middle">${R.d} cm</text></g>`;
    /* 光レンズ */
    if (this.lens.has('light')) p.items.filter(i => byType(i.t).light && i.on !== false).forEach(i => { const k = kelvin(i.k || byType(i.t).light.k); o += `<circle cx="${i.x}" cy="${i.y}" r="${byType(i.t).light.kind === 'table' ? 110 : 170}" fill="url(#gl${i.id})"/><radialGradient id="gl${i.id}"><stop offset="0" stop-color="${k}" stop-opacity=".55"/><stop offset="1" stop-color="${k}" stop-opacity="0"/></radialGradient>`; });
    /* 家具 */
    const order = it => { const c = byType(it.t); return c.flat ? 0 : c.hang ? 4 : c.wall ? 3 : (it.z || 0) > 20 ? 2 : 1; };
    [...p.items].sort((a, b) => order(a) - order(b)).forEach(it => {
      o += `<g data-k="item" data-id="${it.id}" class="it${it.id === this.sel ? ' on' : ''}" transform="translate(${it.x} ${it.y}) rotate(${it.rot || 0})">${symbol(it, night)}</g>`;
    });
    /* 動線レンズ */
    if (this.lens.has('flow')) tightSpots(p).forEach(s => { const w = s.x1 - s.x0, h = s.y1 - s.y0; o += `<rect x="${s.x0}" y="${s.y0}" width="${Math.max(2, w)}" height="${Math.max(2, h)}" fill="url(#hatch)" stroke="#d6453a" stroke-width="1" ${NS} style="pointer-events:none"/><text x="${s.x0 + w / 2}" y="${s.y0 + h / 2 + 4 * px}" text-anchor="middle" font-size="${11 * px}" class="tag bad">${s.gap}cm</text>`; });
    /* 重さレンズ */
    if (this.lens.has('weight')) { const B = balance(p), mx = Math.max(...B.W.map(w => w.v), .01); B.W.forEach(w => { o += `<circle cx="${w.x}" cy="${w.y}" r="${12 + Math.sqrt(w.v / mx) * 55}" fill="#2f4bd8" fill-opacity="${.08 + w.v / mx * .22}" stroke="#2f4bd8" stroke-opacity=".35" ${NS} style="pointer-events:none"/>`; }); o += `<g style="pointer-events:none"><line x1="${R.w / 2 - 14}" y1="${R.d / 2}" x2="${R.w / 2 + 14}" y2="${R.d / 2}" stroke="var(--ink)" stroke-opacity=".5" ${NS}/><line x1="${R.w / 2}" y1="${R.d / 2 - 14}" x2="${R.w / 2}" y2="${R.d / 2 + 14}" stroke="var(--ink)" stroke-opacity=".5" ${NS}/><line x1="${R.w / 2}" y1="${R.d / 2}" x2="${B.cx}" y2="${B.cy}" stroke="#2f4bd8" stroke-width="2" ${NS} stroke-dasharray="4 3"/><circle cx="${B.cx}" cy="${B.cy}" r="${9 * px}" fill="#2f4bd8"/><text x="${B.cx + 12 * px}" y="${B.cy - 10 * px}" font-size="${11 * px}" class="tag">重さの中心</text></g>`; }
    /* 選択中の家具：寸法・すき間・ハンドル */
    const it = p.items.find(i => i.id === this.sel);
    if (it) {
      if (this.lens.has('dims') && !byType(it.t).wall && !byType(it.t).hang) clearances(p, it).forEach(c => {
        const A = c.A, cls = c.gap < 60 && c.gap > 5 ? 'bad' : c.gap < 80 && c.gap > 5 ? 'warn' : ''; let x1, y1, x2, y2;
        if (c.k === 'L') { x1 = A.x0 - c.gap; x2 = A.x0; y1 = y2 = c.mid; } if (c.k === 'R') { x1 = A.x1; x2 = A.x1 + c.gap; y1 = y2 = c.mid; }
        if (c.k === 'T') { y1 = A.y0 - c.gap; y2 = A.y0; x1 = x2 = c.mid; } if (c.k === 'B') { y1 = A.y1; y2 = A.y1 + c.gap; x1 = x2 = c.mid; }
        if (c.gap < 2) return;
        o += `<g class="clr ${cls}" style="pointer-events:none"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${NS}/><text x="${(x1 + x2) / 2 + (c.k === 'T' || c.k === 'B' ? 6 * px : 0)}" y="${(y1 + y2) / 2 - (c.k === 'L' || c.k === 'R' ? 5 * px : -4 * px)}" font-size="${11 * px}" text-anchor="${c.k === 'T' || c.k === 'B' ? 'start' : 'middle'}" class="tag ${cls}">${c.gap}</text></g>`;
      });
      const TOUCH = matchMedia('(pointer: coarse)').matches, hs = (TOUCH ? 20 : 9) * px, cs = corners(it), RD = (TOUCH ? 46 : 28) * px;
      o += `<g transform="translate(${it.x} ${it.y}) rotate(${it.rot || 0})" style="pointer-events:none"><rect x="${-it.w / 2}" y="${-it.d / 2}" width="${it.w}" height="${Math.max(it.d, 2)}" fill="none" stroke="var(--acc)" stroke-width="1.5" stroke-dasharray="5 3" ${NS}/><text y="${it.d / 2 + 16 * px}" text-anchor="middle" font-size="${11 * px}" class="tag acc">${it.w}×${it.d}${byType(it.t).flat ? '' : '×' + it.h}</text></g>`;
      if (!byType(it.t).wall) { const a = (it.rot || 0) * Math.PI / 180, rx = it.x + Math.sin(a) * (it.d / 2 + RD), ry = it.y - Math.cos(a) * (it.d / 2 + RD); o += `<line x1="${it.x + Math.sin(a) * it.d / 2}" y1="${it.y - Math.cos(a) * it.d / 2}" x2="${rx}" y2="${ry}" stroke="var(--acc)" ${NS}/><circle data-k="rot" cx="${rx}" cy="${ry}" r="${hs * .8}" class="hd rot"/>`; }
      cs.forEach((q, i) => { o += `<rect data-k="rs" data-c="${i}" x="${q[0] - hs / 2}" y="${q[1] - hs / 2}" width="${hs}" height="${hs}" class="hd"/>`; });
    }
    this.svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); this.svg.innerHTML = o;
  }
  /* ---------- 操作 ---------- */
  bind() {
    const S = this.svg; let D = null;
    S.addEventListener('wheel', e => { e.preventDefault(); const q = this.pt(e); this.zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12, q.x, q.y); }, { passive: false });
    const PT = new Map(); let pinch = null;
    const pinchStart = () => { const [a, b] = [...PT.values()], r = S.getBoundingClientRect(); pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, vb: { ...this.vb }, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, r }; };
    S.addEventListener('pointerdown', e => {
      PT.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (PT.size === 2) { if (D && D.moved && D.k !== 'pan') return; D = null; pinchStart(); S.setPointerCapture(e.pointerId); return; }
      if (PT.size > 2) return;
      if (e.button !== 0 && e.button !== 1) return; const q = this.pt(e), tg = e.target.closest('[data-k]'), k = tg?.dataset.k, p = this.p; S.focus({ preventScroll: true });
      S.setPointerCapture(e.pointerId);
      if (e.button === 1 || !tg || e.shiftKey && !k) { D = { k: 'pan', sx: e.clientX, sy: e.clientY, vb: { ...this.vb }, moved: false }; return; }
      if (k === 'item') { const it = p.items.find(i => i.id === tg.dataset.id); if (this.sel !== it.id) { this.sel = it.id; this.selOp = null; this.opt.onSelect(it.id); } D = { k: 'move', it, ox: it.x - q.x, oy: it.y - q.y, moved: false }; }
      else if (k === 'rs') { const it = p.items.find(i => i.id === this.sel); D = { k: 'rs', it, c: +tg.dataset.c, moved: false }; }
      else if (k === 'rot') { const it = p.items.find(i => i.id === this.sel); D = { k: 'rot', it, moved: false }; }
      else if (k === 'op') { const op = p.openings.find(o => o.id === tg.dataset.id); this.selOp = op.id; this.sel = null; this.opt.onSelect(null, op.id); D = { k: 'op', op, start: op.pos, q0: q, moved: false }; this.draw(); }
    });
    S.addEventListener('pointermove', e => {
      if (PT.has(e.pointerId)) PT.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && PT.size >= 2) {
        const [a, b] = [...PT.values()], P0 = pinch, d = Math.hypot(a.x - b.x, a.y - b.y) || 1, k = clamp(P0.d / d, 80 / P0.vb.w, 4000 / P0.vb.w);
        const fx = (P0.cx - P0.r.left) / P0.r.width, fy = (P0.cy - P0.r.top) / P0.r.height, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        const w = P0.vb.w * k, h = P0.vb.h * k, ax = P0.vb.x + fx * P0.vb.w, ay = P0.vb.y + fy * P0.vb.h;
        this.vb = { x: ax - fx * w - (cx - P0.cx) / P0.r.width * w, y: ay - fy * h - (cy - P0.cy) / P0.r.height * h, w, h }; this.draw(); return;
      }
      if (!D) return; const q = this.pt(e), p = this.p, it = D.it;
      if (D.k === 'pan') { const r = S.getBoundingClientRect(); this.vb.x = D.vb.x - (e.clientX - D.sx) / r.width * D.vb.w; this.vb.y = D.vb.y - (e.clientY - D.sy) / r.height * D.vb.h; D.moved = D.moved || Math.hypot(e.clientX - D.sx, e.clientY - D.sy) > 3; this.draw(); return; }
      if (!D.moved) { D.moved = true; this.opt.onBegin?.(); }
      const free = e.altKey;
      if (D.k === 'move') { it.x = Math.round(q.x + D.ox); it.y = Math.round(q.y + D.oy); snapItem(p, it, free); }
      else if (D.k === 'rot') { let a = Math.atan2(q.y - it.y, q.x - it.x) * 180 / Math.PI + 90; a = free ? Math.round(a) : Math.round(a / 15) * 15; it.rot = ((a % 360) + 360) % 360; }
      else if (D.k === 'rs') {
        const a = (it.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), dx = q.x - it.x, dy = q.y - it.y, lx = dx * c + dy * s, ly = -dx * s + dy * c;
        const sg = [[-1, -1], [1, -1], [1, 1], [-1, 1]][D.c], ox = -sg[0] * it.w / 2, oy = -sg[1] * it.d / 2;
        let w = Math.max(10, Math.round(Math.abs(lx - ox))), d = Math.max(byType(it.t).wall ? 2 : 10, Math.round(Math.abs(ly - oy)));
        if (byType(it.t).shape === 'round' && !byType(it.t).flat) d = w = Math.max(w, d);
        if (!free) { w = Math.round(w / 5) * 5; d = byType(it.t).wall ? it.d : Math.round(d / 5) * 5; }
        const cx = ox + sg[0] * w / 2, cy = oy + sg[1] * d / 2; it.x = Math.round(it.x + cx * c - cy * s); it.y = Math.round(it.y + cx * s + cy * c); it.w = w; it.d = d;
      }
      else if (D.k === 'op') { const op = D.op, hor = op.wall === 'N' || op.wall === 'S', delta = hor ? q.x - D.q0.x : q.y - D.q0.y; op.pos = clamp(Math.round((D.start + delta) / 5) * 5, 0, wallLen(p.room, op.wall) - op.width); }
      this.draw(); this.opt.onLive?.(it || null, D.k);
    });
    const up = e => {
      PT.delete(e.pointerId); if (pinch) { if (PT.size < 2) pinch = null; D = null; return; }
      if (!D) return; const d = D; D = null;
      if (d.k === 'pan') { if (!d.moved) { this.sel = null; this.selOp = null; this.opt.onSelect(null); this.draw(); } return; }
      if (d.moved) this.opt.onCommit?.(d.k);
    };
    S.addEventListener('pointerup', up); S.addEventListener('pointercancel', up);
    S.addEventListener('dblclick', e => { const tg = e.target.closest('[data-k="item"]'); if (tg) this.opt.onDouble?.(tg.dataset.id); });
  }
}
/* 壁に吸い付く。壁掛けのものは近い壁の向きにそろえる */
export function snapItem(p, it, free) {
  const R = p.room, c = byType(it.t);
  if (c.wall) {
    const dist = { N: it.y, S: R.d - it.y, W: it.x, E: R.w - it.x }, side = Object.keys(dist).sort((a, b) => dist[a] - dist[b])[0];
    it.rot = WALL_ROT[side]; const half = it.d / 2;
    if (side === 'N') it.y = half; if (side === 'S') it.y = R.d - half; if (side === 'W') it.x = half; if (side === 'E') it.x = R.w - half;
    if (side === 'N' || side === 'S') it.x = clamp(it.x, it.w / 2, R.w - it.w / 2); else it.y = clamp(it.y, it.w / 2, R.d - it.w / 2);
    return;
  }
  if (free) return;
  const b = aabb(it), m = 8;
  if (Math.abs(b.x0) < m) it.x -= b.x0; else if (Math.abs(R.w - b.x1) < m) it.x += R.w - b.x1;
  if (Math.abs(b.y0) < m) it.y -= b.y0; else if (Math.abs(R.d - b.y1) < m) it.y += R.d - b.y1;
}
