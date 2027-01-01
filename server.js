// Luxora: free-points blind box game. No packages needed.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const PORT = process.env.PORT || 3000;
const VOL = process.env.RAILWAY_VOLUME_MOUNT_PATH;
const DIR = process.env.DATA_DIR || VOL || path.join(__dirname, 'data');
const MAIN_PASS = process.env.MAIN_PASSWORD || '';
const FILE = path.join(DIR, 'data.json'), IMG = path.join(DIR, 'img');
fs.mkdirSync(IMG, { recursive: true });

const START_PTS = 5, DAILY = 5, BAG_MAX = 9999;
const P = (n, e, t, w, sell, per = 0, times = 1) => ({ n, e, t, w, sell, per, times, img: '' });
const SEED = {
  users: {}, sessions: {},
  boxes: [
    { id: 'b1', name: '热浪传说', desc: '火凤凰系列', cat: '高爆赏', cost: 1.5, pitySp: 0, pityA: 0, img: '', bg: '#ff7a59', e: '🔥', pool: [P('火凤凰', '🔥', 'SP', 0.1, 300), P('月影卡', '🌙', 'SP', 0.4, 100), P('海浪卡', '🌊', 'A', 3, 15), P('星光卡', '⭐', 'A', 5, 9), P('草叶卡', '🍃', 'B', 20, 2), P('小礼物', '🎁', 'C', 71.5, 0.1)] },
    { id: 'b2', name: '食光宝盒', desc: '零食主题', cat: '零食', cost: 0.8, pitySp: 0, pityA: 0, img: '', bg: '#ffd23f', e: '🍪', pool: [P('零食大礼包', '🎁', 'SP', 0.5, 60), P('巧克力礼盒', '🍫', 'A', 4, 8), P('饼干盒', '🍪', 'B', 25, 1.5), P('糖果', '🍬', 'C', 70.5, 0.1)] },
    { id: 'b3', name: '陀螺战斗赏', desc: '玩具主题', cat: '潮玩', cost: 1, pitySp: 50, pityA: 10, img: '', bg: '#7ff0b0', e: '🌀', pool: [P('传说陀螺', '🌀', 'SP', 1, 40), P('金属陀螺', '⚙️', 'A', 5, 6), P('发射器', '🚀', 'B', 24, 1.5), P('贴纸', '🏷️', 'C', 70, 0.1)] }
  ],
  pk: { cost: 10, reward: 20, n1: '1 号', n2: '2 号', p1: 50, img1: '', img2: '', rows: [{ n: '星海对决', e: '🚀', img: '', bg: '#7ff0b0' }, { n: '火焰竞技', e: '🔥', img: '', bg: '#ffd23f' }, { n: '月影神秘', e: '🌙', img: '', bg: '#ff8a3d' }] }
};
let db;
try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); }
catch (e) { if (fs.existsSync(FILE)) { console.error('data.json cannot be read, not overwriting it'); process.exit(1); } db = SEED; }
let timer = null, took = 0; // with much data, saving comes less often, so that the game stays quick
function flush() { clearTimeout(timer); timer = null; const t0 = Date.now(); fs.writeFileSync(FILE + '.tmp', JSON.stringify(db)); fs.renameSync(FILE + '.tmp', FILE); took = Date.now() - t0; }
function save() { if (!timer) timer = setTimeout(() => { try { flush(); } catch (e) { console.error('save failed', e.message); } }, Math.min(2000, Math.max(150, took * 10))); }
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { try { flush(); } catch (e) {} process.exit(0); });

const r2 = n => Math.round(n * 100) / 100;
const num = (v, max = 1e6) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };
const note = (v, n) => String(v ?? '').replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, n); // like txt, but keeps line breaks
const txt = (v, n = 40) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);
const imgId = v => /^[a-f0-9]{24}$/.test(v || '') ? v : '';
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const rnd = () => crypto.randomInt(2 ** 40) / 2 ** 40;
const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const hash = (p, salt) => new Promise((ok, no) => crypto.scrypt(p, salt, 32, (e, k) => e ? no(e) : ok(k.toString('hex'))));
const same = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
class Bad extends Error { constructor(m, c = 400) { super(m); this.code = c; } }

function pickFrom(list) {
  let r = rnd() * list.reduce((s, x) => s + x.w, 0);
  return list.find(x => (r -= x.w) < 0) || list[list.length - 1];
}
// the typed percentages are the real chances. Under 100 in total, the rest goes to the biggest uncounted one; over 100, it is taken from that one.
// All counts of a box are one shared pool: every player's draws add up, and one win resets the count for everyone.
if (!db.pool) db.pool = {};
db.boxes.forEach(b => { if (b.hi === undefined) { b.lo = 100; b.hi = 300; } delete b.gap; });
db.boxes.forEach(b => { if (b.ahi === undefined) { b.alo = 50; b.ahi = 100; } }); // A prizes keep 50 to 100 draws apart
if (!db.pace2) { db.pace2 = 1; db.boxes.forEach(b => { if (b.lo === 200 && b.hi === 500) { b.lo = 100; b.hi = 300; } }); } // the owner asked for 100 to 300
const poolOf = id => db.pool[id] || (db.pool[id] = { sp: 0, a: 0, total: 0, e: {} });
// a counted prize (ev > 1) cannot come out in the first `ev` draws of the pool. After that it comes out `tm` times at random
// within the next 30% of `ev` (1000 -> somewhere in draws 1001 to 1300), and then the count starts again.
// (per/times from the oldest rule stay stored as a reminder for main but are not used)
const r4 = v => Math.round(v * 1e4) / 1e4;
const counted = x => x.ev > 1, span = x => Math.max(Math.ceil(x.ev * .3), x.tm);
// chance of a counted prize on the next draw, 0 while it is still closed
function due(x, c) {
  const s = c && c.e && c.e[x.id], n = s ? s.c || 0 : 0, h = s && s.c !== undefined ? s.h : x.tm;
  return n < x.ev ? 0 : Math.min(1, h / Math.max(1, x.ev + span(x) - n));
}
const mean = x => x.tm / (x.ev + (span(x) + 1) * x.tm / (x.tm + 1)) * 100, isSP = x => x.t === 'SP';
// SP and A pacing (each on its own): after an SP the next one comes at a random draw between lo and hi of the shared pool (hi 0 = off, SP then follow
// their own settings). Which SP it is goes by their own rates; one with a count can only come after its count is passed.
// plan() works out once per setting how often each prize really comes, so the chances shown stay true.
const plans = new Map(), rate = x => counted(x) ? mean(x) : x.w;
function pace(box, t) {
  const sp = t === 'SP', top = sp ? box.hi : box.ahi, bot = sp ? box.lo : box.alo, pity = sp ? box.pitySp : box.pityA;
  if (!top || !box.pool.some(x => x.t === t && rate(x) > 0) || !box.pool.some(x => !isSP(x) && (sp || x.t !== 'A') && rate(x) > 0)) return null;
  const hi = pity ? Math.min(top, pity) : top; return { lo: Math.min(bot, hi - 1), hi };
}
const isPaced = (P, x) => isSP(x) ? !!P.pace : x.t === 'A' && !!P.paceA;
function plan(box) {
  const key = JSON.stringify([box.lo, box.hi, box.pitySp, box.alo, box.ahi, box.pityA, box.pool.map(x => [x.id, x.t, x.w, x.ev, x.tm])]), old = plans.get(box.id); if (old && old.key === key) return old;
  const P = { key, pace: pace(box, 'SP'), paceA: pace(box, 'A'), avg: Object.fromEntries(box.pool.filter(counted).map(x => [x.id, mean(x)])) };
  for (const [T, pc] of [['SP', P.pace], ['A', P.paceA]]) if (pc) {
    let z = 1234567; const rnd = () => { z = (z + 0x6D2B79F5) | 0; let t = Math.imul(z ^ (z >>> 15), 1 | z); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const S = box.pool.filter(x => x.t === T && rate(x) > 0), n = S.length, c = S.map(() => 0), h = S.map(x => x.tm), won = S.map(() => 0); let q = 0;
    for (let k = 0; k < 60000; k++) {
      let d = pc.lo + 1 + Math.floor(rnd() * (pc.hi - pc.lo)), can;
      for (;;) { can = S.map((x, i) => !counted(x) || c[i] + d - 1 >= x.ev ? rate(x) : 0); if (can.some(v => v > 0)) break; d++; }
      let v = rnd() * can.reduce((a, b) => a + b, 0), hit = can.findIndex(w => w > 0 && (v -= w) < 0); if (hit < 0) hit = can.findIndex(w => w > 0);
      q += d; for (let i = 0; i < n; i++) c[i] += d; won[hit]++; if (--h[hit] <= 0) { h[hit] = S[hit].tm; c[hit] = 0; }
    }
    box.pool.filter(x => x.t === T).forEach(x => { P.avg[x.id] = 0; }); S.forEach((x, i) => { P.avg[x.id] = +(won[i] / q * 100).toPrecision(2); });
  }
  plans.set(box.id, P); return P;
}
function split(box, c) {
  const P = plan(box), Q = box.pool.filter(counted).map(x => ({ x, p: isPaced(P, x) ? 0 : due(x, c) })), rest = Math.max(0, 100 - Q.reduce((s, o) => s + o.p, 0) * 100);
  let F = box.pool.filter(x => !counted(x) && x.w > 0 && !isPaced(P, x)).map(x => ({ x, w: x.w }));
  if (!F.length) F = [{ x: box.pool.filter(x => !isPaced(P, x)).sort((a, b) => a.ev - b.ev)[0], w: 1 }]; // only counted prizes: the most common one fills in
  const t = F.reduce((s, o) => s + o.w, 0), big = F.reduce((a, o) => o.w > a.w ? o : a); if (big.w + rest - t > 0) big.w += rest - t;
  return { Q, F };
}
// the SP (or the A) that comes out on this draw, if its time has come
function dueNow(box, c, t) {
  const sp = t === 'SP', p = plan(box)[sp ? 'pace' : 'paceA'], k = sp ? 'next' : 'nextA'; if (!p) return null;
  if (!c[k] || c[k] > p.hi || c[k] <= p.lo) c[k] = crypto.randomInt(p.lo + 1, p.hi + 1);
  if (c[sp ? 'sp' : 'a'] + 1 < c[k]) return null;
  const can = box.pool.filter(x => x.t === t && rate(x) > 0 && (!counted(x) || ((c.e[x.id] || {}).c || 0) >= x.ev));
  return can.length ? pickFrom(can.map(x => ({ x, w: rate(x) }))).x : null;
}
// the chances shown to players: true averages over the whole pool for paced SPs and counted prizes (marked `av`), their own percentage for the others
function chances(box) {
  const P = plan(box), avg = P.avg, rest = Math.max(0, 100 - Object.values(avg).reduce((s, v) => s + v, 0)), r = Object.fromEntries(box.pool.map(x => [x.id, avg[x.id] || 0]));
  let F = box.pool.filter(x => !counted(x) && x.w > 0 && !(x.id in avg)).map(x => ({ x, w: x.w })); if (!F.length) F = [{ x: box.pool.filter(x => !isPaced(P, x)).sort((a, b) => a.ev - b.ev)[0], w: 1 }];
  const t = F.reduce((s, o) => s + o.w, 0), big = F.reduce((a, o) => o.w > a.w ? o : a); if (big.w + rest - t > 0) big.w += rest - t;
  const n = F.reduce((s, o) => s + o.w, 0); F.forEach(o => { r[o.x.id] += o.w / n * rest; }); return r;
}
function roll(box, u) {
  const c = poolOf(box.id), own = u.pity[box.id] || (u.pity[box.id] = { total: 0 }), { Q, F } = split(box, c), st = c.e || (c.e = {});
  const P = plan(box), sp = dueNow(box, c, 'SP') || dueNow(box, c, 'A'); let r = rnd(), hit = sp ? { x: sp } : Q.find(o => o.p >= 1) || Q.find(o => (r -= o.p) < 0);
  let item = hit ? hit.x : pickFrom(F).x;
  Q.forEach(({ x }) => { if (!st[x.id] || st[x.id].c === undefined) st[x.id] = { c: 0, h: x.tm }; st[x.id].c++; });
  if (hit && counted(item) && --st[item.id].h <= 0) st[item.id] = { c: 0, h: item.tm };
  c.sp++; c.a++; c.total++; own.total++;
  const of = t => box.pool.filter(x => x.t === t && !counted(x) && x.w > 0);
  if (!hit && !P.pace && box.pitySp && item.t !== 'SP' && c.sp >= box.pitySp && of('SP').length) item = pickFrom(of('SP'));
  else if (!hit && !P.paceA && item.t !== 'SP' && item.t !== 'A' && box.pityA && c.a >= box.pityA && of('A').length) item = pickFrom(of('A'));
  // how many draws it took and who got it, newest first; then the count starts again from 0
  const log = (k, n) => { c[k] = [{ who: mask(u.name), n }, ...(c[k] || [])].slice(0, 20); };
  if (item.t === 'SP') { log('hs', c.sp); c.sp = 0; c.next = 0; }
  if (item.t === 'A') { log('ha', c.a); c.a = 0; c.nextA = 0; }
  return item;
}

// daily play figures per player: l logins, p plays, s points spent, w points won, g points given by an admin
if (!db.days) db.days = {};
const pid = () => crypto.randomBytes(4).toString('hex');
db.boxes.forEach(b => b.pool.forEach(x => { if (!x.id) x.id = pid(); }));
for (const u of Object.values(db.users)) for (const c of Object.values(u.pity)) { delete c.k; delete c.q; delete c.e; } // counts of the old rules
function rec(id, u, add) {
  if (add.s) { if (!u.day || u.day.d !== today()) u.day = { d: today(), s: ((db.days[today()] || {})[id] || {}).s || 0 }; u.day.s = r2(u.day.s + add.s); } // points spent today
  if (u.role !== 'user') return;
  const d = today(); if (!db.days[d]) { db.days[d] = {}; Object.keys(db.days).sort().slice(0, -400).forEach(k => delete db.days[k]); }
  const x = db.days[d][id] || (db.days[d][id] = { l: 0, p: 0, s: 0, w: 0, g: 0 }); x.n = u.name; x.by = u.by;
  for (const k in add) x[k] = r2(x[k] + add[k]);
}
// free points handed out by hand, per day: who gave them, and whose player got them ("giver|owner"): a added, t taken back
const dayOf = t => new Date(t + 8 * 3600e3).toISOString().slice(0, 10);
function gave(by, id, u, n, at = Date.now()) {
  if (!n || by === id) return; const d = dayOf(at), k = by + '|' + (u.role === 'user' ? u.by || 'main' : id); if (!db.gv[d]) { db.gv[d] = {}; Object.keys(db.gv).sort().slice(0, -400).forEach(q => delete db.gv[q]); }
  const x = db.gv[d][k] || (db.gv[d][k] = { a: 0, t: 0 }); if (n > 0) x.a = r2(x.a + n); else x.t = r2(x.t - n);
}
if (!db.gv) { db.gv = {}; for (const [id, u] of Object.entries(db.users)) for (const g of u.log || []) if (g.by && g.at) gave(g.by, id, u, g.n, g.at); } // what the accounts still remember from before
// a visit counts as a login when the player was away for 30 minutes or more
function seen(id, u, force) { const t = Date.now(); if (force || t - (u.seen || 0) > 30 * 60e3) { rec(id, u, { l: 1 }); save(); } u.seen = t; }
const MAIN = 'main', u_pk = u => u.pk || (u.pk = { w: 0, l: 0 });
function mainUser() { return db.users[MAIN] || (db.users[MAIN] = { name: 'Main', role: 'main', ok: true, pts: 1000, bag: [], pity: {}, log: [] }); }
const stats = u => Object.fromEntries(Object.entries(u.pity).map(([k, c]) => [k, { total: c.total }]));
// the daily box opens again 24 hours after the last time; someone who opened it before this rule waits until midnight, as promised then
const dayNext = u => u.dayAt ? u.dayAt + 864e5 : u.daily === today() ? slotAt(dayAt(1), 0) : 0;
const me = (id, u, tier = tierOf()) => ({ id, name: u.name, role: u.role, pts: u.pts, bag: u.bag.map(b => ({ id: b.id, n: b.n, en: b.en, e: b.e, img: b.img, v: b.v, t: tier(b), ...(b.safe ? { safe: true } : {}) })), stats: stats(u), given: u.given || 0, pk: u.pk || { w: 0, l: 0 }, pkd: pkToday(u), inv: db.rooms.filter(r => r.st === 'wait' ? pending(r).includes(id) : r.win === id && toPick(r)).length, trd: trNew(id), daily: dayNext(u) > Date.now(), dayNext: dayNext(u), h100: can100(u), av: u.av || '', avh: u.av && u.av[0] === 'u' && !u.avo || undefined, ...(u.role === 'main' && process.env.RAILWAY_ENVIRONMENT && !VOL ? { noVolume: true } : {}) });
// short sign of what is in a storage (the app works it out the same way): a storage that the phone already has is not sent again
function bagSign(l) { let h = 7; for (const b of l) { const k = b.id + (b.safe ? '+' : '-') + b.v + (b.t || ''); for (let i = 0; i < k.length; i++) h = Math.imul(h, 31) + k.charCodeAt(i) | 0; } return l.length + '.' + (h >>> 0).toString(36); }
// keeps a JPEG and gives its number
function jpg(data, max) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(data || ''), buf = m && Buffer.from(m[1], 'base64');
  if (!buf || buf.length > max || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Bad('这张图片不能用，请换一张');
  const id = crypto.randomBytes(12).toString('hex'); fs.writeFileSync(path.join(IMG, id + '.jpg'), buf); return id;
}
if (!db.avs) db.avs = [];
const dropPhoto = u => { if (u.av && u.av[0] === 'u') fs.unlink(path.join(IMG, u.av.slice(1) + '.jpg'), () => {}); };
// the picture of player `id` as `by` may see it. Photos put up while they were promised to be private (no `avo`) stay with their owner
const face = (id, by) => { const u = Object.hasOwn(db.users, id) && db.users[id]; return u && u.av && (u.av[0] !== 'u' || u.avo || id === by) ? u.av : undefined; };
// a hundred draws at once: main always, everyone else only while main has it switched on for them
const can100 = u => u.role === 'main' || !!u.h100;
// weights and counts go to main only; everyone else gets the real chance
// the latest SP wins of real players, names half hidden
if (!db.wins) db.wins = [];
// draws that had an SP in them, with everything in that draw, newest first; names are masked and Main's own test draws stay out
if (!db.feed) db.feed = db.wins.map(({ who, at, ...x }) => ({ id: crypto.randomBytes(5).toString('hex'), who, at, items: [{ ...x, t: 'SP' }] }));
const spFeed = () => db.feed.filter(f => f.items.some(x => x.t === 'SP'));
const feed = (u, src, items) => { if (!u || u.role !== 'user' || !items.some(x => x.t === 'SP')) return; db.feed.unshift({ id: crypto.randomBytes(5).toString('hex'), who: mask(u.name), at: Date.now(), n: src.name || src.n, en: src.en, pk: src.pk, items: (items.length > 10 ? [...items].sort((p, q) => (q.t === 'SP') - (p.t === 'SP') || q.v - p.v).slice(0, 12) : items).map(x => ({ n: x.n, en: x.en, e: x.e, img: x.img, t: x.t, v: x.v })) }); db.feed = db.feed.slice(0, 200); };
const mask = n => { const c = [...String(n || '')]; return c.length < 2 ? (c[0] || '') + '*' : c.slice(0, Math.min(2, Math.ceil(c.length / 2))).join('') + '**'; };
const shop = u => ({ pk: pkView(u), fest: festNow(), music: db.music, wins: db.wins.slice(0, 10), last: spFeed().slice(0, 3).map(f => { const x = f.items.filter(x => x.t === 'SP').sort((p, q) => q.v - p.v)[0]; return { e: x.e, img: x.img }; }), boxes: db.boxes.map(b => { const c = poolOf(b.id), o = chances(b), g = t => b.pool.some(x => x.t === t && !counted(x) && x.w > 0); return { ...b, lo: undefined, hi: undefined, alo: undefined, ahi: undefined, ...(u && u.role === 'main' ? { lo: b.lo, hi: b.hi, alo: b.alo, ahi: b.ahi } : {}), cool: !!plan(b).pace, coolA: !!plan(b).paceA, st: { sp: c.sp, a: c.a, total: c.total, hs: c.hs || [], ha: c.ha || [] }, gSp: g('SP'), gA: g('A'), pool: b.pool.map(({ w, per, times, ev, tm, ...x }) => ({ ...x, o: o[x.id], ...(ev > 1 || isPaced(plan(b), x) ? { av: true } : {}), ...(u && u.role === 'main' ? { w, per, times, ev, tm } : {}) })) }; }) });
// chances of PK prizes in %: as typed; under 100 the rest goes to the biggest, over 100 it is taken from it; nothing typed = all equal
function spinOdds(l) {
  if (!l.some(x => x.w > 0)) return l.map(() => 100 / l.length);
  const o = l.map(x => x.w || 0), t = o.reduce((a, b) => a + b, 0), i = o.indexOf(Math.max(...o)); if (o[i] + 100 - t > 0) { o[i] += 100 - t; return o; }
  return o.map(v => v / t * 100);
}
const withOdds = l => { const o = spinOdds(l || []); return (l || []).map((x, i) => ({ ...x, o: o[i] })); };
// the odds go to main only; players see the prizes without numbers
const noOdds = l => (l || []).map(({ w, ...x }) => x);
const pkView = u => { const main = u && u.role === 'main'; return { ...db.pk, prizes: undefined, rows: db.pk.rows.map(x => ({ ...x, ...(isShare(x.kind) ? { tl: [...gives(x, canCome(x.prizes), x.size), baseOf(x)] } : {}), no: roundOf(x.id), prizes: main ? withOdds(x.prizes) : noOdds(x.prizes) })) }; };
// PK tables: 2 to 4 seats, one number each. A player pays and takes a free number, then waits; when all numbers are taken
// one is drawn with equal chance and its owner takes the whole pot. Tables come from the PK list (row) or are opened by main.
if (!db.rooms) db.rooms = [];
const seats = v => Math.min(4, Math.max(2, Math.floor(Number(v)) || 2));
if (!db.pk.prizes) db.pk.prizes = [];
// the owner's first three PK prizes, added once and only if none were set; after that they are edited in the back office
if (!db.pk.seeded) { db.pk.seeded = 1; if (!db.pk.prizes.length) db.pk.prizes = [['一等奖', '1st prize', '🏆', 160], ['二等奖', '2nd prize', '🥈', 100], ['三等奖', '3rd prize', '🥉', 65]].map(([n, en, e, v]) => ({ n, en, e, img: '', v })); }
// every duel has its own entry price and prizes
const copy = l => (l || []).map(x => ({ ...x }));
// kind 'rank': one prize per seat (SP, A, B, C); when the table is full they are dealt at random, one to each player
const TIERS = ['SP', 'A', 'B', 'C'];
// "everyone wins": each tier has one prize or several; when it has several, one of them is drawn for the round, each with the same chance
const ranked = (l, size) => TIERS.slice(0, size).flatMap((t, i) => { const own = (l || []).filter((x, q) => x && (x.t || TIERS[q]) === t); return (own.length ? own : [{}]).map(x => ({ n: t + ' 奖', en: t + ' prize', e: ['👑', '🥇', '🥈', '🥉'][i], img: '', v: 0, ...x, t })); });
const dealt = p => p.z === undefined ? p.g : p.z;
if (!db.pk.rank1) { db.pk.rank1 = 1; if (db.pk.rows.length < 10) db.pk.rows.push({ n: '四人大分奖', en: 'Everyone Wins', e: '👑', img: '', bg: '#b78bff', kind: 'rank', cost: 10, size: 4, prizes: ranked([{ v: 20 }, { v: 10 }, { v: 6 }, { v: 4 }], 4) }); }
db.pk.rows.forEach(x => { if (!x.cost) x.cost = db.pk.cost; if (!x.prizes) x.prizes = copy(db.pk.prizes); if (!x.id) x.id = crypto.randomBytes(4).toString('hex'); x.size = seats(x.size); });
const pending = r => r.inv.filter(i => !r.in.some(p => p.id === i)), openSeats = r => r.st === 'wait' ? r.size - r.in.length - pending(r).length : 0;
const seesRoom = (r, w) => w.u.role === 'main' || r.in.some(p => p.id === w.id) || (r.st === 'wait' && (r.inv.includes(w.id) || openSeats(r) > 0));
// a table keeps the prizes it was opened with; only their name and picture follow PK settings, so a new photo shows on tables already waiting
const fresh = r => { const x = r.row && db.pk.rows.find(q => q.id === r.row); return (r.prizes || []).map((p, i) => { const q = x && x.prizes && x.prizes[i]; return q && q.v === p.v ? { ...p, n: q.n, en: q.en, img: q.img, e: q.e } : p; }); };
// how many prizes the winner and each other player get: what Main typed, or worked out from how many kinds there are
// how many prizes each player gets. A prize goes out once per game at most, so counts that need more prizes than there are (n) fall back to automatic: about half of the list goes out
const gives = (r, n, k) => {
  const w = v => Math.min(20, Math.floor(num(v)) || 0), T = Math.min(Math.max(n, k), Math.max(k + 1, Math.floor(n / 2)));
  if (r.kind === 'share') { const e = w(r.low); return e && e * k <= n ? [e, e] : Array(2).fill(Math.max(1, Math.floor(T / k))); }
  let t = 1; while (t < T && t <= Math.ceil((T - t) / (k - 1))) t++; const l = Math.max(1, Math.floor((T - t) / (k - 1))), a = w(r.top), b = w(r.low), top = a || Math.max(t, b + 1), low = b || Math.max(1, Math.min(l, top - 1));
  return (a && b || top > low) && top + low * (k - 1) <= n ? [top, low] : [Math.max(t, l + 1), l];
};
// which of the prizes v (still free) to add so that their points reach `gap` with as little over it as possible; [] = nothing needed, all of them when even that is too little
function fillUp(v, gap) {
  if (gap <= 0) return []; let best = Infinity, pick = null; const seen = new Map([[0, null]]); // sum in cents → how it was made
  const need = Math.round(gap * 100), list = p => { const o = []; for (; p; p = p.from) o.push(p.i); return o; };
  v.forEach((x, i) => { const c = Math.round(x * 100); if (c <= 0) return; for (const [t, from] of [...seen]) { const n = t + c, how = { i, from }; if (n >= need) { if (n < best) { best = n; pick = how; } } else if (!seen.has(n)) seen.set(n, how); } });
  return pick ? list(pick) : v.map((x, i) => i).filter(i => v[i] > 0);
}
// 'luck': the winner's prizes are worth at least this many points (Main's number, otherwise the price of a seat); when they are not, more prizes of the list are added
const baseOf = r => r.kind === 'luck' ? num(r.base, 1e5) || r.cost : 0;
const canCome = l => spinOdds(l).filter(o => o > 0).length;
// the tier sign: a name like S1, SP2 or A1 is the sign itself, otherwise the tier that was picked, numbered in order
const TAG = /^(SP|S|A|B|C)\s*(\d*)$/i, tagOf = x => ((TAG.exec(x.n || '') || [])[1] || x.t || 'C').toUpperCase();
const signs = l => { const n = {}; return l.map(x => { const t = tagOf(x), m = TAG.exec(x.n || ''); n[t] = (n[t] || 0) + 1; return t + (m && m[2] ? +m[2] : n[t]); }); };
const roomView = (r, w) => { const deal = r.kind === 'rank' && r.st === 'done', shared = isShare(r.kind) && r.st === 'done', all = shared ? noOdds(fresh(r)) : []; const mine = r.in.some(p => p.id === w.id); return { id: r.id, row: r.row, no: r.no || (r.row ? roundOf(r.row) : 0), kind: r.kind, ...(isShare(r.kind) ? { top: gives(r, canCome(r.prizes), r.size)[0], low: gives(r, canCome(r.prizes), r.size)[1], base: baseOf(r) } : {}), name: r.name, en: r.en, out: r.out, cost: r.cost, size: r.size, so: r.so || undefined, st: r.st, mine, can: r.st === 'wait' && !mine && (r.inv.includes(w.id) || openSeats(r) > 0), invited: r.inv.includes(w.id), seats: r.in.map(p => ({ name: p.name, me: p.id === w.id, av: face(p.id, w.id), s: p.s, win: r.win === p.id, ...(shared ? { l: p.l.map(i => ({ ...all[i], c: signs(fresh(r))[i] })), add: p.add } : {}), ...(deal ? { pz: noOdds([fresh(r)[dealt(p)]])[0] } : {}) })), wait: pending(r).map(i => db.users[i] ? db.users[i].name : i), open: openSeats(r), prizes: noOdds(fresh(r)), got: r.got || 0, pick: r.st === 'done' && r.win === w.id && toPick(r) }; };
// a table with prizes: the winner spins once for a prize (by its chance) instead of taking the points
const toPick = r => !!(r.kind !== 'rank' && !isShare(r.kind) && r.prizes && r.prizes.length && r.st === 'done' && !r.got);
// newest first: every table that waits, every game this player was in lately, and the latest others; a waiting table never drops off the list
const roomList = w => { let n = 0, own = 0; return db.rooms.filter(r => seesRoom(r, w)).reverse().filter(r => r.st === 'wait' || toPick(r) || (r.in.some(p => p.id === w.id) ? own++ < 20 : n++ < 20)).sort((a, b) => (b.end || b.at || 0) - (a.end || a.at || 0)); };
const roomsFor = w => ({ rooms: roomList(w).map(r => roomView(r, w)), pk: pkView(w.u), me: me(w.id, w.u) });
const findRoom = id => { const r = db.rooms.find(x => x.id === id); if (!r) throw new Bad('这个房间已经关了'); if (r.st !== 'wait') throw new Bad('这个房间已经开始了'); return r; };
const refund = (r, p) => { const u = db.users[p.id]; if (u) u.pts = r2(u.pts + r.cost); };
// chance of each number: set by Main in PK settings, shown to every player on the number itself; none set = all the same
const seatOdds = (so, size) => { const o = (Array.isArray(so) ? so : []).slice(0, size).map(v => r2(num(v, 100))); while (o.length < size) o.push(0); const t = o.reduce((a, b) => a + b, 0); if (!t) return null; if (Math.abs(t - 100) > 0.011) throw new Bad('每个号码的机率加起来要 100%'); return o.every(v => v === o[0]) ? null : o; };
const seatHit = r => { if (!r.so) return crypto.randomInt(1, r.size + 1); let q = rnd() * r.so.reduce((a, b) => a + b, 0); return r.so.findIndex(v => (q -= v) < 0) + 1 || r.so.indexOf(Math.max(...r.so)) + 1; };
// kinds 'share' and 'luck': no draw to watch, prizes are handed out the moment the table is full. Every prize handed out comes from the list by
// its own chance (set by Main) and is then gone for that game: no prize comes twice. 'share': the same number for everyone. 'luck': one number wins and gets more, with the highest total
// 'lot': one prize of each tier comes out per game. SP goes to the winner, A, B and C each to a player drawn at random, so some get several and some nothing
const isShare = k => k === 'share' || k === 'luck' || k === 'lot', kindOf = v => v === 'rank' || isShare(v) ? v : 'spin';
const drawn = l => { const o = spinOdds(l); let q = rnd() * o.reduce((a, b) => a + b, 0), i = o.findIndex(v => v > 0 && (q -= v) < 0); return i < 0 ? o.indexOf(Math.max(...o)) : i; }; // one of these by the chances Main typed (none typed: all the same)
function dealLot(r) {
  r.out = seatHit(r); r.in.forEach(p => { p.l = []; });
  for (const t of TIERS) { const own = r.prizes.map((x, i) => i).filter(i => (r.prizes[i].t || TIERS[i]) === t); if (own.length) (t === 'SP' ? r.in.find(p => p.s === r.out) : r.in[crypto.randomInt(r.in.length)]).l.push(own[drawn(own.map(i => r.prizes[i]))]); }
}
function dealOut(r, l) {
  const k = r.in.length, luck = r.kind === 'luck', [top, low] = gives(r, canCome(r.prizes), k), o = spinOdds(r.prizes); let left = [...o];
  const one = () => { let t = left.reduce((a, b) => a + b, 0); if (t <= 0) { left = [...o]; t = 100; } /* old duels with fewer prizes than players */ let q = rnd() * t, i = left.findIndex(v => v > 0 && (q -= v) < 0); if (i < 0) i = left.indexOf(Math.max(...left)); left[i] = 0; return i; };
  if (luck) r.out = seatHit(r); const w = luck ? r.in.findIndex(p => p.s === r.out) : 0, rest = r.in.map((p, i) => i).filter(i => i !== w), idx = Array.from({ length: top + low * (k - 1) }, one);
  const who = idx.map((x, q) => q < top ? w : rest[(q - top) % rest.length]), sum = i => idx.reduce((a, x, q) => who[q] === i ? a + l[x].v : a, 0);
  // what came out stays; only who gets it is mixed again until the winner has the highest total
  if (luck) for (let n = 0; rest.some(i => sum(i) > sum(w)); n++) { if (n > 400) { idx.sort((a, b) => l[b].v - l[a].v); break; } for (let i = idx.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; } }
  r.in.forEach(p => { p.l = []; }); idx.forEach((x, k) => r.in[who[k]].l.push(x));
  if (luck) { // more prizes for the winner, from those nobody got in this game
    const free = left.map((v, i) => i).filter(i => left[i] > 0); for (let i = free.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [free[i], free[j]] = [free[j], free[i]]; }
    const tot = i => r.in[i].l.reduce((a, x) => a + l[x].v, 0); fillUp(free.map(i => l[i].v), r2(Math.max(baseOf(r), ...rest.map(tot)) - tot(w))).forEach(q => r.in[w].l.push(free[q]));
  }
}
function dealShare(r) {
  const l = fresh(r); if (r.kind === 'lot') dealLot(r); else dealOut(r, l);
  r.st = 'done'; r.end = Date.now(); let best = -1; const first = r.kind !== 'share' && r.in.find(p => p.s === r.out).id;
  r.in.forEach(p => {
    p.l.sort((a, b) => l[b].v - l[a].v); const got = p.l.map(i => l[i]), won = r2(got.reduce((a, x) => a + x.v, 0)), add = r.kind === 'luck' && p.id === first ? r2(Math.max(0, Math.max(baseOf(r), ...r.in.filter(q => q !== p).map(q => q.l.reduce((a, i) => a + l[i].v, 0))) - won)) : 0, sum = r2(won + add), u = db.users[p.id]; if (add) p.add = add; if (sum > best) { best = sum; r.win = first || p.id; } if (!u) return; if (add) u.pts = r2(u.pts + add);
    got.forEach(x => u.bag.push({ id: crypto.randomBytes(6).toString('hex'), n: x.n, en: x.en, e: x.e, img: x.img, v: x.v })); rec(p.id, u, { p: 1, s: r.cost, w: sum }); pkDay(u, 1, sum - r.cost); if (got.some(x => tagOf(x) === 'SP')) feed(u, { n: r.name, en: r.en, pk: 1 }, got.map(x => ({ ...x, t: tagOf(x) })));
  });
}
function dealRoom(r) {
  const g = r.in.map((_, i) => i); for (let i = g.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [g[i], g[j]] = [g[j], g[i]]; }
  if (r.so) { const n = seatHit(r), i = r.in.findIndex(p => p.s === n), j = g.indexOf(0); [g[i], g[j]] = [g[j], g[i]]; } // who gets SP goes by the odds of the numbers; the rest stays random
  r.st = 'done'; r.end = Date.now();
  r.in.forEach((p, i) => {
    p.g = g[i]; { const l = r.prizes.map((x, q) => q).filter(q => (r.prizes[q].t || TIERS[q]) === TIERS[p.g]); p.z = l.length ? l[crypto.randomInt(l.length)] : p.g; } const x = fresh(r)[p.z], u = db.users[p.id]; if (!p.g) r.win = p.id; if (!u) return;
    u.bag.push({ id: crypto.randomBytes(6).toString('hex'), n: x.n, en: x.en, e: x.e, img: x.img, v: x.v }); rec(p.id, u, { p: 1, s: r.cost, w: x.v }); pkDay(u, 1, x.v - r.cost); feed(u, { n: r.name, en: r.en, pk: 1 }, [x]);
  });
}
// rounds of each duel: how many were played, and the last 30 with who sat where and who won (names masked for others)
if (!db.pkl) db.pkl = {};
const roundOf = id => ((db.pkl[id] || {}).n || 0) + 1, brief = x => ({ n: x.n, en: x.en, e: x.e, img: x.img, v: x.v, t: x.t });
// a player's PK of today: games, and what came back minus what was paid (prizes count at their points)
const pkToday = u => u.pkd && u.pkd.d === today() ? u.pkd : { d: today(), n: 0, g: 0 };
const pkDay = (u, n, g) => { const t = pkToday(u); u.pkd = { d: t.d, n: t.n + n, g: r2(t.g + g) }; };
function logGame(r) {
  if (!r.row) return; const g = db.pkl[r.row] || (db.pkl[r.row] = { n: 0, l: [] }), z = r.kind === 'rank' ? fresh(r) : null, all = isShare(r.kind) ? fresh(r) : null; r.no = ++g.n;
  g.l.unshift({ k: r.no, id: r.id, c: r.cost, at: Date.now(), pot: !z && !(r.prizes && r.prizes.length) ? r2(r.cost * r.in.length) : 0, s: r.in.map(p => ({ u: p.id, name: p.name, s: p.s, win: p.id === r.win, z: z ? brief(z[dealt(p)]) : undefined, l: all ? p.l.map(i => ({ ...brief(all[i]), c: signs(fresh(r))[i] })) : undefined, add: p.add })) }); g.l = g.l.slice(0, 30);
}
function playRoom(r) {
  if (isShare(r.kind)) { dealShare(r); logGame(r); return; }
  if (r.kind === 'rank') { dealRoom(r); logGame(r); return; }
  r.out = seatHit(r); const top = r.in.find(p => p.s === r.out), pot = r.prizes && r.prizes.length ? 0 : r2(r.cost * r.in.length); r.win = top.id; r.st = 'done'; r.end = Date.now();
  r.in.forEach(p => { const u = db.users[p.id]; if (!u) return; const won = p === top ? pot : 0; u.pts = r2(u.pts + won); rec(p.id, u, { p: 1, s: r.cost, w: won }); pkDay(u, 1, won - r.cost); }); logGame(r);
  const done = db.rooms.filter(x => x.st === 'done' && !toPick(x)); if (done.length > 100) { const old = new Set(done.slice(0, -100)); db.rooms = db.rooms.filter(x => !old.has(x)); }
}
// nobody came for a day: close the table and give the points back
function closeOld() { const old = db.rooms.filter(r => r.st === 'wait' && Date.now() - r.at > 24 * 3600e3); if (!old.length) return; old.forEach(r => r.in.forEach(p => refund(r, p))); db.rooms = db.rooms.filter(r => !old.includes(r)); save(); }
closeOld(); setInterval(closeOld, 10 * 60e3).unref();
// festivals: decorations come up by themselves some days before and go away after. `md` = same date every year; `d` = by year (main can change or add)
const FEST = {
  xmas: { md: '12-25', b: 10, a: 1, zh: '圣诞快乐！', en: 'Merry Christmas!' },
  ny: { md: '01-01', b: 4, a: 1, zh: '新年快乐！', en: 'Happy New Year!' },
  cny: { d: { 2027: '2027-02-06', 2028: '2028-01-26' }, b: 10, a: 14, zh: '新春快乐，万事如意！', en: 'Happy Chinese New Year!' },
  raya: { d: { 2027: '2027-03-10', 2028: '2028-02-27' }, b: 7, a: 7, zh: '开斋节快乐！', en: 'Selamat Hari Raya Aidilfitri!' },
  wesak: { d: { 2027: '2027-05-20', 2028: '2028-05-09' }, b: 3, a: 0, zh: '卫塞节快乐，平安吉祥', en: 'Happy Wesak Day' },
  duanwu: { d: { 2027: '2027-06-09', 2028: '2028-05-28' }, b: 5, a: 0, zh: '端午安康，吃粽子咯！', en: 'Happy Dumpling Festival!' },
  deepa: { d: { 2027: '2027-10-28', 2028: '2028-10-17' }, b: 7, a: 1, zh: '屠妖节快乐！', en: 'Happy Deepavali!' },
  dongzhi: { d: { 2026: '2026-12-22', 2027: '2027-12-22', 2028: '2028-12-21' }, b: 2, a: 0, zh: '冬至快乐，吃汤圆咯！', en: 'Happy Winter Solstice!' }
};
if (!db.fest) db.fest = { mode: 'auto', items: {} };
const TUNES = ['vegas', 'casino', 'bigband', 'lucky', 'rush', 'disco', 'neon', 'edm', 'house', 'funk', 'hiphop', 'latin', 'samba', 'tango', 'bossa', 'reggae', 'rock', 'agent', 'chip', 'west', 'orient', 'waltz', 'lounge', 'piano']; // the same list as in music.js
if (!db.music) db.music = { bg: 'vegas', spin: '', fest: true }; // '' as bg = no music, '' as spin = the same as bg
const festItem = k => { const f = FEST[k], o = db.fest.items[k] || {}; return { on: true, b: f.b, a: f.a, zh: f.zh, en: f.en, ...o, d: { ...f.d, ...o.d } }; };
const festDay = (k, y) => FEST[k].md ? y + '-' + FEST[k].md : festItem(k).d[y] || '', dayGap = (x, y) => Math.round((Date.parse(x) - Date.parse(y)) / 864e5);
const festYears = () => { const y = +today().slice(0, 4); return [y - 1, y, y + 1, y + 2]; };
// this or the next time the festival comes round
const festNext = k => festYears().map(y => festDay(k, y)).find(d => d && dayGap(d, today()) >= -festItem(k).a) || '';
function festNow() {
  let k = db.fest.mode;
  if (k === 'auto') k = Object.keys(FEST).filter(q => { const i = festItem(q), n = festNext(q); return i.on && n && dayGap(n, today()) <= i.b; }).sort((p, q) => Math.abs(dayGap(festNext(p), today())) - Math.abs(dayGap(festNext(q), today())))[0];
  if (!FEST[k]) return null;
  const i = festItem(k); return { k, zh: i.zh, en: i.en };
}
const festAll = () => ({ mode: db.fest.mode, items: Object.keys(FEST).map(k => { const i = festItem(k); return { k, on: i.on, b: i.b, a: i.a, zh: i.zh, en: i.en, date: festNext(k), fixed: !!FEST[k].md }; }) });
const fails = new Map();
// counts per key inside a time window; true = over the limit
const hits = new Map();
const over = (key, max, ms) => { const t = Date.now(), h = hits.get(key); if (!h || t - h.t > ms) { hits.set(key, { n: 1, t, ms }); return false; } return ++h.n > max; };
setInterval(() => { const t = Date.now(); for (const [k, h] of hits) if (t - h.t > h.ms) hits.delete(k); for (const [k, f] of fails) if (t - f.t > 10 * 60e3) fails.delete(k); }, 60e3).unref();
const ipOf = req => String(req.headers['x-real-ip'] || req.socket.remoteAddress || '');
const deviceOf = req => { const u = String(req.headers['user-agent'] || ''); return (/iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Macintosh/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '?') + (/Edg\//.test(u) ? ' Edge' : /Firefox|FxiOS/.test(u) ? ' Firefox' : /Chrome|CriOS/.test(u) ? ' Chrome' : /Safari/.test(u) ? ' Safari' : ''); };
// wrong passwords on accounts that exist, newest first, for Main's safety page
if (!db.bad) db.bad = [];
const noteBad = (id, req) => { const d = deviceOf(req), x = db.bad[0]; if (x && x.id === id && x.d === d && Date.now() - x.at < 10 * 60e3) { x.n++; x.at = Date.now(); } else { db.bad.unshift({ id, d, n: 1, at: Date.now() }); db.bad = db.bad.slice(0, 30); } save(); };
const cookie = (req, tok, age) => `sid=${tok}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}` + (req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '');

function target(who, id) { // an account that `who` may manage
  const u = db.users[String(id)];
  if (!u || !Object.hasOwn(db.users, String(id)) || u.role === 'main') throw new Bad('找不到这个户口');
  if (who.u.role !== 'main' && (u.role !== 'user' || u.by !== who.id)) throw new Bad('你不能管理这个户口', 403);
  return u;
}
const endSessions = (id, but) => { for (const [k, s] of Object.entries(db.sessions)) if (s.id === id && k !== but) delete db.sessions[k]; };
const passOk = p => { if (typeof p !== 'string' || p.length < 6 || p.length > 100) throw new Bad('密码最少 6 个字'); return p; };
const row = (id, u) => ({ id, name: u.name, role: u.role, ok: u.ok, pts: u.pts, by: u.by, h100: !!u.h100, av: u.av && u.av[0] === 'u' && u.avo ? u.av : undefined, log: (u.log || []).slice(0, 5) });

// ---------- red packets, daily box, group links (virtual points only)
// a red packet opens every day at its own time (Malaysia time) for as long as Main set; as soon as enough players joined, its points are split at random
if (!db.perk) db.perk = { on: false, pot: 10, need: 5, hrs: [12, 13, 14, 15, 16, 17, 18, 19, 20, 21], wa: '', tg: '', box: [{ v: 50, w: 1 }, { v: 20, w: 4 }, { v: 10, w: 15 }, { v: 5, w: 20 }, { v: 2, w: 60 }] };
if (!db.rain) db.rain = {};
if (!db.perk.rain) { // from "hours + one amount" to separate packets
  db.perk.rain = (db.perk.hrs || []).map(h => ({ id: 'h' + h, n: '', at: h * 60, len: 60, pot: db.perk.pot, need: db.perk.need }));
  for (const k of Object.keys(db.rain)) { const m = /^(\S+) (\d+)$/.exec(k); if (m) { db.rain[`${m[1]} h${m[2]}`] = db.rain[k]; delete db.rain[k]; } }
  delete db.perk.hrs; delete db.perk.pot; delete db.perk.need;
}
db.perk.rain.forEach(x => { if (x.max === undefined) { x.max = x.pot <= 5 * x.need ? 5 : 0; x.miss = 20; } });
// swaps between players, prize for prize, never points: `l` holds the prizes put up (by the id of the thing in its owner's storage) with the offers for them.
// Nothing leaves a storage before the owner says yes; what was sold, put in the safe or swapped away drops out by itself.
if (!db.trade) db.trade = { l: [], log: [] };
const TR_LIST = 10, TR_OFFER = 10, TR_ITEMS = 100; db.trade.l.forEach(t => { if (!t.items) { t.items = [t.item]; delete t.item; } });
// the tier of a thing in a storage: written on it since the trade of many at once, older ones are looked up in the prize lists
function tierOf() {
  const m = new Map(), k = x => [x.n, x.img, x.e].join('|'), put = (x, t, v) => { m.set(k(x) + '|' + v, t); const o = m.get(k(x)); m.set(k(x), o && o !== t ? '?' : t); };
  db.pk.rows.forEach(r => (r.prizes || []).forEach(x => { if (x.t) put(x, x.t, x.v); })); db.boxes.forEach(b => b.pool.forEach(x => put(x, x.t, x.bonus || x.sell)));
  return x => { const t = x.t || m.get(k(x) + '|' + x.v) || m.get(k(x)); return t === '?' ? undefined : t; };
}

const things = (id, ids) => { const u = Object.hasOwn(db.users, id) && db.users[id]; if (!u || !u.ok) return null; const x = ids.map(i => u.bag.find(b => b.id === i && !b.safe)); return x.every(Boolean) ? x : null; };
const trades = () => { db.trade.l = db.trade.l.filter(t => things(t.u, t.items)); db.trade.l.forEach(t => { t.o = t.o.filter(o => things(o.u, o.items)); }); return db.trade.l; };
const tView = w => {
  const br = ({ n, en, e, img, v }) => ({ n, en, e, img, v }), nameOf = (id, n) => id === w.id ? n : mask(n);
  const got = db.trade.log.filter(g => g.fresh === w.id); got.forEach(g => { delete g.fresh; }); if (got.length) save();
  return { me: me(w.id, w.u), got: got.map(g => g.a.x), l: trades().map(t => ({ id: t.id, at: t.at, who: nameOf(t.u, db.users[t.u].name), me: t.u === w.id || undefined, x: br(things(t.u, t.items)[0]), xs: things(t.u, t.items).map(br), ids: t.u === w.id ? t.items : undefined, c: t.o.length,
    o: t.o.filter(o => t.u === w.id || o.u === w.id).map(o => ({ id: o.id, at: o.at, who: nameOf(o.u, db.users[o.u].name), me: o.u === w.id || undefined, x: things(o.u, o.items).map(br) })) })),
    log: db.trade.log.slice(0, 10).map(g => ({ at: g.at, a: { who: nameOf(g.a.u, g.a.n), x: g.a.x }, b: { who: nameOf(g.b.u, g.b.n), x: g.b.x } })) };
};
const trNew = id => trades().reduce((s, t) => s + (t.u === id ? t.o.length : 0), 0) + db.trade.log.filter(g => g.fresh === id).length;
if (!db.dlog) db.dlog = [];
if (db.perk.min === undefined) db.perk.min = 100;
const spentToday = (id, u) => u.day && u.day.d === today() ? u.day.s : ((db.days[today()] || {})[id] || {}).s || 0;
const myNow = () => new Date(Date.now() + 8 * 3600e3), dayAt = k => new Date(myNow().getTime() + k * 864e5).toISOString().slice(0, 10), slotAt = (d, m) => Date.parse(`${d}T00:00:00Z`) - 8 * 3600e3 + m * 60e3;
// exactly the whole pot goes out: `miss` percent of the players get nothing, the others a random amount, nobody more than `max` (0 = no limit)
function splitPot(pot, n, max, miss) {
  const P = Math.round(pot * 100), C = max ? Math.round(max * 100) : P, win = Math.min(n, P, Math.max(1, Math.ceil(P / C), n - Math.round(n * (miss || 0) / 100)));
  const g = Array.from({ length: win }, () => 0.15 - Math.log(1 - rnd())), o = g.map(() => 1); let rest = P - win;
  while (rest > 0) { // hand out by weight; what does not fit under the limit goes round again
    const free = o.map((v, i) => v < C ? i : -1).filter(i => i >= 0); if (!free.length) break; const t = free.reduce((a, i) => a + g[i], 0); let gave = 0;
    for (const i of free) { const x = Math.min(C - o[i], Math.floor(rest * g[i] / t)); o[i] += x; gave += x; }
    rest -= gave; if (!gave) for (const i of free) { if (!rest) break; o[i]++; rest--; }
  }
  while (o.length < n) o.push(0);
  for (let i = n - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [o[i], o[j]] = [o[j], o[i]]; }
  return o.map(x => r2(x / 100));
}
const perks = w => {
  const p = db.perk, t = p.box.reduce((q, x) => q + x.w, 0), see = (d, x) => { const s = db.rain[`${d} ${x.id}`]; return s ? { n: s.in.length, need: s.need, pot: s.pot, max: s.max || 0, miss: s.miss || 0, done: !!s.done, mine: !!(w && s.in.some(q => q.id === w.id)), in: s.in.map(q => ({ who: mask(q.n), at: q.at, v: q.v, me: w && q.id === w.id || undefined })) } : { n: 0, need: x.need, pot: x.pot, max: x.max, miss: x.miss, in: [] }; };
  return { now: Date.now(), on: p.on, min: p.min, spent: w ? spentToday(w.id, w.u) : 0, wa: p.wa, tg: p.tg, next: slotAt(dayAt(1), 0), box: p.box.map(({ w: q, ...x }) => ({ ...x, o: q / t * 100 })), log: db.dlog,
    slots: p.rain.map(x => ({ ...x, from: slotAt(today(), x.at), to: slotAt(today(), Math.min(1440, x.at + x.len)), day: see(today(), x), old: see(dayAt(-1), x) })) };
};

function keepDuel(r, look = {}) {
  const x = { id: crypto.randomBytes(4).toString('hex'), n: r.name, en: '', e: look.e || '⚔️', img: look.img || '', bg: look.bg || '#ffd23f', kind: kindOf(r.kind), cost: r.cost, size: r.size, top: r.top, low: r.low, base: r.base, so: r.so || undefined, prizes: copy(r.prizes) };
  db.pk.rows.push(x); return x;
}
if (!db.pk.keep) { db.pk.keep = 1; db.rooms.forEach(r => { if (r.st === 'wait' && !r.row && db.pk.rows.length < 40) r.row = keepDuel(r).id; }); } // rooms made before this rule stay as well
// a waiting table of a duel that was deleted, or whose odds per number were changed, closes and the points go back
const closeStale = () => { const n = db.rooms.length; db.rooms = db.rooms.filter(r => { if (r.st !== 'wait' || !r.row) return true; const x = db.pk.rows.find(x => x.id === r.row); if (x && String(x.so || '') === String(r.so || '')) return true; r.in.forEach(p => refund(r, p)); return false; }); return n - db.rooms.length; };
if (closeStale()) save();

// changes whenever a new version of the pages is put online, so an open app can tell that it is old
const VER = crypto.createHash('sha1').update(['index.html', 'app.js', 'hero.js', 'lang.js', 'music.js', 'style.css'].map(f => fs.readFileSync(path.join(__dirname, f))).join('\n')).digest('hex').slice(0, 12);
const API = {
  ver: { any: 1, fn: () => ({ v: VER }) },
  perks: { any: 1, fn: w => perks(w) },
  rainJoin: { fn: (w, b) => {
    const p = db.perk, x = p.rain.find(x => x.id === b.id), d = today(); if (!p.on || !x) throw new Bad('红包还没有开');
    const now = Date.now(); if (now < slotAt(d, x.at)) throw new Bad('还没到时间'); if (now >= slotAt(d, Math.min(1440, x.at + x.len))) throw new Bad('这一场已经过了');
    if (spentToday(w.id, w.u) < p.min) throw new Bad(`今天要先消费 ${p.min} 积分才能参加`);
    const k = `${d} ${x.id}`, s = db.rain[k] || (db.rain[k] = { pot: x.pot, need: x.need, max: x.max, miss: x.miss, in: [] });
    if (s.done) throw new Bad('红包已经被抢完了'); if (s.in.some(q => q.id === w.id)) throw new Bad('你已经参加了');
    s.in.push({ id: w.id, n: w.u.name, at: now });
    if (s.in.length >= s.need) { s.done = 1; const o = splitPot(s.pot, s.in.length, s.max, s.miss); s.in.forEach((q, i) => { const u = db.users[q.id]; q.v = o[i]; if (u) u.pts = r2(u.pts + o[i]); }); }
    Object.keys(db.rain).sort().filter(x => x < dayAt(-3)).forEach(x => delete db.rain[x]);
    save(); return { perks: perks(w), me: me(w.id, w.u) };
  } },
  savePerk: { role: ['main'], fn: (w, b) => {
    const link = v => { v = String(v || '').trim().slice(0, 300); if (!v) return ''; let u; try { u = new URL(v); } catch (e) {} if (!u || u.protocol !== 'https:') throw new Bad('群组的链接要用 https:// 开头'); return u.href; };
    const p = { ...db.perk };
    if (Array.isArray(b.rain)) {
      p.on = !!b.on; if ('min' in b) p.min = r2(num(b.min, 1e6)); const ids = new Set();
      p.rain = b.rain.slice(0, 48).map(x => {
        x = x || {}; const m = /^(\d\d):(\d\d)$/.exec(x.t || ''), at = m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : -1, need = Math.floor(num(x.need, 500)), pot = r2(num(x.pot, 1e5)), len = Math.floor(num(x.len, 1440)), max = r2(num(x.max, 1e5)), miss = Math.floor(num(x.miss, 90));
        if (at < 0) throw new Bad('每个红包都要选时间'); if (len < 1) throw new Bad('要写开几分钟'); if (need < 1) throw new Bad('要写几个人开奖'); if (Math.round(pot * 100) < need) throw new Bad('红包积分太少，不够分'); if (max && r2(max * need) < pot) throw new Bad(`人太少：${need} 个人，每人最多 ${max}，只能送 ${r2(max * need)} 积分`);
        const id = /^[a-z0-9]{2,12}$/.test(x.id || '') && !ids.has(x.id) ? x.id : crypto.randomBytes(4).toString('hex'); ids.add(id); return { id, n: txt(x.n, 20), en: txt(x.en, 30), at, len, pot, need, max, miss };
      }).sort((x, y) => x.at - y.at);
      if (p.on && !p.rain.length) throw new Bad('先创建一个红包');
    }
    if (Array.isArray(b.box)) {
      p.box = b.box.slice(0, 30).map(x => ({ k: x && x.k === 'item' ? 'item' : 'pts', n: txt(x && x.n), en: txt(x && x.en), e: txt(x && x.e, 8), img: imgId(x && x.img), v: r2(num(x && x.v, 1e5)), w: num(x && x.w, 100) }));
      if (!p.box.length) throw new Bad('最少放一个奖品'); if (p.box.some(x => x.k === 'item' && !x.n)) throw new Bad('每个奖品都要有名字'); if (p.box.some(x => !x.v)) throw new Bad('每个奖品都要写多少积分');
      if (Math.abs(p.box.reduce((q, x) => q + x.w, 0) - 100) > 0.011) throw new Bad('每日盲盒的机率加起来要 100%');
    }
    if ('wa' in b || 'tg' in b) { p.wa = link(b.wa); p.tg = link(b.tg); }
    db.perk = p; save(); return perks(w);
  } },
  // ---- players
  me: { any: 1, fn: w => (w && seen(w.id, w.u), { me: w ? me(w.id, w.u) : null, shop: shop(w && w.u), setup: !MAIN_PASS }) },
  login: { any: 1, fn: async (w, b, req, res) => {
    const id = txt(b.id, 20).toLowerCase(), pw = String(b.pw || '').slice(0, 100);
    const key = (req.headers['x-real-ip'] || req.socket.remoteAddress) + '|' + id, f = fails.get(key) || { n: 0, t: 0 };
    if (f.n >= 6 && Date.now() - f.t < 10 * 60e3) throw new Bad('试太多次了，请等 10 分钟再试', 429);
    // one address trying many names, or many addresses trying one name
    if (over('ip|' + ipOf(req), 40, 10 * 60e3)) throw new Bad('试太多次了，请等 10 分钟再试', 429);
    if (((hits.get('acc|' + id) || {}).n || 0) >= 40 && Date.now() - hits.get('acc|' + id).t < 10 * 60e3) throw new Bad('试太多次了，请等 10 分钟再试', 429);
    let u = null;
    if (id === MAIN) { if (MAIN_PASS && same(pw, MAIN_PASS)) u = mainUser(); }
    else { const x = Object.hasOwn(db.users, id) ? db.users[id] : null; const h = await hash(pw, x ? x.salt : 'x'); if (x && same(h, x.hash)) u = x; }
    if (!u) { over('acc|' + id, 40, 10 * 60e3); if (id === MAIN || Object.hasOwn(db.users, id)) noteBad(id, req); if (fails.size > 5000) fails.clear(); fails.set(key, { n: Date.now() - f.t < 10 * 60e3 ? f.n + 1 : 1, t: Date.now() }); throw new Bad('用户名或密码不对', 401); }
    if (!u.ok) throw new Bad('这个户口停用了，请联系管理员', 403);
    fails.delete(key); seen(id, u, true);
    const tok = crypto.randomBytes(24).toString('hex');
    for (const [k, s] of Object.entries(db.sessions)) if (s.exp < Date.now()) delete db.sessions[k];
    db.sessions[sha(tok)] = { id, exp: Date.now() + 30 * 864e5, mp: id === MAIN ? sha(MAIN_PASS) : undefined, at: Date.now(), d: deviceOf(req) };
    res.setHeader('Set-Cookie', cookie(req, tok, 30 * 86400)); save();
    return { me: me(id, u), shop: shop(u) };
  } },
  logout: { any: 1, fn: (w, b, req, res) => { if (w) delete db.sessions[w.key]; res.setHeader('Set-Cookie', cookie(req, '', 0)); save(); return {}; } },
  // ---- safety page of Main
  sec: { role: ['main'], fn: w => ({ weak: MAIN_PASS.length < 12, bad: db.bad.slice(0, 15), backups: backups().length, on: Object.entries(db.sessions).filter(([, s]) => s.id === MAIN && s.exp > Date.now()).map(([k, s]) => ({ me: k === w.key || undefined, d: s.d || '', at: s.at || s.exp - 30 * 864e5 })).sort((a, b) => !!b.me - !!a.me || b.at - a.at) }) },
  secOut: { role: ['main'], fn: w => { endSessions(MAIN, w.key); save(); return {}; } },
  password: { fn: async (w, b) => {
    if (w.id === MAIN) throw new Bad('Main 的密码要在 Railway 的 Variables 改');
    if (over('pw|' + w.id, 8, 10 * 60e3)) throw new Bad('试太多次了，请等 10 分钟再试', 429);
    if (!same(await hash(String(b.old || '').slice(0, 100), w.u.salt), w.u.hash)) throw new Bad('旧密码不对');
    w.u.hash = await hash(passOk(b.pw), w.u.salt); endSessions(w.id, w.key); save(); return {}; // the other phones are signed out
  } },
  draw: { fn: (w, b) => {
    const box = db.boxes.find(x => x.id === b.box), n = [3, 5, 10, 100].includes(b.n) ? b.n : 1; if (!box) throw new Bad('找不到这个盲盒');
    const rid = /^[a-z0-9]{8,24}$/.test(b.rid) ? b.rid : ''; if (rid && w.u.ld && w.u.ld.r === rid) { // asked again because the answer got lost: same prizes, paid once
      const m = me(w.id, w.u), k = w.u.ld.k || [], add = m.bag.slice(-k.length), ans = { items: w.u.ld.i, me: m, shop: shop(w.u) }; if (b.lite && k.length && add.map(x => x.id).join() === k.join()) { ans.add = add; ans.cnt = m.bag.length; delete m.bag; } return ans;
    }
    if (rid && (w.u.rd || []).includes(rid)) throw new Bad('这一抽已经算过了'); // an old question that arrives late must not draw again
    if (n === 100 && !can100(w.u)) throw new Bad('你没有开通抽 100 次');
    const cost = r2(box.cost * n);
    if (w.u.pts < cost) throw new Bad(`积分不够：你有 ${w.u.pts} 积分，这次要 ${cost} 积分。可以去仓库卖东西，或领每日积分。`);
    if (w.u.bag.length + n > BAG_MAX) throw new Bad('仓库满了，请先卖掉一些东西');
    w.u.pts = r2(w.u.pts - cost);
    const items = Array.from({ length: n }, () => roll(box, w.u));
    items.forEach(x => w.u.bag.push({ id: crypto.randomBytes(6).toString('hex'), t: x.t, n: x.n, en: x.en, e: x.e, img: x.img, v: x.bonus || x.sell }));
    rec(w.id, w.u, { p: n, s: cost, w: items.reduce((s, x) => s + (x.bonus || x.sell), 0) });
    feed(w.u, box, items.map(x => ({ ...x, v: x.bonus || x.sell })));
    w.u.dl = [{ at: Date.now(), n: box.name, en: box.en, k: n, s: cost, w: r2(items.reduce((t, x) => t + (x.bonus || x.sell), 0)), x: items.filter(x => x.t === 'SP' || x.t === 'A').slice(0, 8).map(x => ({ n: x.n, en: x.en, e: x.e, img: x.img, t: x.t, v: x.bonus || x.sell })) }, ...(w.u.dl || [])].slice(0, 100); // my own records
    if (w.u.role === 'user') items.forEach(x => { if (x.t === 'SP') db.wins.unshift({ who: mask(w.u.name), n: x.n, en: x.en, e: x.e, img: x.img, v: x.bonus || x.sell, at: Date.now() }); }); db.wins = db.wins.slice(0, 20);
    const out = items.map(x => ({ n: x.n, en: x.en, e: x.e, img: x.img, t: x.t, v: x.bonus || x.sell })); if (rid) { w.u.ld = { r: rid, i: out, k: w.u.bag.slice(-n).map(x => x.id) }; w.u.rd = [rid, ...(w.u.rd || [])].slice(0, 40); }
    save(); const m = me(w.id, w.u); if (!b.lite) return { items: out, me: m, shop: shop(w.u) };
    const add = m.bag.slice(-n), cnt = m.bag.length; delete m.bag; return { items: out, me: m, add, cnt, shop: shop(w.u) }; // only what is new, not the whole storage at every draw
  } },
  sell: { fn: (w, b) => {
    const out = w.u.bag.filter(x => !x.safe && (b.all || x.id === b.item)); if (!out.length) throw new Bad('这个东西已经不在仓库了');
    w.u.pts = r2(w.u.pts + out.reduce((s, x) => s + x.v, 0)); w.u.bag = w.u.bag.filter(x => !out.includes(x));
    save(); return { me: me(w.id, w.u) };
  } },
  // the safe: items in it cannot be sold until they are taken out
  safe: { fn: (w, b) => {
    const x = w.u.bag.find(x => x.id === b.item); if (!x) throw new Bad('这个东西已经不在仓库了');
    if (b.on) x.safe = true; else delete x.safe;
    save(); return { me: me(w.id, w.u) };
  } },
  daily: { fn: w => {
    if (dayNext(w.u) > Date.now()) throw new Bad('还没到时间，要等 24 小时');
    const l = db.perk.box; let q = rnd() * l.reduce((s, x) => s + x.w, 0); const i = Math.max(0, l.findIndex(x => (q -= x.w) < 0)), x = l[i], v = x.v, item = x.k === 'item';
    if (item && w.u.bag.length >= BAG_MAX) throw new Bad('仓库满了，请先卖掉一些东西');
    w.u.daily = today(); w.u.dayAt = Date.now(); if (item) w.u.bag.push({ id: crypto.randomBytes(6).toString('hex'), n: x.n, en: x.en, e: x.e || '🎁', img: x.img, v }); else w.u.pts = r2(w.u.pts + v); if (w.u.role === 'user') { db.dlog.unshift({ who: mask(w.u.name), at: Date.now(), v, ...(item ? { n: x.n, en: x.en } : {}) }); db.dlog = db.dlog.slice(0, 20); }
    save(); return { me: me(w.id, w.u), v, i };
  } },
  myLog: { fn: w => ({ l: w.u.dl || [] }) },
  feed: { any: 1, fn: () => ({ feed: spFeed() }) },
  // ---- swaps
  trades: { fn: w => tView(w) },
  tradeAdd: { fn: (w, b) => {
    const ids = [...new Set((Array.isArray(b.items) ? b.items : [b.item || '']).map(String))], l = trades(); if (!ids.length) throw new Bad('请选你要给的奖品'); if (ids.length > TR_ITEMS) throw new Bad('一次最多放 100 个奖品'); if (!things(w.id, ids)) throw new Bad('这个东西已经不在仓库了');
    if (l.some(t => t.items.some(i => ids.includes(i)))) throw new Bad('这个奖品已经拿出来换了');
    if (l.filter(t => t.u === w.id).length >= TR_LIST) throw new Bad('一个人最多同时放 10 个交易');
    l.unshift({ id: crypto.randomBytes(5).toString('hex'), u: w.id, items: ids, at: Date.now(), o: [] }); save(); return tView(w);
  } },
  tradeDel: { fn: (w, b) => { db.trade.l = trades().filter(t => !(t.id === b.id && t.u === w.id)); save(); return tView(w); } },
  // one offer per player for each prize; a new one takes the place of the old
  offer: { fn: (w, b) => {
    const t = trades().find(t => t.id === b.id), ids = [...new Set((Array.isArray(b.items) ? b.items : []).map(String))]; if (!t) throw new Bad('这个奖品已经换掉了');
    if (t.u === w.id) throw new Bad('这是你自己的奖品');
    if (!ids.length) throw new Bad('请选你要给的奖品'); if (ids.length > TR_ITEMS) throw new Bad('一次最多放 100 个奖品'); if (!things(w.id, ids)) throw new Bad('这个东西已经不在仓库了');
    if (trades().filter(q => q !== t && q.o.some(o => o.u === w.id)).length >= TR_OFFER) throw new Bad('你已经跟 10 个人说要换了，先等他们回复');
    if (t.o.filter(o => o.u !== w.id).length >= 20) throw new Bad('太多人想换这个了，请等一下再试');
    t.o = [{ id: crypto.randomBytes(5).toString('hex'), u: w.id, at: Date.now(), items: ids }, ...t.o.filter(o => o.u !== w.id)]; save(); return tView(w);
  } },
  // the owner says no, or the other player takes the offer back
  offerDel: { fn: (w, b) => { trades().forEach(t => { t.o = t.o.filter(o => !(o.id === b.id && (t.u === w.id || o.u === w.id))); }); save(); return tView(w); } },
  offerOk: { fn: (w, b) => {
    const t = trades().find(t => t.u === w.id && t.o.some(o => o.id === b.id)); if (!t) throw new Bad('对方已经拿走了，换不到');
    const o = t.o.find(o => o.id === b.id), p = db.users[o.u], mine = things(t.u, t.items), his = things(o.u, o.items);
    if (w.u.bag.length - mine.length + his.length > BAG_MAX) throw new Bad('仓库满了，请先卖掉一些东西'); if (p.bag.length - his.length + mine.length > BAG_MAX) throw new Bad('对方的仓库满了，现在换不到');
    w.u.bag = w.u.bag.filter(x => !mine.includes(x)).concat(his); p.bag = p.bag.filter(x => !his.includes(x)).concat(mine);
    [...mine, ...his].forEach(x => { x.id = crypto.randomBytes(6).toString('hex'); }); // new numbers, so that no old offer still points to them
    const br = ({ n, en, e, img, v }) => ({ n, en, e, img, v }); db.trade.log.unshift({ at: Date.now(), fresh: o.u, a: { u: w.id, n: w.u.name, x: mine.map(br) }, b: { u: o.u, n: p.name, x: his.map(br) } }); db.trade.log = db.trade.log.slice(0, 200);
    save(); return tView(w);
  } },
  rooms: { fn: w => roomsFor(w) },
  pkMine: { fn: w => ({ l: db.pk.rows.flatMap(x => ((db.pkl[x.id] || {}).l || []).filter(g => g.s.some(p => p.u === w.id)).map(({ id, ...g }) => ({ ...g, row: x.id, n: x.n, en: x.en, c: g.c || x.cost, s: g.s.map(({ u, name, ...p }) => ({ ...p, me: u === w.id || undefined, av: face(u, w.id), name: u === w.id ? name : mask(name) })) }))).sort((a, b) => b.at - a.at).slice(0, 50) }) },
  pkLog: { fn: (w, b) => ({ row: String(b.row || ''), l: ((db.pkl[Object.hasOwn(db.pkl, String(b.row)) ? b.row : ''] || {}).l || []).map(({ id, ...g }) => ({ ...g, s: g.s.map(({ u, name, ...p }) => ({ ...p, me: u === w.id || undefined, av: face(u, w.id), name: u === w.id ? name : mask(name) })) })) }) },
  joinRoom: { fn: (w, b) => {
    let r; const n = Math.floor(num(b.n));
    if (b.id) r = findRoom(b.id);
    else {
      const x = db.pk.rows.find(x => x.id === b.row); if (!x) throw new Bad('这个房间已经关了');
      const all = db.rooms.filter(q => q.st === 'wait' && q.row === x.id); r = all.find(q => q.in.some(p => p.id === w.id)) || all.find(q => q.inv.includes(w.id) && !q.in.some(p => p.s === n)) || all.find(q => openSeats(q) > 0 && !q.in.some(p => p.s === n));
      if (!r) r = { id: crypto.randomBytes(5).toString('hex'), row: x.id, kind: x.kind, name: x.n, en: x.en, cost: x.cost, size: x.size, top: x.top, low: x.low, base: x.base, so: x.so || undefined, prizes: copy(x.prizes), inv: [], in: [], st: 'wait', at: Date.now() };
    }
    if (r.in.some(p => p.id === w.id)) return { ...roomsFor(w), id: r.id };
    if (n < 1 || n > r.size) throw new Bad('请选一个号码');
    if (r.in.some(p => p.s === n)) throw new Bad('这个号码有人选了，请选别的');
    if (!r.inv.includes(w.id) && openSeats(r) < 1) throw new Bad('这个房间满了');
    if (w.u.pts < r.cost) throw new Bad(`积分不够，要 ${r.cost} 积分`);
    w.u.pts = r2(w.u.pts - r.cost); if (!db.rooms.includes(r)) db.rooms.push(r); r.in.push({ id: w.id, name: w.u.name, s: n }); if (r.in.length === r.size) playRoom(r);
    save(); return { ...roomsFor(w), id: r.id };
  } },
  spinPrize: { fn: (w, b) => {
    const r = db.rooms.find(x => x.id === b.id); if (!r || r.win !== w.id || !toPick(r)) throw new Bad('这里没有奖品可以转');
    { let q = rnd() * 100; const o = spinOdds(r.prizes); r.got = o.findIndex(v => (q -= v) < 0) + 1 || o.indexOf(Math.max(...o)) + 1; } const x = fresh(r)[r.got - 1], g = ((db.pkl[r.row] || {}).l || []).find(q => q.id === r.id); if (g) g.z = brief(x); w.u.bag.push({ id: crypto.randomBytes(6).toString('hex'), n: x.n, en: x.en, e: x.e, img: x.img, v: x.v }); rec(w.id, w.u, { w: x.v }); pkDay(w.u, 0, x.v); feed(w.u, { n: r.name, en: r.en, pk: 1 }, [x]);
    save(); return roomsFor(w);
  } },
  // ---- main and master
  users: { role: ['main', 'master'], fn: w => ({ users: Object.entries(db.users).filter(([, u]) => u.role !== 'main' && (w.u.role === 'main' || (u.role === 'user' && u.by === w.id))).map(([id, u]) => row(id, u)) }) },
  report: { role: ['main', 'master'], fn: (w, b) => {
    const ok = v => /^\d{4}-\d\d-\d\d$/.test(v || '') ? v : today(); let from = ok(b.from), to = ok(b.to); if (from > to) [from, to] = [to, from];
    const mine = x => w.u.role === 'main' || x.by === w.id, zero = () => ({ l: 0, p: 0, s: 0, w: 0, g: 0 }), sum = (a, x) => { for (const k of 'lpswg') a[k] = r2(a[k] + x[k]); return a; };
    const rows = new Map(), days = [], total = zero();
    for (const [id, u] of Object.entries(db.users)) if (u.role === 'user' && mine(u)) rows.set(id, { id, name: u.name, pts: u.pts, ...zero() });
    for (const d of Object.keys(db.days).filter(k => k >= from && k <= to).sort().reverse()) {
      const t = { d, ...zero(), c: 0 };
      for (const [id, x] of Object.entries(db.days[d])) if (mine(x)) {
        if (!rows.has(id)) rows.set(id, { id, name: x.n, gone: true, pts: 0, ...zero() });
        sum(rows.get(id), x); sum(t, x); sum(total, x); if (x.p) t.c++;
      }
      days.push(t);
    }
    const list = [...rows.values()].sort((a, z) => z.p - a.p || z.l - a.l), gv = new Map();
    for (const d of Object.keys(db.gv).filter(k => k >= from && k <= to)) for (const [k, x] of Object.entries(db.gv[d])) { // Main sees everyone who gave points, a master only what went to his own players
      const [by, own] = k.split('|'); if (w.u.role !== 'main' && own !== w.id) continue; const q = gv.get(by) || { id: by, name: by === MAIN ? 'Main' : (db.users[by] || {}).name || by, me: by === w.id || undefined, a: 0, t: 0 }; q.a = r2(q.a + x.a); q.t = r2(q.t + x.t); gv.set(by, q);
    }
    return { today: today(), from, to, rows: list, days, gave: [...gv.values()].sort((a, z) => z.a - a.a), total: { ...total, all: list.filter(x => !x.gone).length, c: list.filter(x => x.p).length, pts: r2(list.reduce((s, x) => s + x.pts, 0)) } };
  } },
  addUser: { role: ['main', 'master'], fn: async (w, b) => {
    const id = txt(b.id, 20).toLowerCase(), role = w.u.role === 'main' && b.role === 'master' ? 'master' : 'user';
    if (!/^[a-z0-9_]{3,20}$/.test(id) ) throw new Bad('用户名要 3 到 20 个英文字母或数字');
    passOk(b.pw);
    const salt = crypto.randomBytes(16).toString('hex'), h = await hash(b.pw, salt);
    if (id === MAIN || Object.hasOwn(db.users, id)) throw new Bad('这个用户名有人用了');
    const n = r2(num(b.pts, 1e5));
    db.users[id] = { name: txt(b.name, 20) || id, role, by: w.id, ok: true, salt, hash: h, pts: r2(START_PTS + n), bag: [], pity: {}, log: n ? [{ at: Date.now(), n, by: w.id }] : [] }; gave(w.id, id, db.users[id], n);
    save(); return {};
  } },
  points: { role: ['main', 'master'], fn: (w, b) => {
    const u = b.id === MAIN && w.id === MAIN ? w.u : target(w, b.id), n = r2(num(Math.abs(Number(b.n)), 1e5)) * (Number(b.n) < 0 ? -1 : 1);
    if (!n) throw new Bad('请填 0.01 到 100000 的积分');
    const real = r2(Math.max(-u.pts, n)); u.pts = r2(u.pts + real); u.given = r2((u.given || 0) + real); rec(b.id, u, { g: real }); gave(w.id, b.id, u, real);
    u.log = [{ at: Date.now(), n: real, by: w.id }, ...(u.log || [])].slice(0, 50); save(); return { pts: u.pts };
  } },
  toggleUser: { role: ['main', 'master'], fn: (w, b) => { const u = target(w, b.id); u.ok = !u.ok; if (!u.ok) endSessions(b.id); save(); return {}; } },
  set100: { role: ['main'], fn: (w, b) => { target(w, b.id).h100 = b.on === true; save(); return {}; } },
  clearAvatar: { role: ['main', 'master'], fn: (w, b) => { const u = target(w, b.id); if (u.av && u.av[0] === 'u') { dropPhoto(u); u.av = ''; u.avo = undefined; save(); } return {}; } },
  resetPw: { role: ['main', 'master'], fn: async (w, b) => { const u = target(w, b.id); u.hash = await hash(passOk(b.pw), u.salt); endSessions(b.id); save(); return {}; } },
  delUser: { role: ['main', 'master'], fn: (w, b) => { dropPhoto(target(w, b.id)); delete db.users[b.id]; endSessions(b.id); db.rooms.forEach(r => { if (r.st === 'wait') { r.in = r.in.filter(p => p.id !== b.id); r.inv = r.inv.filter(i => i !== b.id); } }); save(); return {}; } },
  // ---- main only: odds, prizes, PK, pictures
  saveBox: { role: ['main'], fn: (w, b) => {
    const x = b.box || {}, old = db.boxes.find(o => o.id === x.id);
    const pool = (Array.isArray(x.pool) ? x.pool : []).slice(0, 60).map(p => { const per = Math.floor(num(p.per, 1e5)); return { id: /^[a-f0-9]{8}$/.test(p.id) ? p.id : pid(), n: txt(p.n) || '奖品', en: txt(p.en), e: txt(p.e, 8) || '🎁', t: ['SP', 'A', 'B', 'C'].includes(p.t) ? p.t : 'C', w: num(p.w), sell: r2(num(p.sell)), bonus: r2(num(p.bonus)), ev: Math.floor(num(p.ev, 1e6)), tm: Math.max(1, Math.floor(num(p.tm, 1e6))), per, times: Math.max(1, Math.floor(num(p.times, 1e5))), img: imgId(p.img) }; });
    if (num(x.hi) && num(x.lo) >= num(x.hi)) throw new Bad('SP 隔几抽：后面的数字要比前面大'); if (num(x.ahi) && num(x.alo) >= num(x.ahi)) throw new Bad('A 隔几抽：后面的数字要比前面大');
    if (!pool.length) throw new Bad('最少要有一个奖品');
    if (pool.some(p => p.ev > 1 && p.tm > p.ev)) throw new Bad('“出几次”不能比“每几次”大');
    pool.forEach(p => { if (p.ev === 1) p.tm = 1; });
    if (!pool.some(p => p.w > 0 || p.ev > 0)) throw new Bad('最少要有一个奖品填机率%');
    if (new Set(pool.map(p => p.id)).size < pool.length) pool.forEach(p => { p.id = pid(); });
    const cost = r2(num(x.cost, 1e5)); if (!cost) throw new Bad('请填每抽要多少积分');
    const box = { id: old ? old.id : 'b' + crypto.randomBytes(5).toString('hex'), name: txt(x.name) || '新盲盒', desc: txt(x.desc, 80), nameEn: txt(x.nameEn), descEn: txt(x.descEn, 120), cat: ['高爆赏', '卡牌', '零食', '潮玩'].includes(x.cat) ? x.cat : '高爆赏', cost, lo: Math.floor(num(x.lo, 1e6)), hi: Math.floor(num(x.hi, 1e6)), alo: Math.floor(num(x.alo === undefined ? old ? old.alo : 50 : x.alo, 1e6)), ahi: Math.floor(num(x.ahi === undefined ? old ? old.ahi : 100 : x.ahi, 1e6)), pitySp: Math.floor(num(x.pitySp, 1e5)), pityA: Math.floor(num(x.pityA, 1e5)), img: imgId(x.img), bg: old ? old.bg : '#ffd23f', e: old ? old.e : '🎁', pool };
    // "every 1 draw, gives 1": the everyday prize, it takes all the chance that the others leave
    const apart = p => isSP(p) ? box.hi : p.t === 'A' && box.ahi, daily = pool.filter(p => p.ev === 1 && !apart(p)), rest = r4(100 - pool.filter(p => p.ev < 1 && !apart(p)).reduce((s, p) => s + p.w, 0));
    if (daily.length && rest <= 0) throw new Bad('其他奖品的机率已经 100%，“每抽 1 次出 1 次”的没有位子，请把别的改小');
    pool.forEach(p => { if (p.ev === 1 && !daily.includes(p) && !p.w) p.w = 1; }); daily.forEach(p => { p.w = r4(rest / daily.length); });
    if (old) db.boxes[db.boxes.indexOf(old)] = box; else db.boxes.push(box);
    save(); return { shop: shop(w.u) };
  } },
  addRoom: { role: ['main'], fn: (w, b) => {
    const from = db.pk.rows.find(x => x.id === b.prizes) || {}, cost = r2(num(b.cost, 1e5)), size = from.kind === 'rank' || isShare(from.kind) ? from.size : Math.floor(num(b.size)), inv = [...new Set((Array.isArray(b.inv) ? b.inv : []).map(String))].filter(i => Object.hasOwn(db.users, i));
    if (!cost) throw new Bad('请填每人要多少积分'); if (size < 2 || size > 4) throw new Bad('一个房间要 2 到 4 个人'); if (inv.length > size) throw new Bad('选的玩家比位子多');
    if (db.rooms.filter(r => r.st === 'wait').length >= 50) throw new Bad('等待中的房间太多了，先关掉一些');
    // a room made by Main is a duel of its own in PK settings: it stays, and a new table opens after every game
    if (db.pk.rows.length >= 40) throw new Bad('PK 对战最多 40 个，先到 PK 设置删掉一些');
    const x = keepDuel({ name: txt(b.name, 24) || 'PK 房间', kind: from.kind, top: from.top, low: from.low, base: from.base, cost, size, so: from.size === size && from.so || undefined, prizes: copy(from.prizes) }, from);
    if (inv.length) db.rooms.push({ id: crypto.randomBytes(5).toString('hex'), row: x.id, name: x.n, kind: x.kind, top: x.top, low: x.low, base: x.base, cost, size, so: x.so, prizes: copy(x.prizes), inv, in: [], st: 'wait', at: Date.now() });
    save(); return roomsFor(w);
  } },
  delRoom: { role: ['main'], fn: (w, b) => {
    const r = db.rooms.find(x => x.id === b.id); if (!r) return roomsFor(w);
    if (toPick(r)) throw new Bad('赢的人还没转奖品，不能删');
    if (r.st === 'wait') r.in.forEach(p => refund(r, p)); db.rooms = db.rooms.filter(x => x !== r); save(); return roomsFor(w);
  } },
  saveMusic: { role: ['main'], fn: (w, b) => { const ok = (k, old) => k === '' || TUNES.includes(k) ? k : old; db.music = { bg: ok(b.bg, db.music.bg), spin: ok(b.spin, db.music.spin), fest: !!b.fest }; save(); return { shop: shop(w.u) }; } },
  fest: { role: ['main'], fn: () => ({ fest: festAll() }) },
  saveFest: { role: ['main'], fn: (w, b) => {
    const mode = String(b.mode || ''), items = {};
    for (const x of Array.isArray(b.items) ? b.items : []) if (x && Object.hasOwn(FEST, x.k)) {
      const old = festItem(x.k), d = { ...((db.fest.items[x.k] || {}).d) };
      if (!FEST[x.k].md && /^\d{4}-\d\d-\d\d$/.test(x.date || '') && !isNaN(Date.parse(x.date))) d[x.date.slice(0, 4)] = x.date;
      items[x.k] = { on: !!x.on, b: Math.floor(num(x.b, 60)), a: Math.floor(num(x.a, 60)), zh: txt(x.zh, 40) || old.zh, en: txt(x.en, 40) || old.en, d };
    }
    db.fest = { mode: mode === 'off' || Object.hasOwn(FEST, mode) ? mode : 'auto', items: { ...db.fest.items, ...items } }; save(); return { shop: shop(w.u), fest: festAll() };
  } },
  delBox: { role: ['main'], fn: (w, b) => { db.boxes = db.boxes.filter(x => x.id !== b.id); delete db.pool[b.id]; save(); return { shop: shop(w.u) }; } },
  // words of one duel, typed by Main right in the room: name, note, cover; nothing else changes
  pkText: { role: ['main'], fn: (w, b) => {
    const x = db.pk.rows.find(x => x.id === b.id); if (!x) throw new Bad('这个房间已经关了');
    const en = b.lang === 'en', n = txt(b.n);
    if (en) { x.en = n; x.de = note(b.d, 200); x.cte = txt(b.ct, 40); } else { x.n = n || x.n; x.d = note(b.d, 120); x.ct = txt(b.ct, 24); }
    db.rooms.forEach(r => { if (r.row === x.id && r.st === 'wait') { r.name = x.n; r.en = x.en; } });
    save(); return roomsFor(w);
  } },
  savePk: { role: ['main'], fn: (w, b) => {
    const k = b.pk || {};
    const rows = (Array.isArray(k.rows) ? k.rows : []).slice(0, 40); if (rows.some(x => !num(x.cost))) throw new Bad('请填每人要多少积分');
    const prizes = l => (Array.isArray(l) ? l : []).slice(0, 20).map(x => ({ n: txt(x.n) || '奖品', en: txt(x.en), e: txt(x.e, 8) || '🎁', img: imgId(x.img), v: r2(num(x.v, 1e5)), w: num(x.w, 100), ...(['S', ...TIERS].includes(x.t) ? { t: x.t } : {}) }));
    if (rows.some(x => isShare(x.kind) && !prizes(x.prizes).length)) throw new Bad('平分的对战，最少放一个奖品');
    if (rows.some(x => isShare(x.kind) && x.kind !== 'lot' && canCome(prizes(x.prizes)) < seats(x.size) + (x.kind === 'luck' ? 1 : 0))) throw new Bad('每个奖品一场只出一次，奖品不够分，请多加几个');
    db.pk = { seeded: 1, rank1: 1, keep: 1, cost: r2(num(rows[0] && rows[0].cost, 1e5)) || db.pk.cost, prizes: [], n1: txt(k.n1, 20) || '1 号', n2: txt(k.n2, 20) || '2 号', en1: txt(k.en1, 20), en2: txt(k.en2, 20), img1: imgId(k.img1), img2: imgId(k.img2), rows: rows.map(r => ({ cost: r2(num(r.cost, 1e5)), kind: kindOf(r.kind), prizes: r.kind === 'rank' || r.kind === 'lot' ? ranked(prizes(r.prizes), r.kind === 'lot' ? 4 : seats(r.size)) : prizes(r.prizes).map(({ t, ...x }) => isShare(r.kind) ? { ...x, t: tagOf({ ...x, t }) } : x), id: /^[a-f0-9]{8}$/.test(r.id) ? r.id : crypto.randomBytes(4).toString('hex'), size: seats(r.size), top: isShare(r.kind) && num(r.top, 20) || undefined, low: isShare(r.kind) && num(r.low, 20) || undefined, base: r.kind === 'luck' && r2(num(r.base, 1e5)) || undefined, so: r.kind === 'share' ? undefined : seatOdds(r.so, seats(r.size)) || undefined, n: txt(r.n) || '对战', en: txt(r.en), e: txt(r.e, 8) || '🎲', img: imgId(r.img), ho: r.ho === true || undefined, hero: ['space', 'tiger'].includes(r.hero) ? r.hero : imgId(r.hero) || undefined, ct: txt(r.ct, 24), cte: txt(r.cte, 40), d: note(r.d, 120), de: note(r.de, 200), cp: ['t', 'm'].includes(r.cp) ? r.cp : 'b', bg: /^#[0-9a-f]{6}$/i.test(r.bg) ? r.bg : '#ffd23f' })) };
    closeStale();
    save(); return { shop: shop(w.u) };
  } },
  avatars: { fn: () => ({ l: db.avs }) },
  setAvatar: { fn: (w, b) => {
    let av = ''; const p = String(b.p || ''), was = w.u.av;
    if (b.data) av = 'u' + jpg(b.data, 150e3); else if (/^p\d{1,2}$/.test(p) || p[0] === 's' && db.avs.includes(p.slice(1))) av = p; else if (p) throw new Bad('这张图片不能用，请换一张');
    if (was !== av) dropPhoto(w.u); w.u.av = av; w.u.avo = !!b.data || undefined; save(); return { me: me(w.id, w.u) };
  } },
  saveAvatars: { role: ['main'], fn: (w, b) => { const l = [...new Set((Array.isArray(b.l) ? b.l : []).map(String))]; if (l.length > 40 || !l.every(i => /^[0-9a-f]{24}$/.test(i) && fs.existsSync(path.join(IMG, i + '.jpg')))) throw new Bad('这张图片不能用，请换一张'); db.avs = l; save(); return { l }; } },
  // see-through pictures for the figures of PK
  uploadPng: { role: ['main'], fn: (w, b) => {
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(b.data || ''), buf = m && Buffer.from(m[1], 'base64'); if (!buf || buf.length > 700e3 || buf.readUInt32BE(0) !== 0x89504e47) throw new Bad('这张图片不能用，请换一张');
    const id = crypto.randomBytes(12).toString('hex'); fs.writeFileSync(path.join(IMG, id + '.png'), buf); return { id };
  } },
  upload: { role: ['main'], fn: (w, b) => {
return { id: jpg(b.data, 600e3) };
  } }
};

function session(req) {
  const m = /(?:^|;\s*)sid=([a-f0-9]{48})/.exec(req.headers.cookie || ''); if (!m) return null;
  const key = sha(m[1]), s = db.sessions[key]; if (!s || s.exp < Date.now()) return null;
  if (s.id === MAIN && s.mp !== sha(MAIN_PASS)) return null; // changing MAIN_PASSWORD signs everyone out of main
  const u = Object.hasOwn(db.users, s.id) && db.users[s.id]; return u && u.ok ? { id: s.id, u, key } : null;
}
const body = req => new Promise((ok, no) => { let n = 0; const c = []; req.on('data', d => { n += d.length; if (n > 1e6) { no(new Bad('太大了', 413)); req.destroy(); } else c.push(d); }); req.on('end', () => { try { ok(JSON.parse(Buffer.concat(c).toString() || '{}') || {}); } catch (e) { no(new Bad('资料不对')); } }); req.on('error', no); });
const PAGE = { '/': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/hero.js': ['hero.js', 'text/javascript; charset=utf-8'], '/music.js': ['music.js', 'text/javascript; charset=utf-8'], '/lang.js': ['lang.js', 'text/javascript; charset=utf-8'], '/style.css': ['style.css', 'text/css; charset=utf-8'], '/icon.png': ['icon.png', 'image/png'] };
const MANIFEST = JSON.stringify({ name: 'Luxora', short_name: 'Luxora', id: '/', start_url: '/?app=3', display: 'standalone', background_color: '#0c0a14', theme_color: '#0c0a14', icons: ['any', 'maskable'].map(purpose => ({ src: '/icon.png?v=3', sizes: '512x512', type: 'image/png', purpose })) });

// one copy of all data per day, the last 7 are kept
const BAK = path.join(DIR, 'backup'), backups = () => { try { return fs.readdirSync(BAK).filter(f => /^data-\d{4}-\d\d-\d\d\.json$/.test(f)).sort(); } catch (e) { return []; } };
function backup() { try { const f = path.join(BAK, `data-${today()}.json`); fs.mkdirSync(BAK, { recursive: true }); if (fs.existsSync(f) || !Object.keys(db.users).length) return; fs.writeFileSync(f + '.tmp', JSON.stringify(db)); fs.renameSync(f + '.tmp', f); backups().slice(0, -7).forEach(x => fs.unlinkSync(path.join(BAK, x))); } catch (e) { console.error('backup failed', e.message); } }
backup(); setInterval(backup, 30 * 60e3).unref();
// the browser runs only the scripts of this site: the files, and the ones written in index.html (known by their fingerprint)
const INLINE = [...fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
const CSP = `default-src 'self'; script-src 'self' ${INLINE}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`;
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'same-origin'); res.setHeader('Content-Security-Policy', CSP); res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()'); res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (req.headers['x-forwarded-proto'] === 'https') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  const url = req.url.split('?')[0];
  const json = (c, o) => { // longer answers go out packed, a full storage is some ten times smaller that way
    const t = Buffer.from(JSON.stringify(o)), h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding' }; if (t.length < 1500 || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) { res.writeHead(c, h); return res.end(t); }
    zlib.gzip(t, { level: 4 }, (e, z) => { if (res.destroyed) return; res.writeHead(c, e ? h : { ...h, 'Content-Encoding': 'gzip' }); res.end(e ? t : z); });
  };
  try {
    if (url.startsWith('/api/')) {
      const name = url.slice(5), a = Object.hasOwn(API, name) && API[name];
      if (!a) throw new Bad('没有这个功能', 404);
      if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) throw new Bad('不支持', 405);
      if (req.headers['sec-fetch-site'] === 'cross-site') throw new Bad('不支持', 403); // other websites cannot press buttons here
      const w = session(req); if (over('req|' + ipOf(req), +process.env.IP_RATE || 3000, 60e3) || (w && over('usr|' + w.id, +process.env.USER_RATE || 600, 60e3))) throw new Bad('按太快了，请等一分钟', 429);
      const b = await body(req);
      if (!a.any && !w) throw new Bad('请先登录', 401);
      if (a.role && !a.role.includes(w.u.role)) throw new Bad('你没有权限', 403);
      const out = await a.fn(w, b, req, res), has = String(req.headers['x-bag'] || ''); if (has && out && out.me && out.me.bag) { const k = bagSign(out.me.bag); if (has.split(',').includes(k)) { delete out.me.bag; out.me.bs = k; } }
      return json(200, out);
    }
    if (url === '/manifest.json') { res.writeHead(200, { 'Content-Type': 'application/manifest+json' }); return res.end(MANIFEST); }
    const im = /^\/img\/([a-f0-9]{24})$/.exec(url);
    const png = im && path.join(IMG, im[1] + '.png'), f = im ? fs.existsSync(png) ? [png, 'image/png'] : [path.join(IMG, im[1] + '.jpg'), 'image/jpeg'] : PAGE[url] && [path.join(__dirname, PAGE[url][0]), PAGE[url][1]];
    if (!f || !fs.existsSync(f[0])) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': f[1], 'Cache-Control': im ? 'public, max-age=31536000, immutable' : 'no-cache' });
    fs.createReadStream(f[0]).pipe(res);
  } catch (e) {
    if (!(e instanceof Bad)) console.error(e);
    if (!res.headersSent) json(e instanceof Bad ? e.code : 500, { error: e instanceof Bad ? e.message : '服务器出错，请再试一次' });
  }
});
server.requestTimeout = 30e3; server.headersTimeout = 15e3; server.keepAliveTimeout = 65e3; server.maxRequestsPerSocket = 0;
server.listen(PORT, '0.0.0.0', () => { console.log('Luxora on ' + PORT + ', data in ' + DIR); if (!MAIN_PASS) console.log('Set MAIN_PASSWORD to sign in as main'); });
