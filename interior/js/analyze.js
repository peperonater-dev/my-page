/* 観察レンズ：採点ではなく「見えているもの」を数える簡易な目安 */
import { byType, blocks } from './catalog.js';
import { lab, dE, hsl, colorName, aabb, FLOORS, wallLen } from './model.js';

/* 見えている面積（m²）を色ごとに集める */
export function surfaces(p) {
  const R = p.room, S = [], m2 = (a) => a / 10000;
  let floor = R.w * R.d;
  const rugs = p.items.filter(i => byType(i.t).flat);
  rugs.forEach(r => { const a = byType(r.t).shape === 'round' ? Math.PI * r.w * r.d / 4 : r.w * r.d; floor -= a; S.push({ color: r.color, area: m2(a), what: 'ラグ' }); });
  S.push({ color: FLOORS[p.floor]?.color || '#c8a172', area: m2(Math.max(0, floor)) * .9, what: '床' });
  for (const w of ['N', 'E', 'S', 'W']) {
    let a = wallLen(R, w) * R.h;
    p.openings.filter(o => o.wall === w).forEach(o => a -= o.width * o.height);
    S.push({ color: p.accent?.side === w ? p.accent.color : p.wall, area: m2(Math.max(0, a)) * .75, what: '壁' });
  }
  if (p.curtain?.style === 'drape') p.openings.filter(o => o.type === 'window').forEach(o => S.push({ color: p.curtain.color, area: m2(o.width * .7 * (o.height + o.sill)) * .8, what: 'カーテン' }));
  for (const it of p.items) {
    const c = byType(it.t); if (c.flat || c.struct) continue;
    const top = it.w * it.d, side = (it.w + it.d) * it.h;
    let a = c.wall ? it.w * it.h : c.t.startsWith('plant') ? it.w * it.h * .6 : top * .6 + side * .5;
    if (c.t === 'tv') a = it.w * it.h * .5;
    S.push({ color: it.color, area: m2(a), what: it.name || c.n });
  }
  return S;
}
/* 似た色をまとめて、多い順に並べる */
export function colorRatio(p) {
  const S = surfaces(p), groups = [];
  for (const s of S) {
    if (s.area <= 0) continue;
    const g = groups.find(g => dE(g.color, s.color) < 16);
    if (g) { g.area += s.area; g.whats.add(s.what); if (s.area > g.big) { g.big = s.area; g.color = s.color; } }
    else groups.push({ color: s.color, area: s.area, big: s.area, whats: new Set([s.what]) });
  }
  const tot = groups.reduce((a, g) => a + g.area, 0) || 1;
  groups.sort((a, b) => b.area - a.area);
  const out = groups.map(g => ({ color: g.color, pct: g.area / tot * 100, name: colorName(g.color), whats: [...g.whats] }));
  /* ベース＝面積上位で明るい無彩色寄り、アクセント＝彩度が高くて面積が小さいもの */
  let base = 0, main = 0, acc = 0;
  out.forEach((g, i) => { const { s, l } = hsl(g.color); if (i < 2 && (s < .35 || l > .7) && base < 65) { g.role = 'base'; base += g.pct; } else if (s > .35 && g.pct < 12) { g.role = 'accent'; acc += g.pct; } else { g.role = 'main'; main += g.pct; } });
  return { groups: out, base, main, acc };
}
/* 見た目の重さ：大きさ×暗さ×鮮やかさ（脚の見える家具は少し軽く） */
const LEGGY = ['ctable', 'dtable', 'desk', 'chair', 'stool', 'side', 'lounge', 'bench', 'dchair'];
export function weights(p) {
  return p.items.filter(i => !byType(i.t).struct).map(it => {
    const c = byType(it.t), L = lab(it.color)[0] / 100, { s } = hsl(it.color);
    let v = Math.pow(it.w * it.d * Math.max(it.h, 2) / 1e6, .66) * (0.55 + (1 - L) * 1.3) * (1 + s * .6);
    if (c.flat) v *= .25; if (LEGGY.includes(c.t)) v *= .6; if (c.wall) v = Math.pow(it.w * it.h / 1e4, .8) * (0.4 + (1 - L)) * (1 + s * .6) * .6;
    if (c.t.startsWith('plant')) v *= .7;
    return { id: it.id, x: it.x, y: it.y, v };
  });
}
export function balance(p) {
  const W = weights(p), tot = W.reduce((a, w) => a + w.v, 0) || 1;
  const cx = W.reduce((a, w) => a + w.x * w.v, 0) / tot, cy = W.reduce((a, w) => a + w.y * w.v, 0) / tot;
  const left = W.filter(w => w.x < p.room.w / 2).reduce((a, w) => a + w.v, 0) / tot * 100;
  const top = W.filter(w => w.y < p.room.d / 2).reduce((a, w) => a + w.v, 0) / tot * 100;
  return { cx, cy, left, right: 100 - left, top, bottom: 100 - top, W, tot };
}
/* 余白：床のうち、家具が置かれていない割合 */
export function openness(p) {
  const fl = p.room.w * p.room.d; let used = 0;
  p.items.filter(blocks).forEach(it => { used += byType(it.t).shape === 'round' ? Math.PI * it.w * it.d / 4 : it.w * it.d; });
  return { usedPct: used / fl * 100, freePct: 100 - used / fl * 100 };
}
/* 選んだ家具から上下左右の、いちばん近いものまでの距離 */
export function clearances(p, it) {
  const A = aabb(it), R = p.room, out = [];
  const others = p.items.filter(o => o.id !== it.id && blocks(o)).map(o => ({ o, b: aabb(o) }));
  const dirs = [['L', A.x0, 0], ['R', R.w - A.x1, 0], ['T', A.y0, 0], ['B', R.d - A.y1, 0]];
  for (const [k, wallGap] of dirs) {
    let best = wallGap, who = '壁';
    for (const { o, b } of others) {
      const ovY = Math.min(A.y1, b.y1) - Math.max(A.y0, b.y0), ovX = Math.min(A.x1, b.x1) - Math.max(A.x0, b.x0);
      let g = null;
      if (k === 'L' && ovY > 0 && b.x1 <= A.x0 + 1) g = A.x0 - b.x1;
      if (k === 'R' && ovY > 0 && b.x0 >= A.x1 - 1) g = b.x0 - A.x1;
      if (k === 'T' && ovX > 0 && b.y1 <= A.y0 + 1) g = A.y0 - b.y1;
      if (k === 'B' && ovX > 0 && b.y0 >= A.y1 - 1) g = b.y0 - A.y1;
      if (g != null && g < best) { best = g; who = o.name || byType(o.t).n; }
    }
    const mid = k === 'L' || k === 'R' ? (A.y0 + A.y1) / 2 : (A.x0 + A.x1) / 2;
    out.push({ k, gap: Math.max(0, Math.round(best)), who, A, mid });
  }
  return out;
}
/* 狭いすき間（30〜60cm）を探す。0〜5cmは「くっつけて置いている」とみなして除外 */
export function tightSpots(p) {
  const B = p.items.filter(blocks).map(o => ({ o, b: aabb(o) })), out = [], R = p.room;
  const add = (x0, y0, x1, y1, gap, a, b) => out.push({ x0, y0, x1, y1, gap: Math.round(gap), a, b });
  for (let i = 0; i < B.length; i++) {
    const { o, b } = B[i];
    for (let j = i + 1; j < B.length; j++) {
      const c = B[j].b, ovY = Math.min(b.y1, c.y1) - Math.max(b.y0, c.y0), ovX = Math.min(b.x1, c.x1) - Math.max(b.x0, c.x0);
      if (ovY > 20) { const g = c.x0 >= b.x1 ? c.x0 - b.x1 : b.x0 >= c.x1 ? b.x0 - c.x1 : -1; if (g > 5 && g < 60) { const x0 = Math.min(b.x1, c.x1), x1 = Math.max(b.x0, c.x0); add(Math.min(x0, x1), Math.max(b.y0, c.y0), Math.max(x0, x1), Math.min(b.y1, c.y1), g, o, B[j].o); } }
      if (ovX > 20) { const g = c.y0 >= b.y1 ? c.y0 - b.y1 : b.y0 >= c.y1 ? b.y0 - c.y1 : -1; if (g > 5 && g < 60) { const y0 = Math.min(b.y1, c.y1), y1 = Math.max(b.y0, c.y0); add(Math.max(b.x0, c.x0), Math.min(y0, y1), Math.min(b.x1, c.x1), Math.max(y0, y1), g, o, B[j].o); } }
    }
    [[b.x0, 'x', 0], [R.w - b.x1, 'x', 1], [b.y0, 'y', 0], [R.d - b.y1, 'y', 1]].forEach(([g, ax, side]) => {
      if (g > 5 && g < 60) { if (ax === 'x') add(side ? b.x1 : 0, b.y0, side ? R.w : b.x0, b.y1, g, o, null); else add(b.x0, side ? b.y1 : 0, b.x1, side ? R.d : b.y0, g, o, null); }
    });
  }
  return out;
}
/* 照明の層 */
export function lighting(p) {
  const L = p.items.filter(i => byType(i.t).light && i.on !== false);
  const layers = { ceil: (p.light.ceil ? 1 : 0) + L.filter(i => byType(i.t).light.kind === 'pendant').length, mid: L.filter(i => ['floor'].includes(byType(i.t).light.kind)).length, low: L.filter(i => byType(i.t).light.kind === 'table').length };
  const ks = L.map(i => i.k || 2700).concat(p.light.ceil ? [p.light.ceilK] : []);
  const count = ks.length, spread = ks.length ? Math.max(...ks) - Math.min(...ks) : 0, avgK = ks.length ? ks.reduce((a, b) => a + b, 0) / ks.length : 0;
  return { layers, count, spread, avgK, ks };
}
/* 目が行きやすい候補（フォーカルポイント） */
export function focal(p) {
  const out = p.items.filter(it => !byType(it.t).struct).map(it => {
    const c = byType(it.t); let w = c.t === 'art' || c.t === 'artv' ? 2.2 : c.t === 'tv' ? 1.6 : c.t === 'plantL' ? 1.4 : c.t === 'mirror' ? 1.2 : c.light && it.on !== false && p.light.time !== 'day' ? 1.3 : c.flat ? .4 : .7;
    const bg = c.flat ? (FLOORS[p.floor]?.color || '#c8a172') : p.wall, con = dE(it.color, bg) / 60, size = Math.sqrt(it.w * Math.max(it.h, 30)) / 100;
    if (p.accent?.side) { }
    return { it, s: w * (0.5 + con) * (0.6 + size) };
  }).sort((a, b) => b.s - a.s);
  if (p.accent?.side) out.unshift({ it: { name: `アクセントウォール（${{ N: '上', E: '右', S: '下', W: '左' }[p.accent.side]}の壁）`, t: 'wall' }, s: 9 });
  return out.slice(0, 3);
}
/* 2つの案の違い：配色・配置・照明・家具の追加/削除 */
export function diff(A, B) {
  const ch = { color: [], layout: [], light: [], set: [] };
  if (A.wall !== B.wall) ch.color.push('壁の色'); if ((A.accent?.side || '') !== (B.accent?.side || '') || (A.accent?.side && A.accent.color !== B.accent.color)) ch.color.push('アクセントウォール');
  if (A.floor !== B.floor) ch.color.push('床'); if (A.curtain.style !== B.curtain.style || A.curtain.color !== B.curtain.color) ch.color.push('カーテン');
  if (A.room.w !== B.room.w || A.room.d !== B.room.d || A.room.h !== B.room.h) ch.layout.push('部屋の大きさ');
  ['time', 'ceil', 'ceilK', 'bright', 'k'].forEach(k => { if (A.light[k] !== B.light[k]) ch.light.push({ time: '時間帯', ceil: 'シーリングライト', ceilK: '天井の色温度', bright: '明るさ', k: '色温度' }[k]); });
  const am = new Map(A.items.map(i => [i.id, i]));
  for (const b of B.items) {
    const a = am.get(b.id), n = b.name || byType(b.t).n;
    if (!a) { ch.set.push(`${n}を追加`); continue; } am.delete(b.id);
    if (a.color !== b.color || a.sub !== b.sub || a.mat !== b.mat || a.pat !== b.pat) ch.color.push(n);
    if (Math.abs(a.x - b.x) > 2 || Math.abs(a.y - b.y) > 2 || a.rot !== b.rot || a.w !== b.w || a.d !== b.d || a.h !== b.h || (a.z || 0) !== (b.z || 0)) ch.layout.push(n);
    if ((a.on !== false) !== (b.on !== false) || (a.k || 0) !== (b.k || 0)) ch.light.push(n);
  }
  for (const a of am.values()) ch.set.push(`${a.name || byType(a.t).n}を削除`);
  for (const k in ch) ch[k] = [...new Set(ch[k])];
  return ch;
}
export const DIFF_N = { color: '配色・素材', layout: '配置・サイズ', light: '照明', set: '家具の入れ替え' };
