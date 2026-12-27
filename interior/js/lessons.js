/* 学習モード：テーマ・見比べ例・課題 */
import { byType } from './catalog.js';
import { uid, clone, hsl, lab, aabb } from './model.js';
import { colorRatio, balance, openness, lighting, focal, tightSpots } from './analyze.js';

export function mk(t, x, y, rot = 0, o = {}) { const c = byType(t); return { id: uid(), t, x, y, rot, w: c.w, d: c.d, h: c.h, color: c.color, sub: c.sub, mat: c.mat, z: c.z || 0, price: 0, ...(c.light ? { k: c.light.k, on: true } : {}), ...(c.pat ? { pat: c.pat } : {}), ...(c.art ? { art: c.art } : {}), ...o }; }
/* サンプルの部屋：4.2m×3.6mのリビング */
export function sampleRoom(name = 'サンプル：リビング 4.2×3.6m') {
  return {
    id: uid(), name, at: Date.now(), room: { w: 420, d: 360, h: 240 },
    wall: '#efebe3', accent: { side: '', color: '#4e6273' }, ceil: '#f6f4ef', floor: 'oak',
    openings: [{ id: uid(), type: 'window', wall: 'N', pos: 130, width: 180, height: 140, sill: 70 }, { id: uid(), type: 'window', wall: 'E', pos: 60, width: 90, height: 110, sill: 90 }, { id: uid(), type: 'door', wall: 'S', pos: 320, width: 80, height: 200, sill: 0, hinge: 'R' }],
    curtain: { style: 'drape', color: '#e7e1d6' }, light: { time: 'day', ceil: false, ceilK: 4000, k: 2700, bright: 1 },
    items: [
      mk('rug', 150, 190, 90, { w: 200, d: 150, color: '#d9cfc0' }),
      mk('sofa3', 46, 190, 270, { color: '#4e6273', mat: 'linen' }),
      mk('ctable', 150, 190, 90, { w: 90, d: 50 }),
      mk('tvboard', 400, 190, 90, { w: 150 }),
      mk('tv', 410, 190, 90, { w: 98, h: 58 }),
      mk('flamp', 34, 56, 0),
      mk('side', 30, 318, 0),
      mk('plantL', 385, 330, 0),
      mk('art', 1.5, 190, 270, { color: '#d9a62e', z: 115 }),
      mk('cushion', 40, 145, 270, { color: '#d9a62e' }),
      mk('cushion', 40, 235, 270, { color: '#e7e1d6' }),
      mk('pendant', 150, 190, 0, { z: 185 }),
      mk('lowshelf', 230, 18, 0, { w: 100, d: 35, h: 60 })
    ], under: null, note: ''
  };
}
const S = (f, name) => { const p = sampleRoom(name); f(p); return p; };
const find = (p, t) => p.items.filter(i => i.t === t);
const neutral = p => p.items.forEach(i => { if (!['plantL', 'plantM', 'plantS', 'tv'].includes(i.t)) i.color = { sofa3: '#cfc5b6', art: '#d9cfc0', cushion: '#e7e1d6', rug: '#e2dbcf' }[i.t] || i.color; });
const isYellow = c => { const { h, s, l } = hsl(c); return h >= 36 && h <= 64 && s > .35 && l > .3 && l < .85; };
const dark = c => lab(c)[0] < 38;

export const LESSONS = [
  {
    id: 'ratio', title: '配色の比率', tag: '色', lens: 'color',
    lead: '部屋の色は「どの色を使うか」より「どれくらいの面積で使うか」で印象が決まります。',
    body: ['<b>ベース</b>は床・壁・天井などの大きな面。<b>メイン</b>はソファやカーテンなどの主役級。<b>アクセント</b>はクッション・アート・小物です。',
      'よく言われる目安は <b>ベース70：メイン25：アクセント5</b>。雑誌やコーディネーターが使う経験則で、科学的な正解ではありません。',
      'アクセント色は1か所だけだと浮きやすく、<b>2〜3か所に散らして繰り返す</b>と「わざとそうしている」ように見えます。'],
    view: '「全部ベージュ」が一番好きな人もいます。北欧・ナチュラル系では、アクセントを素材感（木目や織り）で出すことも多いです。',
    ex: [
      { name: '全部ニュートラル', note: '落ち着くけれど、目が留まる場所がなく、のっぺり見えやすい。', make: () => S(neutral, 'ニュートラル') },
      { name: '70：25：5', note: '面積の大きいソファに青、クッションとアートに黄を少し。黄が2か所にあるので浮かない。', make: () => sampleRoom('70:25:5') },
      { name: '色が多すぎる', note: 'どれも同じくらい主張して、視線の休む場所がない。にぎやかさが好きならこれもあり。', make: () => S(p => { const C = ['#b23a48', '#1f7a6c', '#e07b39', '#5b3f7a', '#2f5d9e', '#d9a62e']; p.items.forEach((i, k) => { if (!/plant|tv/.test(i.t)) i.color = C[k % C.length]; }); }, '多色') }
    ],
    task: {
      prompt: 'この部屋に<b>黄色</b>を取り入れて、自然にバランスを整えてください。',
      hint: '大きな家具を黄色にすると主役が変わります。小物を2〜3か所、少しずつ。',
      start: () => S(neutral, '課題：黄色を取り入れる'),
      checks: [
        ['黄色系の色が部屋にある', p => p.items.some(i => isYellow(i.color)) || isYellow(p.wall)],
        ['黄色が2か所以上にある（くり返し）', p => p.items.filter(i => isYellow(i.color)).length >= 2],
        ['黄色の面積がアクセント程度（15%以下）', p => { const g = colorRatio(p).groups.filter(g => isYellow(g.color)); const s = g.reduce((a, x) => a + x.pct, 0); return s > 0 && s <= 15; }]
      ]
    }
  },
  {
    id: 'weight', title: '視覚的な重さ', tag: 'バランス', lens: 'weight',
    lead: '同じ大きさでも、暗い色・鮮やかな色・床まで詰まった形のものは「重く」見えます。',
    body: ['<b>重く見える</b>：暗い色、大きい、鮮やか、脚がなく床まで箱型、密度の高い素材。',
      '<b>軽く見える</b>：明るい色、脚が細く床が見える、ガラスや籐など透ける素材。',
      '重いものが片側に寄ると、部屋がそちらに傾いたように感じます。反対側に<b>背の高い植物やアート</b>を置くと釣り合いが取れます。「重さレンズ」で重心の位置を確かめられます。'],
    view: 'あえて片側に重さを寄せて、もう片側を余白として「抜く」配置もあります。安定より動きを感じたいときの手法です。',
    ex: [
      { name: '片側に重いもの', note: '暗い本棚とソファが左に集中し、右側が空っぽ。左に傾いて見える。', make: () => S(p => { p.items = p.items.filter(i => !['plantL'].includes(i.t)); p.items.push(mk('shelf', 22, 330, 270, { color: '#3b2a20', w: 80 })); find(p, 'tvboard')[0].color = '#e7e1d6'; find(p, 'sofa3')[0].color = '#2f2f31'; }, '片寄り') },
      { name: '対角でつりあう', note: '暗いソファの対角に背の高い植物と濃い色のテレビボード。重心が中央に寄る。', make: () => S(p => { find(p, 'sofa3')[0].color = '#2f2f31'; find(p, 'tvboard')[0].color = '#3b2a20'; }, 'つりあい') }
    ],
    task: {
      prompt: '左側の重たい本棚は動かさずに、<b>部屋全体の重さのつりあい</b>を取ってください。',
      hint: '重さレンズをオンにして、青い「重さの中心」を部屋の中央の十字に近づけてみましょう。',
      start: () => S(p => { p.items = p.items.filter(i => !['plantL', 'lowshelf'].includes(i.t)); p.items.push(mk('shelf', 22, 330, 270, { color: '#3b2a20' })); find(p, 'sofa3')[0].color = '#2f2f31'; find(p, 'tvboard')[0].color = '#efebe3'; }, '課題：重さのつりあい'),
      checks: [
        ['暗い色の大きな家具がある', p => p.items.some(i => dark(i.color) && i.w * i.h > 8000 && i.t !== 'tv')],
        ['左右の重さが 40:60 の範囲に収まっている', p => { const b = balance(p); return b.left >= 40 && b.left <= 60; }],
        ['上下（奥・手前）の重さも 35:65 の範囲', p => { const b = balance(p); return b.top >= 35 && b.top <= 65; }]
      ]
    }
  },
  {
    id: 'sym', title: 'シンメトリーと非対称', tag: 'バランス', lens: 'weight',
    lead: '左右対称は「きちんと・格式」、非対称は「こなれた・動き」。どちらも重さが釣り合っていれば落ち着いて見えます。',
    body: ['<b>シンメトリー</b>：ソファの両側に同じランプ、真ん中にアート。ホテルのような安心感。',
      '<b>アシンメトリー</b>：片側にフロアランプ、反対に植物。形は違っても重さが近いものを向かい合わせるのがコツ。',
      '迷ったら「中心軸（ソファ・ベッド・アート）は揃え、両脇で崩す」と失敗しにくいです。'],
    view: '対称は堅苦しいと感じる人も、安心すると感じる人もいます。自分がどちらに惹かれるか、比較実験で確かめてみましょう。',
    ex: [
      { name: '左右対称', note: 'ソファの両脇に同じサイドテーブルとランプ。アートは真ん中。', make: () => S(p => { p.items = p.items.filter(i => !['flamp', 'side'].includes(i.t)); p.items.push(mk('side', 25, 70), mk('side', 25, 310), mk('tlamp', 25, 70), mk('tlamp', 25, 310)); }, '対称') },
      { name: '非対称', note: '片側にフロアランプ、反対側にサイドテーブル。アートは少し寄せて植物と組む。', make: () => S(p => { find(p, 'art')[0].y = 160; p.items.push(mk('plantM', 30, 330)); p.items = p.items.filter(i => i.t !== 'side'); }, '非対称') }
    ],
    task: {
      prompt: 'ソファまわりを<b>左右非対称だけど落ち着く</b>配置にしてください。',
      hint: 'ソファの両脇に、形は違うけれど高さや重さが近いもの（ランプと植物など）を置いてみましょう。',
      start: () => S(p => { p.items = p.items.filter(i => !['flamp', 'side'].includes(i.t)); }, '課題：非対称のバランス'),
      checks: [
        ['ソファの両脇に何か置いてある', p => { const s = find(p, 'sofa3')[0] || p.items.find(i => /^sofa/.test(i.t)); if (!s) return false; const b = aabb(s); const near = p.items.filter(i => i.id !== s.id && !byType(i.t).flat && !byType(i.t).wall && !byType(i.t).deco); const a1 = near.some(i => Math.abs(i.x - s.x) < 90 && i.y < b.y0 + 10 && i.y > b.y0 - 80), a2 = near.some(i => Math.abs(i.x - s.x) < 90 && i.y > b.y1 - 10 && i.y < b.y1 + 80); return a1 && a2; }],
        ['両脇は違う種類（非対称）', p => { const s = p.items.find(i => /^sofa/.test(i.t)); if (!s) return false; const b = aabb(s), near = p.items.filter(i => i.id !== s.id && !byType(i.t).flat && !byType(i.t).wall && !byType(i.t).deco && Math.abs(i.x - s.x) < 90); const A = near.filter(i => i.y < b.y0 + 10).map(i => i.t), B = near.filter(i => i.y > b.y1 - 10).map(i => i.t); return A.length && B.length && A.join() !== B.join(); }],
        ['左右の重さが 40:60 の範囲', p => { const b = balance(p); return b.top >= 40 && b.top <= 60; }]
      ]
    }
  },
  {
    id: 'space', title: '余白', tag: '配置', lens: 'flow',
    lead: '高価な家具より効くのが「置かない」こと。床と壁の見える面積が、広さと上質さの印象をつくります。',
    body: ['床が見えるほど部屋は広く感じます。目安として<b>家具が床の1/3以下</b>だとゆったり見えやすいと言われます。',
      '背の低い家具でそろえると、壁の上半分が「余白」になり、天井が高く見えます。',
      '物を減らすのが難しければ、<b>まとめる</b>（小物はトレイや棚に集める）だけでも余白が生まれます。'],
    view: '物に囲まれる安心感が好きな人もいます。余白はゼロか百かではなく、「どこを空けるか」を決めることです。',
    ex: [
      { name: '詰め込み', note: '置けるだけ置いた状態。通り道が狭く、どこを見ればいいか迷う。', make: () => S(p => { p.items.push(mk('arm', 300, 110, 200), mk('shelf', 320, 22, 0, { w: 80 }), mk('ottoman', 240, 290), mk('chest', 120, 335, 180), mk('plantM', 205, 30)); }, '詰め込み') },
      { name: '引き算', note: '主役のソファとアートを残し、小物を棚にまとめた。床の面積が広い。', make: () => S(p => { p.items = p.items.filter(i => !['side', 'lowshelf'].includes(i.t)); }, '引き算') }
    ],
    task: {
      prompt: '詰め込みすぎの部屋から家具を減らして、<b>床の見える面積</b>を増やしてください。',
      hint: 'なくても困らないもの、2つあるものから。動線レンズの赤い斜線（狭いすき間）が減るかも見てみましょう。',
      start: () => S(p => { p.items.push(mk('arm', 300, 110, 200), mk('shelf', 320, 22, 0, { w: 80 }), mk('ottoman', 240, 290), mk('chest', 120, 335, 180), mk('plantM', 205, 30)); }, '課題：余白をつくる'),
      checks: [
        ['床の見える面積が 65% 以上', p => openness(p).freePct >= 65],
        ['狭すぎるすき間（60cm未満）が 1か所以下', p => tightSpots(p).length <= 1],
        ['主役（ソファ）は残っている', p => p.items.some(i => /^sofa/.test(i.t))]
      ]
    }
  },
  {
    id: 'focal', title: 'フォーカルポイント', tag: '視線', lens: 'focal',
    lead: '部屋に入って最初に目が行く場所＝フォーカルポイント。1つあると部屋に「顔」ができます。',
    body: ['アート、アクセントウォール、存在感のある植物、照明など。<b>ドアを開けて正面〜斜め前</b>に置くと効果的です。',
      'フォーカルポイントは<b>1部屋に1つ</b>が基本。2つ以上あると視線が分散します。',
      'テレビが主役になりがちな部屋では、テレビの周りを暗い色でまとめると目立ちにくくなります。'],
    view: '「主役なしでも心地よい」部屋もあります。ここでは目が向く候補を示すだけで、どれが正しいかは決めません。',
    ex: [
      { name: '主役なし', note: '壁は全面同じ色、アートなし。整っているけれど印象に残りにくい。', make: () => S(p => { p.items = p.items.filter(i => i.t !== 'art'); }, '主役なし') },
      { name: 'アートとアクセントウォール', note: 'ドアから見える左の壁を深い青に。アートと植物が視線を集める。', make: () => S(p => { p.accent = { side: 'W', color: '#2f3e57' }; find(p, 'sofa3')[0].color = '#d9cfc0'; }, 'アクセントウォール') }
    ],
    task: {
      prompt: '<b>ドアから入ったとき最初に目が行く場所</b>をつくってください。',
      hint: '3D表示の視点を「入口」にして確かめましょう。アクセントウォールは右の「部屋」パネルで設定できます。',
      start: () => S(p => { p.items = p.items.filter(i => i.t !== 'art'); }, '課題：フォーカルポイント'),
      checks: [
        ['アート・アクセントウォール・大きな植物のどれかがある', p => !!p.accent?.side || p.items.some(i => /^art|plantL|mirror/.test(i.t))],
        ['目が行く候補の1位がそのどれか', p => { const f = focal(p)[0]; return !!f && (f.it.t === 'wall' || /^art|plantL|mirror/.test(f.it.t)); }],
        ['ドアと反対側か横の壁にある', p => { const door = p.openings.find(o => o.type === 'door'); if (!door) return true; if (p.accent?.side && p.accent.side !== door.wall) return true; return p.items.some(i => /^art/.test(i.t) && { N: i.y > 30, S: i.y < p.room.d - 30, E: i.x < p.room.w - 30, W: i.x > 30 }[door.wall]); }]
      ]
    }
  },
  {
    id: 'light', title: '一室多灯と色温度', tag: '照明', lens: 'light',
    lead: '夜の部屋の印象は、照明の「数・高さ・色」でがらりと変わります。',
    body: ['天井の照明1つで全体を照らすと、影がなく平坦に見えます。<b>高さの違うあかり（天井・腰の高さ・床近く）</b>を複数置くと、陰影と奥行きが生まれます。',
      '<b>色温度</b>：2700K前後は電球色で暖かく落ち着く、4000K前後は自然な白、5000K以上は昼白色で作業向き。くつろぐ部屋では<b>同じくらいの色温度にそろえる</b>とまとまります。',
      'このアプリの照明は見た目の簡易シミュレーションで、明るさ（ルクス）の計算はしていません。'],
    view: '白い光のほうが「清潔で落ち着く」と感じる人もいます。暮らし方（読書・作業・くつろぎ）で選ぶのが一番です。',
    ex: [
      { name: '一室一灯・昼白色', note: '天井の5000Kの光だけ。明るいが、のっぺりして作業場のよう。', make: () => S(p => { p.light = { ...p.light, time: 'night', ceil: true, ceilK: 5000 }; p.items.forEach(i => { if (byType(i.t).light) i.on = false; }); }, '一室一灯') },
      { name: '多灯・電球色', note: '天井を消し、ペンダント・フロアランプ・テーブルランプを2700Kで。影が奥行きをつくる。', make: () => S(p => { p.light = { ...p.light, time: 'night', ceil: false }; p.items.push(mk('tlamp', 400, 120, 0, { z: 42 })); }, '多灯') }
    ],
    task: {
      prompt: '夜の<b>くつろぎ照明</b>をつくってください。',
      hint: '右の「部屋」パネルで時間帯を夜に。ランプを選ぶと色温度を変えられます。',
      start: () => S(p => { p.light = { ...p.light, time: 'night', ceil: true, ceilK: 5000 }; p.items = p.items.filter(i => !byType(i.t).light); }, '課題：夜のあかり'),
      checks: [
        ['あかりが3つ以上ある', p => lighting(p).count >= 3],
        ['高さの違うあかりが2種類以上', p => { const l = lighting(p).layers; return [l.ceil, l.mid, l.low].filter(Boolean).length >= 2; }],
        ['色温度の差が 500K 以内にそろっている', p => lighting(p).count > 0 && lighting(p).spread <= 500],
        ['平均の色温度が 3000K 以下（暖かい光）', p => lighting(p).count > 0 && lighting(p).avgK <= 3000]
      ]
    }
  },
  {
    id: 'flow', title: '動線と通路幅', tag: '寸法', lens: 'flow',
    lead: 'おしゃれでも、通りにくい部屋は落ち着きません。寸法を知ると配置の迷いが減ります。',
    body: ['よく通る道は<b>60cm以上</b>（すれ違うなら90〜120cm）が目安です。',
      'ソファとローテーブルの間は<b>30〜45cm</b>くらいが、足を伸ばせて手も届く距離。',
      'ドアの開く範囲には物を置かない。2D図の扇形がドアの軌跡です。家具を選ぶと、上下左右のすき間がcmで出ます（60cm未満は赤）。'],
    view: '一人暮らしと二人暮らしでは必要な幅が違います。数字は目安として使い、実際に歩くイメージで決めましょう。',
    ex: [
      { name: '通れない', note: 'テーブルが大きく、ソファとの間もドアへの道もふさがっている。', make: () => S(p => { const t = find(p, 'ctable')[0]; t.w = 130; t.d = 80; t.x = 170; p.items.push(mk('arm', 330, 280, 200)); }, '通れない') },
      { name: '通れる', note: 'テーブルを小さくし、ドアから窓へまっすぐ歩ける道を確保。', make: () => sampleRoom('通れる') }
    ],
    task: {
      prompt: 'ドアから窓まで<b>60cm以上の通り道</b>を確保してください。ドアの開く範囲もふさがないように。',
      hint: '動線レンズの赤い斜線が「60cm未満のすき間」です。家具を選ぶと周りのすき間がcmで表示されます。',
      start: () => S(p => { const t = find(p, 'ctable')[0]; t.w = 130; t.d = 80; t.x = 170; p.items.push(mk('arm', 330, 280, 200), mk('ottoman', 330, 200)); }, '課題：通り道'),
      checks: [
        ['60cm未満のすき間がない', p => tightSpots(p).length === 0],
        ['ドアの開く範囲に家具がない', p => { const d = p.openings.find(o => o.type === 'door'); if (!d) return true; const R = p.room; const z = { N: [d.pos, 0, d.pos + d.width, d.width], S: [d.pos, R.d - d.width, d.pos + d.width, R.d], W: [0, d.pos, d.width, d.pos + d.width], E: [R.w - d.width, d.pos, R.w, d.pos + d.width] }[d.wall]; return !p.items.filter(i => !byType(i.t).flat && !byType(i.t).wall && !byType(i.t).hang && !byType(i.t).deco).some(i => { const b = aabb(i); return b.x0 < z[2] && b.x1 > z[0] && b.y0 < z[3] && b.y1 > z[1]; }); }],
        ['ソファとテーブルの間が 25〜50cm', p => { const s = p.items.find(i => /^sofa/.test(i.t)), t = p.items.find(i => /^ct/.test(i.t)); if (!s || !t) return false; const a = aabb(s), b = aabb(t); const g = Math.max(b.x0 - a.x1, a.x0 - b.x1, b.y0 - a.y1, a.y0 - b.y1); return g >= 25 && g <= 50; }]
      ]
    }
  },
  {
    id: 'mat', title: '素材の組み合わせ', tag: '素材', lens: 'color',
    lead: '色を増やさなくても、素材を混ぜると部屋に奥行きが出ます。高価な家具がなくても効く方法です。',
    body: ['<b>硬い×柔らかい</b>（木・金属 × リネン・ブークレ）、<b>光る×マット</b>（陶器・ガラス × 布）、<b>自然×人工</b>（籐・植物 × スチール）を組み合わせます。',
      '同じ素材を<b>2か所以上でくり返す</b>と、ばらばらに見えずまとまります（黒い金属を照明とテーブル脚に、など）。',
      '木の色は2〜3種類までに抑えると落ち着きます。'],
    view: '「木だけ」の統一感が好きな人も多いです。その場合は木の色の濃淡や木目の違いで変化をつけます。',
    ex: [
      { name: '同じ素材だけ', note: '家具がすべて同じ布と同じ木。統一感はあるが平板。', make: () => S(p => { p.items.forEach(i => { if (byType(i.t).cat !== '植物' && !byType(i.t).light && i.t !== 'tv') { i.mat = i.t.startsWith('sofa') || i.t === 'cushion' || i.t === 'rug' ? 'fabric' : 'wood'; } }); }, '単一素材') },
      { name: '素材ミックス', note: 'リネンのソファ、ブークレのラグ、石のテーブル、籐、黒い金属をくり返す。', make: () => S(p => { find(p, 'rug')[0].mat = 'boucle'; const t = find(p, 'ctable')[0]; Object.assign(t, { t: 'ctround', w: 75, d: 75, h: 35, color: '#e7e1d6', mat: 'stone', sub: '#2b2523' }); p.items.push(mk('stool', 260, 300, 0, { color: '#c9a36b', mat: 'rattan', sub: '#c9a36b' })); }, '素材ミックス') }
    ],
    task: {
      prompt: '素材を<b>4種類以上</b>組み合わせ、同じ素材を<b>2か所以上でくり返して</b>ください。',
      hint: '家具を選んで、右のパネルの「素材」を変えます。',
      start: () => S(p => { p.items.forEach(i => { if (byType(i.t).cat !== '植物' && !byType(i.t).light && i.t !== 'tv') i.mat = /^sofa|cushion|rug/.test(i.t) ? 'fabric' : 'wood'; }); }, '課題：素材ミックス'),
      checks: [
        ['素材が4種類以上', p => new Set(p.items.filter(i => !/plant|tv/.test(i.t)).map(i => i.mat)).size >= 4],
        ['2か所以上でくり返している素材が2つ以上', p => { const n = {}; p.items.forEach(i => n[i.mat] = (n[i.mat] || 0) + 1); return Object.values(n).filter(v => v >= 2).length >= 2; }],
        ['木の色が3種類以内', p => { const w = [...new Set(p.items.filter(i => i.mat === 'wood').map(i => i.color))]; const g = []; w.forEach(c => { if (!g.some(x => Math.abs(lab(x)[0] - lab(c)[0]) < 8)) g.push(c); }); return g.length <= 3; }]
      ]
    }
  }
];
export const REASONS = ['落ち着く', '広く見える', 'まとまりがある', '明るい', '温かい', '洗練されている', '個性がある', '動きがある', '高級感', '居心地がよさそう', '飽きなさそう', '使いやすそう'];
export const EXP_VARS = { color: '配色・素材だけ', layout: '配置だけ', light: '照明だけ', set: '家具の入れ替えだけ', free: '自由に変える' };
