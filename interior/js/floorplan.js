/* 間取り図の画像から、タップした部屋の形（長方形）と窓・ドアを読み取る。
   外部サービスは使わず、画像の黒い太線＝壁として推定する簡易的な方法です。 */
import { uid } from './model.js';

export const JO = 1.62; // 1帖あたりの面積（㎡）。不動産広告の目安

/* 画像を読み込み、扱いやすい大きさに縮める */
export function loadImage(file) {
  return new Promise((ok, ng) => {
    const r = new FileReader();
    r.onerror = () => ng(new Error('read'));
    r.onload = () => {
      const img = new Image();
      img.onerror = () => ng(new Error('image'));
      img.onload = () => {
        const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        ok({ canvas: c, src: c.toDataURL('image/jpeg', .85) });
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

/* 暗い画素の地図と、壁の太さの目安をつくる */
export function analyze(canvas) {
  const W = canvas.width, H = canvas.height, d = canvas.getContext('2d').getImageData(0, 0, W, H).data, n = W * H;
  const gray = new Uint8Array(n), hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) { const v = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000 | 0; gray[i] = v; hist[v]++; }
  /* 大津の方法で「暗い」の境目を決める（壁は黒〜濃い灰色） */
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, th = 110;
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = n - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = t; } }
  th = Math.min(th, 150);
  const dark = new Uint8Array(n); for (let i = 0; i < n; i++) dark[i] = gray[i] <= th ? 1 : 0;
  /* 黒い線の太さ（縦横の連続の長さ）を数え、いちばん多い太さを壁の太さとみなす */
  const runs = new Uint32Array(80);
  const count = (len) => { if (len >= 3 && len < 80) runs[len]++; };
  for (let y = 0; y < H; y += 2) { let L = 0; for (let x = 0; x < W; x++) { if (dark[y * W + x]) L++; else { count(L); L = 0; } } count(L); }
  for (let x = 0; x < W; x += 2) { let L = 0; for (let y = 0; y < H; y++) { if (dark[y * W + x]) L++; else { count(L); L = 0; } } count(L); }
  let mode = 6, mv = 0; for (let i = 3; i < 80; i++) { const v = runs[i] * Math.sqrt(i); if (v > mv) { mv = v; mode = i; } }
  return { W, H, dark, gray, wall: mode, minRun: Math.max(3, Math.round(mode * .6)) };
}

/* (x,y) から dx,dy 方向に進み、壁（一定以上の太さの黒）の内側の端までの距離 */
function ray(A, x, y, dx, dy) {
  const { W, H, dark, minRun, wall } = A; let run = 0, first = -1;
  const cross = []; // 細い線を横切った位置（窓の二重線を見つける）
  const at = s => { const px = Math.round(x + dx * s), py = Math.round(y + dy * s); return px < 0 || py < 0 || px >= W || py >= H ? -1 : dark[py * W + px]; };
  for (let s = 1; ; s++) {
    const v = at(s);
    if (v < 0) return null;
    if (v) { if (!run) first = s; run++; if (run >= minRun) return first; }
    else {
      if (run) {
        cross.push(first); while (cross.length && first - cross[0] > wall * 1.5) cross.shift();
        /* 壁の太さほどの幅に細い線が2本以上あり、その先がしばらく白い → 窓とみなす */
        if (cross.length >= 2) { let clear = true; for (let k = s; k < s + wall * 3; k++) { const q = at(k); if (q < 0) break; if (q) { clear = false; break; } } if (clear) return cross[0]; }
      }
      run = 0;
    }
  }
}
const median = a => { const b = a.filter(v => v != null).sort((p, q) => p - q); return b.length ? b[b.length >> 1] : null; };

/* タップした点を含む部屋の内側の長方形（画像の座標） */
export function detectRoom(A, tx, ty) {
  const offs = [-40, -30, -20, -10, 0, 10, 20, 30, 40];
  let x0 = median(offs.map(o => ray(A, tx, ty + o, -1, 0)).map(v => v == null ? null : tx - v + 1));
  let x1 = median(offs.map(o => ray(A, tx, ty + o, 1, 0)).map(v => v == null ? null : tx + v - 1));
  let y0 = median(offs.map(o => ray(A, tx + o, ty, 0, -1)).map(v => v == null ? null : ty - v + 1));
  let y1 = median(offs.map(o => ray(A, tx + o, ty, 0, 1)).map(v => v == null ? null : ty + v - 1));
  /* 窓の部分は光線が抜けてしまうので、見つからない向きは、分かっている幅いっぱいに光線を広げて探しなおす */
  const spread = (a, b) => { const r = []; for (let k = 1; k < 16; k++) r.push(a + (b - a) * k / 16); return r; };
  for (let pass = 0; pass < 2; pass++) {
    if ((y0 == null || y1 == null) && x0 != null && x1 != null) {
      const xs = spread(x0, x1);
      if (y0 == null) y0 = median(xs.map(x => { const v = ray(A, x, ty, 0, -1); return v == null ? null : ty - v + 1; }));
      if (y1 == null) y1 = median(xs.map(x => { const v = ray(A, x, ty, 0, 1); return v == null ? null : ty + v - 1; }));
    }
    if ((x0 == null || x1 == null) && y0 != null && y1 != null) {
      const ys = spread(y0, y1);
      if (x0 == null) x0 = median(ys.map(y => { const v = ray(A, tx, y, -1, 0); return v == null ? null : tx - v + 1; }));
      if (x1 == null) x1 = median(ys.map(y => { const v = ray(A, tx, y, 1, 0); return v == null ? null : tx + v - 1; }));
    }
  }
  if ([x0, x1, y0, y1].some(v => v == null)) return null;
  /* 部屋全体にまんべんなく光線を出しなおして、端をならす */
  for (let it = 0; it < 2; it++) {
    const ys = [], xs = []; for (let k = 1; k < 12; k++) { ys.push(y0 + (y1 - y0) * k / 12); xs.push(x0 + (x1 - x0) * k / 12); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const nx0 = median(ys.map(y => { const v = ray(A, cx, y, -1, 0); return v == null ? null : cx - v + 1; }));
    const nx1 = median(ys.map(y => { const v = ray(A, cx, y, 1, 0); return v == null ? null : cx + v - 1; }));
    const ny0 = median(xs.map(x => { const v = ray(A, x, cy, 0, -1); return v == null ? null : cy - v + 1; }));
    const ny1 = median(xs.map(x => { const v = ray(A, x, cy, 0, 1); return v == null ? null : cy + v - 1; }));
    if ([nx0, nx1, ny0, ny1].some(v => v == null)) break;
    x0 = nx0; x1 = nx1; y0 = ny0; y1 = ny1;
  }
  if (x1 - x0 < 20 || y1 - y0 < 20) return null;
  return { x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1) };
}

/* 壁の帯の中で、黒く埋まっていない区間＝開口部（窓かドア） */
export function detectOpenings(A, r) {
  const { W, dark, wall } = A, band = Math.max(3, wall), res = [];
  const isDark = (x, y) => x >= 0 && y >= 0 && x < W && y < A.H && dark[y * W + x];
  /* 扉の軌跡は細くて薄いことが多いので、薄い線も拾う */
  const isLine = (x, y) => x >= 0 && y >= 0 && x < W && y < A.H && A.gray[y * W + x] <= 225;
  const sides = {
    N: { len: r.x1 - r.x0, at: (u, t) => [r.x0 + u, r.y0 - 1 - t], inn: (u, t) => [r.x0 + u, r.y0 + t] },
    S: { len: r.x1 - r.x0, at: (u, t) => [r.x0 + u, r.y1 + 1 + t], inn: (u, t) => [r.x0 + u, r.y1 - t] },
    W: { len: r.y1 - r.y0, at: (u, t) => [r.x0 - 1 - t, r.y0 + u], inn: (u, t) => [r.x0 + t, r.y0 + u] },
    E: { len: r.y1 - r.y0, at: (u, t) => [r.x1 + 1 + t, r.y0 + u], inn: (u, t) => [r.x1 - t, r.y0 + u] }
  };
  for (const [side, S] of Object.entries(sides)) {
    const solid = []; for (let u = 0; u <= S.len; u++) { let c = 0; for (let t = 0; t < band; t++) if (isDark(...S.at(u, t))) c++; solid.push(c >= band * .7); }
    /* 小さな途切れはつなぐ */
    for (let u = 0; u <= S.len; u++) if (!solid[u]) { let e = u; while (e <= S.len && !solid[e]) e++; if (e - u <= 2) for (let k = u; k < e; k++) solid[k] = true; u = e; }
    for (let u = 0; u <= S.len; u++) {
      if (solid[u]) continue; let e = u; while (e <= S.len && !solid[e]) e++;
      const a = u, b = e - 1, g = b - a + 1;
      if (g >= Math.max(6, band * 1.5) && a > band * .5 && b < S.len - band * .5) {
        /* 扉の開く軌跡（四分円）が部屋の内側にあればドア */
        const arc = (hingeAt, out, k = 1) => { let hit = 0, tot = 0; for (let deg = 15; deg <= 75; deg += 5) { const th = deg * Math.PI / 180, R = g * k, uu = hingeAt === 'L' ? a + R * Math.cos(th) : b - R * Math.cos(th), tt = R * Math.sin(th); tot++; let f = false; for (let du = -2; du <= 2 && !f; du++) for (let dt = -2; dt <= 2 && !f; dt++) if (isLine(...(out ? S.at(Math.round(uu + du), Math.round(band + tt + dt)) : S.inn(Math.round(uu + du), Math.round(tt + dt))))) f = true; if (f) hit++; } return hit / tot; };
        /* 床の柄などで線だらけの所は、半分の半径でも当たってしまう。その差で見分ける */
        const sc = (h, o) => arc(h, o) - Math.max(0, arc(h, o, .55) - .5), l = Math.max(sc('L'), sc('L', 1)), rr = Math.max(sc('R'), sc('R', 1)), door = Math.max(l, rr) >= .75;
        res.push({ side, a, b, type: door ? 'door' : 'window', hinge: l >= rr ? 'L' : 'R' });
      }
      u = e;
    }
  }
  return res;
}

/* 画像の長方形＋開口部を、部屋のデータ（cm）にする */
export function toRoom(r, ops, cmPerPx) {
  const w = Math.round((r.x1 - r.x0) * cmPerPx / 5) * 5, d = Math.round((r.y1 - r.y0) * cmPerPx / 5) * 5;
  const openings = ops.map(o => {
    const pos = Math.round(o.a * cmPerPx / 5) * 5, width = Math.round((o.b - o.a + 1) * cmPerPx / 5) * 5;
    return o.type === 'door'
      ? { id: uid(), type: 'door', wall: o.side, pos, width: Math.min(width, 120), height: 200, sill: 0, hinge: o.hinge }
      : { id: uid(), type: 'window', wall: o.side, pos, width, height: width > 150 ? 180 : 110, sill: width > 150 ? 20 : 90, hinge: 'R' };
  }).filter(o => o.width >= 40);
  return { w, d, openings };
}
