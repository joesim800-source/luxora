// Luxora client. Draws, points, accounts and settings are all decided by the server.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt(0) + ';');
const num = v => Math.max(0, Number(String(v ?? '').replace(/[,，。]/g, '.')) || 0);
const fmt = n => String(Math.round((Number(n) || 0) * 1000) / 1000);
const CATS = ['高爆赏', '卡牌', '交易', '潮玩'], catName = c => c === '卡牌' ? 'PK' : c;
const RANK = { SP: 3, A: 2, B: 1, C: 0 };
let ME = null, SHOP = { boxes: [], pk: null }, CAT = '高爆赏', auto = 0, busy = false, editing = false, openId = '';

// short sign of what is in my storage, the same as on the server; `next` is what the storage should be afterwards. When one of them is right, the server need not send it all again
const BSIG = new WeakMap(), bagSign = l => { if (!BSIG.has(l)) BSIG.set(l, (() => { let h = 7; for (const b of l) { const k = b.id + (b.safe ? '+' : '-') + b.v + (b.t || ''); for (let i = 0; i < k.length; i++) h = Math.imul(h, 31) + k.charCodeAt(i) | 0; } return l.length + '.' + (h >>> 0).toString(36); })()); return BSIG.get(l); };
async function api(name, body, wait, next) {
  const bags = [ME && ME.bag, next].filter(Boolean); let r, j = {}; const stop = wait && window.AbortController ? new AbortController() : null, t = stop && setTimeout(() => stop.abort(), wait);
  try { r = await fetch('/api/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(bags.length ? { 'X-Bag': bags.map(bagSign).join() } : {}) }, body: JSON.stringify(body || {}), ...(stop ? { signal: stop.signal } : {}) }); j = await r.json().catch(e => { if (e.name === 'SyntaxError') return {}; throw e; }); }
  catch (e) { throw Object.assign(new Error('连不上服务器，请检查网络再试'), { away: true, net: true }); } finally { clearTimeout(t); }
  if (!r.ok) throw Object.assign(new Error(j.error || '网站正在更新，请等一下再试'), { code: r.status, away: !j.error });
  if (j.me && !j.me.bag && j.me.bs) j.me.bag = bags.find(l => bagSign(l) === j.me.bs);
  return j;
}
// a draw goes on by itself when the site is away for a moment (it restarts at every update) or an answer does not come; the number keeps the same draw from being paid twice
async function drawApi(box, n) {
  const rid = Array.from(crypto.getRandomValues(new Uint8Array(8)), v => v.toString(16).padStart(2, '0')).join(''), slow = setTimeout(() => tip('网络有点慢，等一下会自动继续'), 4500);
  // no answer after a moment: ask again beside it, a few times; the first answer counts
  const ask = () => new Promise((ok, no) => {
    let open = 0; const go = () => { open++; api('draw', { box, n, rid, lite: 1 }, 8000).then(j => { more.forEach(clearTimeout); ok(j); }, e => { if (--open && e.away) return; more.forEach(clearTimeout); no(e); }); };
    const more = [1500, 3300, 5500].map(t => setTimeout(go, t)); go();
  });
  try {
    for (let t = Date.now(), k = 0; ; k++) {
      try {
        const j = await ask();
        if (j.add) j.me.bag = ME && ME.bag.length + j.add.length === j.cnt ? ME.bag.concat(j.add) : (await api('me', {}, 10000)).me.bag;
        return j;
      } catch (e) { if (!e.away || Date.now() - t > 90000) throw e; if (k === 1 && !e.net) tip('网站正在更新，等一下会自动继续'); await new Promise(r => setTimeout(r, k ? 1500 : 500)); }
    }
  } finally { clearTimeout(slow); }
}
function say(msg) {
  const old = $('sayBox'); if (old) old.remove();
  const o = document.createElement('div'); o.id = 'sayBox';
  o.innerHTML = '<div role="alertdialog"><p></p><button class="btn">知道了</button></div>';
  o.querySelector('p').textContent = msg; o.querySelector('button').onclick = () => o.remove();
  document.body.appendChild(o);
}
function fail(e) { if (e.code === 401 && ME) { ME = null; paint(); askLogin(e.message); } else say(e.message); }
const boxOf = id => SHOP.boxes.find(b => b.id === id);
const pic = (x, h) => x.img ? `<img src="/img/${esc(x.img)}" alt="" style="width:100%;height:${h}px;object-fit:contain">` : `<span class="te">${esc(x.e || '🎁')}</span>`;
// leaving a PK screen stops its animation at once; `run` marks which animation is current
let run = 0, backOn = false;
const stopSpin = () => { if (spinning) { run++; spinning = false; __snd.stop(); } };
// storage and account are pages of the bottom bar: the bar stays in view under them
const navAt = k => { for (const [b, n] of [['homeBtn', ''], ['bagBtn', 'bag'], ['accBtn', 'acc']]) $(b).classList.toggle('on', n === k); $('ov').style.bottom = k ? `calc(${document.querySelector('nav.bar').offsetHeight}px + var(--cut,0px))` : ''; };
// The page uses the whole screen (viewport-fit=cover) and keeps clear of the clock and the home line by itself: --sat is the space at the top.
// Should an iPhone app get the whole height without telling how much the clock covers, the same space is kept free at the top and at the bottom, so nothing can hide.
function fitScreen() {
  const t = document.activeElement; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return; let lost = 0;
  if (navigator.standalone && innerHeight > innerWidth) {
    const p = document.createElement('div'); p.style.cssText = 'position:fixed;top:0;bottom:0;left:0;width:0;visibility:hidden;padding-top:env(safe-area-inset-top)'; document.body.appendChild(p);
    const full = p.offsetHeight, top = parseFloat(getComputedStyle(p).paddingTop) || 0; p.remove(); const tall = Math.max(screen.height, screen.width);
    if (!top && full > tall - 15) lost = tall > 850 ? 62 : tall > 780 ? 50 : 20;
  }
  const s = document.documentElement.style; if (lost) { s.setProperty('--sat', lost + 'px'); s.setProperty('--cut', lost + 'px'); } else { s.removeProperty('--sat'); s.removeProperty('--cut'); }
}
fitScreen(); for (const e of ['resize', 'pageshow', 'orientationchange']) addEventListener(e, () => { fitScreen(); setTimeout(fitScreen, 400); });
document.addEventListener('visibilitychange', () => setTimeout(fitScreen, 300)); document.addEventListener('focusout', () => setTimeout(fitScreen, 400)); document.addEventListener('click', () => setTimeout(fitScreen, 50));
let again = null; // draws the open page once more after an update
const show = (html, full) => { again = null; $('modal').onscroll = null; $('modal').classList.remove('mine'); stopSpin(); navAt(''); if (!backOn) { backOn = true; try { history.pushState(1, ''); } catch (e) {} } $('modal').innerHTML = html; $('ov').classList.toggle('full', !!full); $('ov').classList.add('show'); $('modal').scrollTop = 0; };
const hide = () => { fromAcc = false; wording = false; dayRun++; stopSpin(); navAt(''); editing = false; arm = false; openId = ''; openRm = ''; auto = 0; $('ov').classList.remove('show'); };
// the phone's back button closes the open screen instead of leaving the game
addEventListener('popstate', () => { backOn = false; if ($('ov').classList.contains('show')) hide(); });
$('ov').onclick = e => { if (e.target.id === 'ov' && !editing) hide(); };

// ---------- festivals
const svg = (b, v = '0 0 48 48') => `<svg viewBox="${v}">${b}</svg>`;
const ART = {
  ketupat: svg('<path d="M24 3v7M20 38l-5 8M28 38l5 8" stroke="#2f7d32" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M24 8l16 15-16 16L8 23z" fill="#7cb342" stroke="#2f6b1f" stroke-width="2"/><path d="M18.700 13l16 15.500M13.300 18l16 15.700M29.300 13l-16 15.500M34.700 18l-16 15.700" stroke="#f4e04d" stroke-width="3"/>'),
  zongzi: svg('<path d="M24 5L43 39Q24 46 5 39z" fill="#4f8f2f" stroke="#2a5a17" stroke-width="2" stroke-linejoin="round"/><path d="M24 5L18 42M24 5l10 36" stroke="#2f6b1f" stroke-width="2"/><path d="M12.500 27q11 5 23 0M15.500 21q8 4 17 0" stroke="#e53935" stroke-width="2.500" fill="none"/>'),
  tangyuan: svg('<path d="M4 23h40q-1 19-20 19T4 23z" fill="#d32f2f" stroke="#7f1010" stroke-width="2"/><ellipse cx="24" cy="23" rx="20" ry="8" fill="#ffe7b8" stroke="#7f1010" stroke-width="2"/><circle cx="16" cy="20" r="6" fill="#fff" stroke="#c9b48a"/><circle cx="31" cy="20" r="6" fill="#ff9fb6" stroke="#c46a80"/><circle cx="24" cy="24" r="6" fill="#fff" stroke="#c9b48a"/>'),
  lotus: svg('<g stroke="#b04a78" stroke-width="1.500"><path d="M24 40Q2 38 4 20q14 2 20 20z" fill="#f7a8c8"/><path d="M24 40Q46 38 44 20q-14 2-20 20z" fill="#f7a8c8"/><path d="M24 40Q8 30 13 12q12 8 11 28z" fill="#fbc7dc"/><path d="M24 40Q40 30 35 12 23 20 24 40z" fill="#fbc7dc"/><path d="M24 40Q14 22 24 6q10 16 0 34z" fill="#ffe3ee"/></g>')
};
const FX = {
  xmas: { n: '圣诞节', i: ['❄️', '🎄', '❄️', '🎁', '⭐', '❄️'], bg: '#a3142b,#0d4a2a 62%,#06230f' }, ny: { n: '新年', i: ['🎉', '✨', '🎆', '🎊', '⭐'], bg: '#2b3a8f,#141a4a 60%,#080a20' },
  cny: { n: '农历新年', i: ['🧧', '🏮', '🍊', '🌸', '🎆'], bg: '#d3202f,#8a0d18 60%,#3d0308' }, raya: { n: '马来新年（开斋节）', i: [ART.ketupat, '🌙', '✨', ART.ketupat, '⭐'], bg: '#0f8a5a,#075238 60%,#03261a' },
  wesak: { n: '卫塞节', i: [ART.lotus, '🕯️', '✨', ART.lotus], bg: '#c98a1c,#7a4a0c 60%,#331d04' }, duanwu: { n: '端午节（粽子）', i: [ART.zongzi, '🐉', ART.zongzi, '🍃'], bg: '#2f8a4a,#14512a 60%,#062411' },
  deepa: { n: '印度新年（屠妖节）', i: ['🪔', '✨', '🌸', '🎆', '🪔'], bg: '#a8217f,#5a1257 60%,#230525' }, dongzhi: { n: '冬至（汤圆）', i: [ART.tangyuan, '❄️', ART.tangyuan, '✨'], bg: '#b5474f,#5c2334 60%,#250b16' }
};
let festOn = '';
function paintFest(test) {
  const f = test || SHOP.fest, key = f ? JSON.stringify(f) : ''; if (key === festOn) return; festOn = key; window.__fest = f ? f.k : '';
  const x = f && FX[f.k], bar = $('fbar'); bar.hidden = !x; $('fall').innerHTML = '';
  if (!x) return;
  bar.style.background = `linear-gradient(90deg,${x.bg.replace(/ \d+%/g, '')})`; bar.innerHTML = `<b data-raw>${esc(LANG === 'en' ? f.en : f.zh)}</b>`;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) $('fall').innerHTML = Array.from({ length: 8 }, (_, q) => `<i style="left:${(q * 12.5 + Math.random() * 6).toFixed(1)}%;font-size:${16 + Math.round(Math.random() * 12)}px;animation-duration:${(9 + Math.random() * 8).toFixed(1)}s;animation-delay:-${(Math.random() * 16).toFixed(1)}s"><b class="fdot"></b></i>`).join('');
}
async function openFest() {
  let c; try { c = (await api('fest')).fest; } catch (e) { return fail(e); }
  editing = true;
  show(`<h2>节日气氛</h2><div class="d">到了节日前几天，画面会自动换上节日的装饰，过了就自动收起来。</div>
    <label class="f">现在要怎样<select id="feM"><option value="auto">自动，跟日期</option><option value="off">全部关掉</option>${c.items.map(x => `<option value="${x.k}">一直开：${FX[x.k].n}</option>`).join('')}</select></label>
    ${c.items.map(x => `<div class="pr" data-f="${x.k}"><label class="fh"><input type="checkbox" data-k="on" ${x.on ? 'checked' : ''}><i>${FX[x.k].i[0]}</i><b>${FX[x.k].n}</b></label>
      <label class="f">日期${x.fixed ? '（每年一样）' : ''}<input type="date" data-k="date" value="${x.date}" ${x.fixed ? 'disabled' : ''}></label>
      <div class="h"><label>提早 <input data-k="b" inputmode="numeric" value="${x.b}"> 天出现</label><label>过后 <input data-k="a" inputmode="numeric" value="${x.a}"> 天收起</label></div>
      <label class="f">祝福语（中文）<input data-k="zh" maxlength="40" value="${esc(x.zh)}"></label><label class="f">祝福语（英文）<input data-k="en" maxlength="40" value="${esc(x.en)}"></label><button class="btn alt" data-try>试看 10 秒</button></div>`).join('')}
    <div class="row pdR"><button class="btn alt" id="feX">返回</button><button class="btn" id="feOk">保存</button></div>`, true);
  $('feM').value = c.mode; $('feX').onclick = openPanel;
  const read = el => { const v = k => el.querySelector(`[data-k=${k}]`); return { k: el.dataset.f, on: v('on').checked, date: v('date').value, b: num(v('b').value), a: num(v('a').value), zh: v('zh').value, en: v('en').value }; };
  const all = [...document.querySelectorAll('[data-f]')];
  all.forEach(el => { el.querySelector('[data-try]').onclick = () => { const x = read(el), m = $('ov'); paintFest(x); m.classList.remove('show'); scrollTo(0, 0); setTimeout(() => { paintFest(); if ($('feM')) m.classList.add('show'); }, 10000); }; });
  $('feOk').onclick = async () => { try { apply(await api('saveFest', { mode: $('feM').value, items: all.map(read) })); openPanel(); say('保存好了。'); } catch (e) { fail(e); } };
}
function apply(j) {
  if ('me' in j) ME = j.me; // first, what is drawn below depends on it
  if (j.shop) { SHOP = j.shop; window.__music = SHOP.music; paintFest(); renderGrid(); if (!busy) paintBox(); }
  if ('me' in j) {
    if (ME) {
      const key = 'luxora-given-' + ME.id; let old = null;
      try { old = localStorage.getItem(key); localStorage.setItem(key, ME.given); } catch (e) {}
      const d = old === null ? 0 : Math.round((ME.given - Number(old)) * 100) / 100;
      if (d) say(d > 0 ? `收到 ${d} 积分，现在有 ${fmt(ME.pts)} 积分。` : `管理员扣了 ${-d} 积分，现在有 ${fmt(ME.pts)} 积分。`);
    }
  }
  paint(); renderTabs();
}
function paint() {
  $('adminBtn').hidden = !(ME && ME.role !== 'user');
  $('adminBtn').textContent = ME && ME.role === 'master' ? 'Master' : '后台';
  $('dayDot').hidden = !!(ME && ME.daily);
}

// ---------- login
function askLogin(msg) {
  editing = true;
  show(`<div class="li"><h2>登录</h2>${flags()}</div><div class="d">${esc(msg || '请输入用户名和密码。没有户口，请找管理员开。')}</div>
    <form id="lf"><label class="f">用户名<input id="lid" autocomplete="username" autocapitalize="off" autocorrect="off"></label>
    <label class="f">密码<input id="lpw" type="password" autocomplete="current-password"></label>
    <div class="res" id="lerr"></div><div class="row"><button class="btn alt" type="button" id="lx">先看看</button><button class="btn" id="lgo">登录</button></div></form>`);
  $('lx').onclick = hide;
  $('lf').onsubmit = async e => {
    e.preventDefault(); $('lgo').disabled = true;
    try { const j = await api('login', { id: $('lid').value, pw: $('lpw').value }); hide(); apply(j); loadRooms().catch(() => {}); }
    catch (x) { $('lerr').textContent = x.message; $('lgo').disabled = false; }
  };
}

// ---------- shop
const ICON = {
  '高爆赏': '<path d="M12 3c1 4 5.500 5.500 5.500 10.500a5.500 5.500 0 0 1-11 0c0-2 1-3.500 2-4.500.5 1.500 1.500 2.500 2.500 2.500 0-3-1-5.500 1-8.500z"/>', '卡牌': '<path d="M5 4l11 11M19 4L8 15M14 17l3-3M10 17l-3-3M17 17l3 3M7 17l-3 3"/>',
  '交易': '<path d="M4 8.500h15M15 4.500l4 4-4 4M20 15.500H5M9 11.500l-4 4 4 4"/>', '潮玩': '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>'
};
// a round picture with the first letter of a name; the colour goes by the name
const HUE = ['#5b3b8c', '#b3402f', '#1f6f64', '#9a6a12', '#2e5aa8', '#8c2f63'], hue = n => HUE[[...String(n)].reduce((a, c) => a + c.codePointAt(0), 0) % HUE.length], first = n => esc([...String(n || '?')][0].toUpperCase());
function renderWins() {
  const l = SHOP.wins || [], box = $('wins'), last = SHOP.last || [], k = JSON.stringify([l[0] && l[0].at, l.length, last]); box.hidden = !(l.length || last.length) || CAT === '卡牌' || CAT === '交易'; if (box.hidden) return;
  const h = `${l.length ? `<h3>恭喜中 SP</h3><div>${l.map(x => `<div class="wn"><i class="pl" style="font-style:normal;background:${hue(x.who)}" data-raw>${first(x.who)}</i><div><b data-raw>${esc(x.who)}</b><span><em>SP</em>${fmt(x.v)} 积分</span></div>${x.img ? `<img src="/img/${esc(x.img)}" alt="">` : `<span class="te">${esc(x.e || '🎁')}</span>`}</div>`).join('')}</div>` : ''}<button id="allGot"><b>全部玩家中的 SP</b><span>${last.map(x => x.img ? `<img src="/img/${esc(x.img)}" alt="">` : `<i>${esc(x.e || '🎁')}</i>`).join('')}</span><em>看全部 ›</em></button>`;
  if (box.dataset.k !== k) { box.dataset.k = k; box.innerHTML = h; $('allGot').onclick = openFeed; }
}
// everything all players got, together on one page that anyone can open
const ago = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? '刚刚' : m < 60 ? `${m} 分钟前` : m < 1440 ? `${Math.floor(m / 60)} 小时前` : `${Math.floor(m / 1440)} 天前`; };
let feedKey = '';
const feedRow = f => `<div class="fd"><div class="fh"><i class="pl" style="background:${hue(f.who)}" data-raw>${first(f.who)}</i><div><b data-raw>${esc(f.who)}</b><span>${f.pk ? '<em>PK</em>' : ''}${f.n ? `<span data-raw>${esc(nm(f))}</span>` : ''}</span></div><time>${ago(f.at)}</time></div><div class="fi">${[...f.items].sort((a, b) => (b.t === 'SP') - (a.t === 'SP') || b.v - a.v).map(x => `<div class="${x.t === 'SP' ? 'sp' : ''}">${x.t ? `<em>${esc(x.t)}</em>` : ''}${x.img ? `<img src="/img/${esc(x.img)}" alt="" loading="lazy">` : `<span class="te">${esc(x.e || '🎁')}</span>`}<b data-raw>${esc(nm(x))}</b><small>${fmt(x.v)} 积分</small></div>`).join('')}</div></div>`;
async function loadFeed() {
  const { feed } = await api('feed'), box = $('feedL'); if (!box) return;
  const k = feed.length + (feed[0] ? feed[0].id : '') + Math.floor(Date.now() / 60000); if (k === feedKey) return; feedKey = k;
  box.innerHTML = feed.map(feedRow).join('') || '<div class="res">还没有人中 SP</div>';
}
function openFeed() {
  feedKey = '';
  show(`<h2>全部玩家中的 SP</h2><div class="d">谁中了 SP 都在这里，大家都看得到。</div><div id="feedL"></div><div class="row pdR"><button class="btn alt" id="bclose">关闭</button></div>`, true);
  $('bclose').onclick = hide; loadFeed().catch(fail);
}
setInterval(() => { if ($('feedL') && $('ov').classList.contains('show') && !document.hidden) loadFeed().catch(() => {}); }, 5000);
// who sits where: name and chosen number, free numbers dashed
const seatRow = (size, seats, hot) => `<div class="sl ${hot ? 'hot' : ''}">${Array.from({ length: size }, (_, i) => { const s = (seats || []).find(q => q.s === i + 1); return s ? `<span class="on ${s.me ? 'me' : ''}"><i style="background:${hue(s.name)}">${s.av ? `<span class="fcI avI">${avPic(s.av)}</span>` : `<span data-raw>${first(s.name)}</span>`}<em>${i + 1}</em></i><b data-raw>${esc(s.name)}</b></span>` : `<span><i>${i + 1}</i>空位</span>`; }).join('')}</div>`;
// my own PK: today at a glance, and every game I played
const signed = v => (v > 0 ? '+' : '') + fmt(v);
const pkBar = () => { const d = ME && ME.pkd || { n: 0, g: 0 }; return `<button id="pkMe"><svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="4" fill="#c5102c"/><path d="M8 9h8M8 14h5" stroke="#ffd977" stroke-width="2.200" stroke-linecap="round"/></svg><b>对战记录</b><span>今天玩 ${d.n} 次</span><span>输赢 ${signed(d.g)} 积分</span><i>›</i></button>`; };
async function openMine() {
  if (!ME) return askLogin(); let l; try { l = (await api('pkMine')).l; } catch (e) { return fail(e); } const d = ME.pkd || { n: 0, g: 0 };
  const gain = g => { const m = g.s.find(s => s.me), z = m.z || (m.win && g.z); if (m.l) return +(m.l.reduce((a, x) => a + x.v, m.add || 0) - g.c).toFixed(2); return +((z ? z.v : m.win ? g.pot || 0 : 0) - g.c).toFixed(2); };
  show(`${pageTop('对战记录')}<div class="hn"><div><strong>${d.n}</strong><span>今天玩几次</span></div><div><strong>${signed(d.g)}</strong><span>今天输赢积分</span></div></div><div class="rmL">${l.map(g => { const v = gain(g), t = g.s.find(s => s.win), z = g.s.find(s => s.me).z || g.z; return `<div class="rlg"><div class="rlH"><b data-raw>${esc(nm(g))}</b><b class="${v >= 0 ? 'up' : 'dn'}">${signed(v)} 积分</b></div><div class="rlH"><time>第 ${g.k} 轮</time><time>${ago(g.at)}</time></div><div class="rlS">${[...g.s].sort((a, b) => a.s - b.s).map(s => `<span class="${s.win ? 'w' : ''}"><i class="pl avI" style="background:${hue(s.name)}" data-raw>${s.av && avPic(s.av) || first(s.name)}</i><em data-raw>${s.s}</em><b data-raw>${esc(s.name)}</b>${s.win ? ' 🏆' : ''}</span>`).join('')}</div>${z ? `<div class="rlZ">${pic2(z)}<span data-raw>${esc(nm(z))}</span><b>${fmt(z.v)} 积分</b></div>` : ''}</div>`; }).join('') || '<div class="sub">还没有对战记录</div>'}</div>`, true); again = openMine; $('pgX').onclick = goBack;
}
// (same rules as the server) how many prizes the winner and each other player get: what Main typed, or worked out from how many kinds there are
// chance that each prize comes out in a game that hands out T different prizes, one after another by their chances (Main's back office only)
function onceOdds(o, T) {
  const live = o.filter(v => v > 0); if (T >= live.length) return o.map(v => v > 0 ? 1 : 0);
  const lo = Math.log(1e-4 / Math.max(...live)), hi = Math.log(40 / Math.min(...live)), N = 600, h = (hi - lo) / N, out = o.map(() => 0);
  for (let s = 0; s <= N; s++) { const t = Math.exp(lo + s * h); o.forEach((v, i) => { if (!(v > 0)) return; const d = Array(T).fill(0); d[0] = 1; o.forEach((u, j) => { if (j === i || !(u > 0)) return; const q = Math.exp(-u * t); for (let c = T - 1; c >= 0; c--) d[c] = d[c] * q + (c ? d[c - 1] * (1 - q) : 0); }); out[i] += d.reduce((x, y) => x + y, 0) * v * Math.exp(-v * t) * t * h; }); }
  return out.map(v => Math.min(1, v));
}
// which of the prizes v (still free) to add so that their points reach `gap` with as little over it as possible; [] = nothing needed, all of them when even that is too little
function fillUp(v, gap) {
  if (gap <= 0) return []; let best = Infinity, pick = null; const seen = new Map([[0, null]]); // sum in cents → how it was made
  const need = Math.round(gap * 100), list = p => { const o = []; for (; p; p = p.from) o.push(p.i); return o; };
  v.forEach((x, i) => { const c = Math.round(x * 100); if (c <= 0) return; for (const [t, from] of [...seen]) { const n = t + c, how = { i, from }; if (n >= need) { if (n < best) { best = n; pick = how; } } else if (!seen.has(n)) seen.set(n, how); } });
  return pick ? list(pick) : v.map((x, i) => i).filter(i => v[i] > 0);
}
// what is added to the winner on average (per prize, and what stays missing when the list is too small): plays the same hand-out many times (fixed random row, so the number stays still)
function topUp(o, v, top, low, k, base) {
  let z = 7; const rnd = () => { z = (z + 0x6D2B79F5) | 0; let t = Math.imul(z ^ (z >>> 15), 1 | z); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const N = 1500, live = o.map((w, i) => i).filter(i => o[i] > 0), T = Math.min(top + low * (k - 1), live.length), ext = o.map(() => 0); let miss = 0;
  for (let n = 0; n < N; n++) {
    const all = live.map(i => [-Math.log(1 - rnd()) / o[i], i]).sort((x, y) => x[0] - y[0]).map(x => x[1]), d = all.slice(0, T), free = all.slice(T); let win = 0, most = 0;
    for (let q = 0; ; q++) {
      if (q > 400) d.sort((x, y) => v[y] - v[x]); else for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
      win = 0; const s = Array(k - 1).fill(0); d.forEach((x, i) => { if (i < top) win += v[x]; else s[(i - top) % (k - 1)] += v[x]; }); most = Math.max(...s); if (q > 400 || most <= win) break;
    }
    const gap = Math.max(base, most) - win; let got = 0; fillUp(free.map(i => v[i]), gap).forEach(q => { ext[free[q]]++; got += v[free[q]]; }); miss += Math.max(0, gap - got);
  }
  return { ext: ext.map(x => x / N), miss: miss / N };
}
// how many prizes each player gets. A prize goes out once per game at most, so counts that need more prizes than there are (n) fall back to automatic: about half of the list goes out
const gives = (r, n, k) => {
  const w = v => Math.min(20, Math.floor(num(v)) || 0), T = Math.min(Math.max(n, k), Math.max(k + 1, Math.floor(n / 2)));
  if (r.kind === 'share') { const e = w(r.low); return e && e * k <= n ? [e, e] : Array(2).fill(Math.max(1, Math.floor(T / k))); }
  let t = 1; while (t < T && t <= Math.ceil((T - t) / (k - 1))) t++; const l = Math.max(1, Math.floor((T - t) / (k - 1))), a = w(r.top), b = w(r.low), top = a || Math.max(t, b + 1), low = b || Math.max(1, Math.min(l, top - 1));
  return (a && b || top > low) && top + low * (k - 1) <= n ? [top, low] : [Math.max(t, l + 1), l];
};
// the tier sign: a name like S1, SP2 or A1 is the sign itself, otherwise the tier that was picked, numbered in order
const TAG = /^(SP|S|A|B|C)\s*(\d*)$/i, tagOf = x => ((TAG.exec(x.n || '') || [])[1] || x.t || 'C').toUpperCase();
const isShare = k => k === 'share' || k === 'luck' || k === 'lot', tiered = k => k === 'rank' || k === 'lot';
// small tier signs, numbered inside each tier the way they stand in the list: SP1, SP2, A1 …
const signs = l => { const n = {}; return l.map(x => { const t = tagOf(x), m = TAG.exec(x.n || ''); n[t] = (n[t] || 0) + 1; return t + (m && m[2] ? +m[2] : n[t]); }); };
const chip = c => { const m = /^([A-Z]+)(\d+)$/.exec(c || ''); return m ? `<em class="chp t${m[1]}" data-raw>${m[1]}<sub>${m[2]}</sub></em>` : ''; };
const modeTag = r => r.kind === 'lot' ? '随机拿奖' : r.kind === 'luck' ? '人人都有' : r.kind === 'share' ? '平分奖品' : r.kind === 'rank' ? '人人有奖' : r.prizes.length ? '转奖品' : '赢全部';
function renderTabs() {
  $('tabs').innerHTML = CATS.map(c => `<button class="tab ${c === CAT ? 'on' : ''}" data-c="${c}"><svg viewBox="0 0 24 24">${ICON[c]}</svg>${catName(c)}${c === '卡牌' && ME && ME.inv ? `<i class="dot">${ME.inv}</i>` : ''}${c === '交易' && ME && ME.trd ? `<i class="dot" style="top:-3px;right:-5px">${ME.trd}</i>` : ''}</button>`).join('');
  $('tabs').querySelectorAll('.tab').forEach(b => b.onclick = () => { CAT = b.dataset.c; renderTabs(); renderGrid(); if (CAT === '卡牌') loadRooms(); if (CAT === '交易' && ME) loadTr().catch(fail); });
}
let lastGrid = '';
let ROOMS = [], openRm = '', spinning = false; const seenRm = new Set();
// cover of a duel: picture (or sign) with the words Main typed for it
const pkCover = r => { const t = nm({ n: r.ct, en: r.cte }); return `<div class="pki" style="background-color:${esc(r.bg || '#ffd23f')}">${r.img ? `<img src="/img/${esc(r.img)}" alt="">` : `<span>${esc(r.e)}</span>`}${t ? `<b class="ct ${r.cp || 'b'}" data-raw>${esc(t)}</b>` : ''}</div>`; };
function renderGrid() {
  renderWins();
  const list = SHOP.boxes.filter(b => CAT === '高爆赏' || b.cat === CAT), k = SHOP.pk;
  const pk = CAT === '卡牌' && k ? `<div class="pks">${pkBar()}${roomCards()}${[...k.rows].sort((p, q) => asked(q) - asked(p)).map(r => { const w = rowWait(r), n = w ? w.seats.length : 0; return `<div class="card duel" data-pk="${esc(r.id)}">${pkCover(r)}
      <div class="dm"><span class="bdg">${modeTag(r)}</span>${seatRow(r.size, w && w.seats, n > 0)}<div class="name">${esc(nm(r))}</div>
      <div class="df"><div class="price">${fmt(r.cost)} <small>积分</small></div><div class="rs2">${w && w.mine ? '<small>等人齐</small>' : w && w.invited ? '<small>邀请你</small>' : ''}<b><svg viewBox="0 0 24 24"><circle cx="12" cy="7.500" r="4.700"/><path d="M2.800 21c.4-5 4.200-7.500 9.200-7.500s8.800 2.500 9.200 7.500z"/></svg>${n}/${r.size}</b></div></div></div></div>`; }).join('')}</div>` : '';
  const html = pk + (CAT === '交易' ? trHome() : '') + list.map(b => `<div class="card" data-id="${esc(b.id)}"><div class="art" style="background-color:${esc(b.bg)}">${b.img ? `<img src="/img/${esc(b.img)}" alt="" style="width:100%;height:100%;object-fit:cover">` : `<span>${esc(b.e)}</span>`}${b.st && b.st.total ? `<span class="cnt">已抽 ${b.st.total}</span>` : ''}</div>
    <div class="body"><div class="name">${esc(bn(b))}</div><div class="desc">${esc(bd(b))}</div><div class="price">${fmt(b.cost)} <small>积分 / 抽</small></div></div></div>`).join('');
  if (html === lastGrid) return; lastGrid = html; $('grid').innerHTML = html;
  $('grid').querySelectorAll('[data-id]').forEach(c => c.onclick = () => openBox(c.dataset.id));
  $('grid').querySelectorAll('[data-room]').forEach(c => c.onclick = () => openRoom(c.dataset.room));
  if ($('pkMe')) $('pkMe').onclick = openMine; if ($('trAdd')) $('trAdd').onclick = openTrAdd;
  $('grid').querySelectorAll('[data-tr]').forEach(c => c.onclick = () => openTr(c.dataset.tr));
  $('grid').querySelectorAll('[data-pk]').forEach(c => c.onclick = () => openRoom('row:' + c.dataset.pk));
}
const statOf = b => b.st;
// the chance of each prize, worked out by the server
const pct = v => v > 0 && v < .0001 ? '<0.0001%' : String(Math.round(v * 1e4) / 1e4) + '%';
const oddsOf = () => x => pct(x.o);
// chance of a whole tier
const tierPct = (b, t) => { const v = b.pool.reduce((s, x) => s + (x.t === t ? x.o : 0), 0); return v ? (Math.round(v * 1000) / 1000).toFixed(3).replace(/^0\.000$/, '<0.001') + '%' : '–'; };
let arm = false;
// "no spinning": the result shows at once; remembered on this phone
let fast = false; try { fast = localStorage.getItem('luxora-fast') === '1'; } catch (e) {}
function openBox(id) {
  const b = boxOf(id); if (!b) return;
  openId = id; editing = false;
  const odds = oddsOf(b);
  show(`<div class="bxH"><button id="close" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M15 4l-8 8 8 8"/></svg></button><h2>${esc(bn(b))}</h2><button class="btn alt" data-arm></button></div>
    <div class="bxP"><div class="bxT">一共 <b id="tot">${b.st.total}</b> 抽</div><div class="bxR"><div class="bxO">${['SP', 'A', 'B', 'C'].map(t => `<div><b>${t} 赏</b><span data-tier="${t}">${tierPct(b, t)}</span></div>`).join('')}</div><button class="btn" id="dataBtn">抽奖记录</button></div></div>
    <div class="d">${esc(bd(b))} · 每抽 ${fmt(b.cost)} 积分</div><div class="sub">按下面来抽，抽到的在仓库，可以卖掉换积分。</div>
    <div class="bxG">${[...b.pool].sort((p, q) => RANK[q.t] - RANK[p.t] || (q.bonus || q.sell) - (p.bonus || p.sell)).map(x => `<div class="tile"><div class="tp t${x.t}">${x.t}</div><div class="pw">${x.img ? `<img src="/img/${esc(x.img)}" alt="">` : `<span class="te">${esc(x.e || '🎁')}</span>`}<span class="od" data-od="${esc(x.id)}">${esc(odds(x))}</span></div><div class="tn">${esc(nm(x))}</div><div class="tv">${fmt(x.bonus || x.sell)} 积分</div></div>`).join('')}</div>
    <div class="bxB ${ME && ME.h100 ? 'five' : ''}"><div class="fsR"><button id="fastBtn" role="switch" aria-label="停止画面"><i></i></button><span>停止画面</span></div>${[1, 3, 5, 10, 100].map(n => `<button class="btn" id="draw${n > 1 ? n : ''}" data-draw="${n}" ${n === 100 && !(ME && ME.h100) ? 'hidden' : ''}><b>抽 ${n} 次</b><small>${fmt(b.cost * n)} 积分</small></button>`).join('')}</div>
    <div id="hist" hidden></div>`, true);
  $('close').onclick = hide;
  const armed = document.querySelector('[data-arm]'), paintArm = () => { armed.textContent = arm ? '自动：开' : '自动：关'; armed.classList.toggle('alt', !arm); }; paintArm();
  armed.onclick = () => { arm = !arm; paintArm(); if (arm) say('自动开了。按下面抽几次，就会一直抽，直到你按停或积分不够。'); };
  document.querySelectorAll('[data-draw]').forEach(q => q.onclick = () => { const n = +q.dataset.draw; if (busy && (auto || arm)) return; if (arm) auto = n; doDraw(id, n); });
  const paintFast = () => $('fastBtn').setAttribute('aria-checked', fast); paintFast();
  $('fastBtn').onclick = () => { fast = !fast; try { localStorage.setItem('luxora-fast', fast ? '1' : '0'); } catch (e) {} paintFast(); };
  $('dataBtn').onclick = () => openHist(boxOf(id));
  syncAuto();
}
// refresh the numbers of the open box; other players' draws change them too
function paintBox() {
  const b = boxOf(openId); if (!b || !$('dataBtn')) return;
  if ($('draw100')) { const on = !!(ME && ME.h100); $('draw100').hidden = !on; document.querySelector('.bxB').classList.toggle('five', on); } // main may switch it on or off at any time
  const odds = oddsOf(b); if ($('tot')) $('tot').textContent = b.st.total; document.querySelectorAll('[data-tier]').forEach(e => { e.textContent = tierPct(b, e.dataset.tier); });
  b.pool.forEach(x => { const el = document.querySelector(`[data-od="${x.id}"]`); if (el) el.textContent = odds(x); });
  if ($('hist') && !$('hist').hidden) openHist(b);
}
// draw records: the running count in red, every finished count in blue with the player who ended it
let histT = 'SP';
function openHist(b) {
  const c = statOf(b), h = $('hist'), sp = histT === 'SP', now = sp ? c.sp : c.a, old = (sp ? c.hs : c.ha) || [], p = b.pool.reduce((s, x) => s + (x.t === histT ? x.o : 0), 0), avg = p > 0 ? Math.round(100 / p) : 0,
    mid = avg || (old.length ? Math.round(old.reduce((s, x) => s + x.n, 0) / old.length) : 0); // the line: the set average, or the real one of the records when no chance is set now
  const top = Math.max(10, now, mid, ...old.map(x => x.n)) * 1.2, unit = 10 ** Math.floor(Math.log10(top)), max = [1, 2, 4, 5, 10].map(k => k * unit).find(v => v >= top), at = v => v / max * 100;
  const line = (who, n, live) => `<div class="hr1 ${live ? 'live' : ''}"><i class="pl" style="background:${live ? 'var(--red)' : hue(who)}" data-raw>${live ? '?' : first(who)}</i><b ${live ? '' : 'data-raw'}>${live ? '现在' : esc(who)}</b><div><u style="width:${at(n)}%"></u><em>${n}</em></div>${mid ? `<span class="hv"><s style="left:${at(mid)}%"></s></span>` : ''}</div>`;
  h.innerHTML = `<div class="li"><b style="font-size:18px">抽奖记录</b><button class="btn alt" id="histX">收起</button></div>
    <div class="hn"><div><strong>${c.sp}</strong><span>抽还没出</span><em class="tSP">SP</em></div><div><strong>${c.a}</strong><span>抽还没出</span><em class="tA">A</em></div></div>
    <div class="hc"><div class="hh"><div><b>${histT} <span>${avg ? `平均 ${avg} 抽出一次` : ''}</span></b>${old.length ? `<small>最近 ${old.length} 次平均 ${Math.round(old.reduce((s, x) => s + x.n, 0) / old.length)} 抽</small>` : ''}</div><div class="hs">${['SP', 'A'].map(t => `<button data-ht="${t}" class="${t === histT ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <div class="hg">${line('', now, true)}${old.map(x => line(x.who, x.n)).join('')}<div class="hx"><span>谁中了</span><div><span>0</span><span>${max / 2}</span><span>${max}</span></div></div></div>${old.length ? '' : `<div class="sub">还没有记录。有人抽到 ${histT}，就会写在这里。</div>`}</div>
    <div class="d">次数是全部玩家一起算的。有人抽到，红色就停下来变蓝色，然后从 0 重新开始。</div>${b.cool || b.pool.some(x => x.av) ? `<div class="d">${b.cool || b.coolA ? `出了 ${[b.cool && 'SP', b.coolA && 'A'].filter(Boolean).join(' 或 ')}，要隔一段才会再出。` : ''}机率是平均算的。</div>` : ''}<div class="sub">我抽了 ${(ME && ME.stats[b.id] || { total: 0 }).total} 次</div>`;
  h.hidden = false; $('histX').onclick = () => { h.hidden = true; };
  h.querySelectorAll('[data-ht]').forEach(q => q.onclick = () => { histT = q.dataset.ht; openHist(boxOf(b.id)); });
}
setInterval(() => { if (ME && !busy && !document.hidden && $('hist') && !$('hist').hidden) refresh(); }, 4000);

// ---------- draw and auto
function syncAuto() { document.querySelectorAll('[data-auto]').forEach(b => { const on = +b.dataset.auto === auto; b.textContent = on ? '停' : '自动'; b.classList.toggle('alt', !on); }); }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-auto]'); if (!t) return;
  const n = +t.dataset.auto; auto = auto === n ? 0 : n; syncAuto();
  if (auto && !busy) doDraw(openId, n);
});
let want = null; // pressed while an answer was on its way: the last press is kept and drawn right after
async function doDraw(id, n) {
  if (busy) { if (!auto && !$('slot')) want = { id, n }; return; }
  const stopAuto = () => { auto = 0; syncAuto(); if (arm) { arm = false; const q = document.querySelector('[data-arm]'); if (q) { q.textContent = '自动：关'; q.classList.add('alt'); } } };
  if (!ME) { stopAuto(); askLogin(); return; }
  busy = true; let last = null, note = ''; want = null; if (!fast && n < 100) $('win').classList.remove('show');
  try {
    for (;;) {
      const b = boxOf(id); if (!b) throw new Error('这个盲盒已经下架了');
      const cost = Math.round(b.cost * n * 100) / 100;
      if (ME.pts < cost) {
        if (last) { note = '积分不够，自动停了'; break; }
        throw new Error(`积分不够：你有 ${fmt(ME.pts)} 积分，这次要 ${fmt(cost)} 积分。可以去仓库卖东西，或领每日积分。`);
      }
      const j = await drawApi(id, n);
      last = j.items; apply(j);
      if (!fast && n < 100) { $('win').classList.remove('show'); await playSlot(b, last); }
      else if (auto === n) { popWin(last, '', n); for (let t = 0; t < 18 && auto === n; t++) await new Promise(r => setTimeout(r, 100)); } // long enough to see it, and to press stop
      if (auto !== n) break;
    }
  } catch (e) { want = null; $('win').classList.remove('show'); fail(e); }
  stopAuto(); busy = false;
  const s = $('slot'); if (s) s.remove(); __snd.stop();
  paintBox();
  if (last) popWin(last, note);
  const q = want; want = null; if (q && last && !note && openId === q.id && $('ov').classList.contains('show')) doDraw(q.id, q.n);
}
function popWin(list, note, going) {
  // a hundred at once: the same prize is shown once, with how many of it
  const many = list.length > 1, big = list.length > 10, all = sumV(list); if (big) { const m = new Map(); list.forEach(x => { const k = [x.n, x.t, x.v, x.img, x.e].join('|'), o = m.get(k); if (o) o.k++; else m.set(k, { ...x, k: 1 }); }); list = [...m.values()].sort((p, q) => RANK[q.t] - RANK[p.t] || q.v - p.v); }
  // SP and A of a hundred draws stand on top, large
  const top = big ? list.filter(x => x.t === 'SP' || x.t === 'A') : []; if (top.length) list = list.filter(x => !top.includes(x));
  $('winBox').innerHTML = `<h2 style="margin:0 0 10px">${many ? `${big ? 100 : list.length} 连抽结果` : '恭喜抽到'}</h2>${top.length ? `<div class="wH">恭喜抽到 ${[...new Set(top.map(x => x.t))].join(' + ')}</div><div class="wTop ${top.length === 1 ? 'one' : ''}">${top.map(x => `<div class="tile w${x.t}"><em class="wT">${x.t}</em>${pic(x, 120)}<div data-raw>${esc(nm(x))}</div><b class="wK">${fmt(x.v)} 积分</b>${x.k > 1 ? `<b data-raw>× ${x.k}</b>` : ''}</div>`).join('')}</div><div class="d wO">其他奖品</div>` : ''}<div class="tiers" style="grid-template-columns:${many ? 'repeat(3,1fr)' : '1fr'}">${[...list].sort((p, q) => RANK[q.t] - RANK[p.t]).map(x => `<div class="tile ${x.t === 'SP' || x.t === 'A' ? 'w' + x.t : ''}">${x.t === 'SP' || x.t === 'A' ? `<em class="wT">${x.t}</em>` : ''}${pic(x, many ? 70 : 140)}<div>${esc(nm(x))}</div>${x.k ? `<b class="wK" data-raw>× ${x.k}</b>` : ''}</div>`).join('')}</div>
    ${big ? `<b class="wV">一共值 ${fmt(all)} 积分</b>` : ''}<div class="d">已放进仓库</div>${note ? `<b>${note}</b>` : ''}<div class="row" style="justify-content:center">${going ? `<button class="btn" data-auto="${going}"></button>` : '<button class="btn">好</button>'}</div>`;
  // the draw buttons stay free below the result, so one tap draws again
  const bar = $('ov').classList.contains('show') && document.querySelector('.bxB'); $('win').style.bottom = bar ? Math.max(0, Math.round(innerHeight - bar.getBoundingClientRect().top)) + 'px' : '';
  $('win').classList.add('show'); $('winBox').scrollTop = 0; $('winBox').animate([{ transform: 'scale(.93)' }, { transform: 'none' }], 130); $('win').onclick = going ? null : () => $('win').classList.remove('show'); if (going) syncAuto();
}
function playSlot(box, list) {
  return new Promise(resolve => {
    const many = list.length > 1, pool = box.pool, rnd = () => pool[Math.floor(Math.random() * pool.length)];
    const H = Math.max(34, Math.floor(many ? Math.min(list.length > 5 ? 66 : 96, (innerHeight - 290) / (list.length > 5 ? 6 : 3)) : Math.min(130, (innerHeight - 290) / 3)));
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cell = x => `<div class="slC">${x.img ? `<img src="/img/${esc(x.img)}" alt="">` : esc(x.e || '🎁')}</div>`;
    const old = $('slot'); if (old) old.remove();
    __snd.start(calm ? 0 : many ? 1300 + (list.length - 1) * 380 : 2800);
    const ov = document.createElement('div'); ov.id = 'slot'; ov.style.setProperty('--h', H + 'px');
    ov.innerHTML = `<div class="slM"><div class="slU"></div><div class="slT"><b>LUXORA</b><span><em>♥</em> ♠ 幸运转轮 ♣ <em>♦</em></span></div><div class="slG" style="grid-template-columns:repeat(${many ? Math.min(5, list.length) : 1},1fr)"></div><div class="slN">转动中…</div></div>
      <div class="slB"><button class="btn alt" id="slSkip">跳过</button><button class="btn alt" id="slMute">${__snd.muted() ? '开声音' : '关声音'}</button><button class="btn" data-auto="${list.length}"></button></div>`;
    document.body.appendChild(ov); syncAuto();
    const g = ov.querySelector('.slG'), U = ov.querySelector('.slU'), timers = [];
    const reels = list.map((it, i) => {
      const w = document.createElement('div'); w.className = 'slW'; if (!many) w.style.width = Math.round(H * 1.7) + 'px';
      const dur = calm ? 1 : many ? 1300 + i * 380 : 2800, cells = Math.max(6, Math.round(dur / 1000 * 17));
      const s = document.createElement('div'); s.className = 'slS';
      s.innerHTML = Array.from({ length: cells }, (_, k) => cell(k === 2 ? it : rnd())).join(''); // the prize sits on the middle line
      w.appendChild(s); g.appendChild(w);
      const y = v => 'translateY(' + v + 'px)'; s.style.transform = y(-H);
      const an = s.animate([{ transform: y(-(cells - 3) * H), easing: 'linear' }, { transform: y(-H * .72), offset: 1 - Math.min(.9, 260 / dur), easing: 'ease-out' }, { transform: y(-H) }], { duration: dur });
      const r = { done: false, stop() { if (r.done) return; r.done = true; an.cancel(); w.classList.add('on'); if (it.t === 'SP') w.classList.add('sp'); __snd.ding(it.t === 'SP', i); if (reels.every(q => q.done)) finish(); } };
      timers.push(setTimeout(r.stop, dur));
      return r;
    });
    const bw = U.clientWidth, bh = U.clientHeight, nx = Math.round((bw - 36) / 26), ny = Math.round((bh - 36) / 26);
    const bulb = (x, y) => { const d = document.createElement('i'); d.style.cssText = `left:${x}px;top:${y}px;animation-delay:${-(U.children.length % 3) * .3}s`; U.appendChild(d); };
    for (let k = 0; k <= nx; k++) bulb(18 + (bw - 36) * k / nx, 0);
    for (let k = 0; k <= ny; k++) bulb(bw, 18 + (bh - 36) * k / ny);
    for (let k = nx; k >= 0; k--) bulb(18 + (bw - 36) * k / nx, bh);
    for (let k = ny; k >= 0; k--) bulb(0, 18 + (bh - 36) * k / ny);
    function finish() {
      __snd.end(); ov.querySelector('.slN').textContent = many ? `${list.length} 连抽完成` : '抽到：' + nm(list[0]);
      setTimeout(() => { const hit = list.filter(x => x.t === 'SP'); if (hit.length) window.celebrate(hit); setTimeout(resolve, hit.length ? 3900 + (hit.length > 1 ? 1200 : 0) : 0); }, 1100);
    }
    $('slSkip').onclick = () => { timers.forEach(clearTimeout); reels.forEach(r => r.stop()); };
    $('slMute').onclick = () => { $('slMute').textContent = __snd.toggle() ? '开声音' : '关声音'; };
  });
}
window.celebrate = function (hits) {
  const many = hits.length > 1, item = hits[0], face = x => x.img ? `<img src="/img/${esc(x.img)}" alt="">` : esc(x.e);
  const f = document.createElement('div'); f.className = 'cel';
  f.innerHTML = `<div id="spBig">SP</div><div id="spMsg">${many ? `恭喜抽到 ${hits.length} 个 SP！` : `恭喜抽到 ${esc(nm(item))}！`}</div><div id="spReveal" class="${many ? 'many' : ''}">${many ? hits.map(x => `<div>${face(x)}<b>${esc(nm(x))}</b><small>${fmt(x.v)} 积分</small></div>`).join('') : face(item)}</div>`;
  document.body.appendChild(f);
  const big = f.querySelector('#spBig');
  big.animate([{ transform: 'scale(.3)' }, { transform: 'scale(1.6)', offset: .85 }, { transform: 'scale(5)', opacity: 0 }], { duration: 1600, fill: 'forwards' });
  f.querySelector('#spMsg').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 1400, fill: 'both' });
  f.querySelector('#spReveal').animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 500, delay: 1700, easing: 'cubic-bezier(.2,1.6,.4,1)', fill: 'both' });
  setTimeout(() => f.remove(), many ? 5050 : 3850);
};

// ---------- bag, daily, account, install
// long lists are drawn piece by piece while scrolling
function pieces(box, list, row, from, step) {
  let n = 0; const add = k => { const h = list.slice(n, n + k).map(row).join(''); n = Math.min(list.length, n + k); box.insertAdjacentHTML('beforeend', h); }; add(Math.max(from, step));
  const m = $('modal'); m.onscroll = () => { if (!box.isConnected) return; if (n < list.length && m.scrollTop + m.clientHeight * 2.5 > m.scrollHeight) add(step); }; return () => n;
}
function openBag(safe, from = 0) {
  if (!ME) return askLogin();
  safe = safe === true;
  const kept = ME.bag.filter(b => b.safe), rest = ME.bag.filter(b => !b.safe), list = (safe ? kept : rest).sort((p, q) => q.v - p.v || String(p.n).localeCompare(String(q.n))), // most points first, the same prizes side by side
     sum = rest.reduce((s, b) => s + b.v, 0);
  show(`<div class="bh"><button class="btn ${safe ? 'alt' : 'sf'}" id="bSw">${safe ? '← 仓库' : `<span>🔐</span> <span>保险箱</span> <span>${kept.length}</span>`}</button><h2>${safe ? '🔐 <span>保险箱</span>' : '仓库'}</h2></div>
    <div class="d">${safe ? '放在这里的东西不会被卖掉。想卖就先拿出来。' : '卖掉的东西会变成积分，卖掉就没有了。想留着的，放进保险箱。'}</div>
    ${safe && kept.length ? `<div class="sv"><span>保险箱里一共</span><b>${fmt(kept.reduce((s, b) => s + b.v, 0))} 积分</b></div>` : ''}
    <div id="bagL">${list.length ? '' : `<div class="res">${safe ? '保险箱还是空的' : '仓库还是空的'}</div>`}</div>
    <div class="row pdR">${!safe && rest.length ? `<button class="btn" id="sellAll">全部卖掉 +${fmt(sum)}</button>` : ''}<button class="btn alt" id="bclose">关闭</button></div>`, true); navAt('bag'); again = () => openBag();
  const shown = pieces($('bagL'), list, b => `<div class="li bl"><span class="bi">${b.img ? `<img src="/img/${esc(b.img)}" alt="">` : esc(b.e)} <span class="bn"><span>${esc(nm(b))}</span>${safe ? `<b>${fmt(b.v)} 积分</b>` : ''}</span></span><span class="bb">${safe ? `<button class="btn alt" data-safe="${b.id}">拿出来</button>` : `<button class="btn alt" data-safe="${b.id}" aria-label="放进保险箱">🔐 <span>放进</span></button><button class="btn alt" data-sell="${b.id}">卖 +${fmt(b.v)}</button>`}</span></div>`, from, 80);
  const act = async (btn, name, body, next) => { btn.disabled = true; try { apply(await api(name, body, 0, next)); const y = $('modal').scrollTop; openBag(safe, shown()); $('modal').scrollTop = y; } catch (e) { btn.disabled = false; fail(e); } };
  $('bclose').onclick = hide; $('bSw').onclick = () => openBag(!safe);
  $('bagL').onclick = e => { const b = e.target.closest('[data-sell],[data-safe]'); if (!b || b.disabled) return; const id = b.dataset.sell || b.dataset.safe;
    if (b.dataset.sell) act(b, 'sell', { item: id }, ME.bag.filter(x => x.id !== id)); else act(b, 'safe', { item: id, on: !safe }, ME.bag.map(x => { if (x.id !== id) return x; const { safe: _, ...y } = x; return safe ? y : { ...y, safe: true }; })); };
  if ($('sellAll')) twice($('sellAll'), '再按一次确认全部卖掉', b => act(b, 'sell', { all: true }, ME.bag.filter(x => x.safe)));
}
function twice(btn, text, fn) { const t = btn.textContent; let on = false; btn.onclick = () => { if (on) return fn(btn); on = true; btn.textContent = text; setTimeout(() => { on = false; btn.textContent = t; }, 3000); }; }
$('bagBtn').onclick = () => openBag();
$('homeBtn').onclick = () => { hide(); CAT = '高爆赏'; renderTabs(); renderGrid(); scrollTo({ top: 0, behavior: 'smooth' }); };

// ---------- swaps: a prize for prizes, never points
let TR = null, trBusy = false; const trOpen = () => $('trPg') && $('ov').classList.contains('show');
const sumV = l => l.reduce((s, x) => s + x.v, 0);
// the same prizes are shown once, with how many there are; most points first
const same = l => { const m = new Map(); l.forEach(x => { const k = [x.n, x.v, x.img, x.e].join('|'), o = m.get(k); if (o) o.k++; else m.set(k, { ...x, k: 1 }); }); return [...m.values()].sort((p, q) => q.v - p.v); };
const trPics = l => `<div class="trP">${same(l).map(x => `<div>${pic2(x)}<b data-raw>${esc(nm(x))}</b><small>${fmt(x.v)} 积分</small>${x.k > 1 ? `<em class="trK" data-raw>× ${x.k}</em>` : ''}</div>`).join('')}</div>`;
async function loadTr(name, body) {
  const j = await api(name || 'trades', body); if (!ME) return; const old = JSON.stringify(TR && TR.l); TR = j; apply({ me: j.me }); renderGrid(); if (j.got.length) { if (trOpen()) hide(); say('换成功了！东西已经放进你的仓库。'); }
  if (!name && openT && trOpen() && !trBusy && JSON.stringify(TR.l) !== old) openTr(openT, true); return j;
}
function trHome() {
  if (!TR) return '<div class="res trW">…</div>';
  const card = t => { const l = same(t.xs), n = t.xs.length; return `<div class="card trC" data-tr="${t.id}"><div class="pw ${l.length > 2 ? 'mny' : l.length > 1 ? 'mny two' : ''}">${l.slice(0, 4).map(pic2).join('')}${n > 1 ? `<span class="cnt">${n} 个</span>` : ''}${t.me && t.c ? `<i class="dot">${t.c}</i>` : ''}</div><div class="body"><div class="name"><span data-raw>${esc(nm(l[0]))}</span>${n > 1 ? ` <span>等 ${n} 个</span>` : ''}</div><div class="price">${fmt(sumV(t.xs))} <small>积分</small></div><div class="desc">${t.me ? '我的' : `<span data-raw>${esc(t.who)}</span>`} · ${t.o.some(o => o.me) ? '<b>等他回复</b>' : t.c ? `<span>${t.c} 个人想换</span>` : '<span>还没有人要换</span>'}</div></div></div>`; };
  const mine = TR.l.filter(t => t.me), rest = TR.l.filter(t => !t.me);
  return `<div class="trW"><button class="btn big" id="trAdd">＋ 拿奖品出来换</button><div class="sub">奖品换奖品，不用积分。你点头了才会换。</div></div>${mine.length ? `<h3 class="trW">我拿出来的</h3>${mine.map(card).join('')}` : ''}<h3 class="trW">大家拿出来的</h3>${rest.map(card).join('') || '<div class="sub trW">还没有人拿奖品出来换</div>'}
    ${TR.log.length ? `<h3 class="trW">最近换成功的</h3><div class="trW">${TR.log.map(g => `<div class="trL"><b data-raw>${esc(g.a.who)}</b><span>${same(g.a.x).slice(0, 3).map(pic2).join('')}</span><i>⇄</i><span>${same(g.b.x).slice(0, 3).map(pic2).join('')}</span><b data-raw>${esc(g.b.who)}</b><time>${ago(g.at)}</time></div>`).join('')}</div>` : ''}`;
}
// things from my own storage to choose from; what is in the safe stays out
let trL = [], trNo = 0; // what can be chosen, and how many of them are drawn
const trPick = (out = []) => { const no = new Set(out); trL = ME.bag.filter(b => !b.safe && !no.has(b.id)).sort((x, y) => y.v - x.v || String(x.n).localeCompare(String(y.n))); if (!trL.length) return '<div class="res">仓库还是空的</div>';
  return `<div class="trQ">${['SP', 'A', 'B', 'C'].map(t => [t, trL.filter(x => x.t === t).length]).filter(q => q[1]).map(([t, n]) => `<button class="btn alt" data-all="${t}">全部 ${t}（${n}）</button>`).join('')}<button class="btn alt" data-all="">清掉</button></div><div class="trP trS" id="trS"></div>`; };
// choosing one by one, or a whole tier with one tap; a second tap on the tier takes it out again
function trChoose(done, keep) {
  const of = t => t ? trL.filter(x => x.t === t) : [], draw = () => { const has = trL.filter(b => trSel.has(b.id)); trSel = new Set(has.map(b => b.id)); document.querySelectorAll('[data-it]').forEach(b => b.classList.toggle('on', trSel.has(b.dataset.it))); document.querySelectorAll('[data-all]').forEach(q => { const l = of(q.dataset.all); q.classList.toggle('on', l.length > 0 && l.every(b => trSel.has(b.id))); }); $('trN').textContent = has.length ? `${has.length} 个，${fmt(sumV(has))} 积分` : ''; $('trOk').disabled = !has.length; if (done) done(has); };
  const add = k => { if (trSel.size >= 100) { tip('一次最多放 100 个奖品'); return false; } trSel.add(k); return true; };
  if ($('trS')) { const n = pieces($('trS'), trL, x => `<button data-it="${x.id}" class="${trSel.has(x.id) ? 'on' : ''}">${pic2(x)}<b data-raw>${esc(nm(x))}</b><small>${fmt(x.v)} 积分</small></button>`, keep ? trNo : 0, 90), f = $('modal').onscroll; $('modal').onscroll = () => { f(); trNo = n(); }; trNo = n();
    $('trS').onclick = e => { const b = e.target.closest('[data-it]'); if (!b) return; const k = b.dataset.it; if (!trSel.delete(k)) add(k); draw(); }; }
  document.querySelectorAll('[data-all]').forEach(q => q.onclick = () => { const l = of(q.dataset.all).map(b => b.id); if (!q.dataset.all) trSel.clear(); else if (l.every(k => trSel.has(k)) || trSel.size >= 100 && l.some(k => trSel.has(k))) l.forEach(k => trSel.delete(k)); else for (const k of l) if (!trSel.has(k) && !add(k)) break; draw(); });
  draw();
}
const trGo = async (btn, name, body, then) => { if (trBusy) return; trBusy = true; btn.disabled = true; try { await loadTr(name, body); then(); } catch (e) { btn.disabled = false; fail(e); loadTr().catch(() => {}); } finally { trBusy = false; } };
function openTrAdd() {
  if (!ME) return askLogin(); trSel = new Set(); openT = '';
  show(`${pageTop('拿奖品出来换')}<div class="d">可以选很多个，放在一起当一个交易。保险箱里的不会出现在这里。</div>${trPick(TR ? TR.l.flatMap(t => t.ids || []) : [])}<div class="row pdR"><span id="trN"></span><button class="btn" id="trOk" disabled>放上去</button></div>`, true); $('pgX').onclick = goBack;
  trChoose(); $('trOk').onclick = () => trGo($('trOk'), 'tradeAdd', { items: [...trSel] }, () => { hide(); tip('放上去了，有人要换会通知你'); });
}
let openT = '', trSel = new Set(), trSure = '';
function openTr(id, keep) {
  const t = TR.l.find(t => t.id === id); if (!t) { if (keep) { hide(); tip('这个奖品已经换掉了'); } return; }
  const y = keep ? $('modal').scrollTop : 0, my = t.o.find(o => o.me); openT = id; if (!keep) trSel = new Set();
  const top = `<div id="trPg"></div>${pageTop(t.me ? '我的奖品' : '跟他换')}${t.xs.length > 1 ? `<div class="hc"><div class="hh"><b>${t.me ? '我拿出来的' : `<span data-raw>${esc(t.who)}</span>`}</b><b class="trV">${t.xs.length} 个，${fmt(sumV(t.xs))} 积分</b></div>${trPics(t.xs)}<div class="sub">这些是一起换的，不能只拿一个。${t.me ? '里面有一个卖掉或放进保险箱，整个交易就会收回来。' : ''}</div></div>` : `<div class="trT">${pic2(t.x)}<div><b data-raw>${esc(nm(t.x))}</b><strong>${fmt(t.x.v)} 积分</strong>${t.me ? '' : `<span data-raw>${esc(t.who)}</span>`}</div></div>`}`, worth = sumV(t.xs);
  if (t.me) {
    show(`${top}<h3>谁想跟你换</h3>${t.o.map(o => { const d = Math.round((sumV(o.x) - worth) * 100) / 100; return `<div class="hc"><div class="hh"><b data-raw>${esc(o.who)}</b><b class="trV">${o.x.length} 个，${fmt(sumV(o.x))} 积分</b></div>${trPics(o.x)}<div class="trD ${d < 0 ? 'neg' : 'pos'}">${d < 0 ? `你会少 ${fmt(-d)} 积分` : d > 0 ? `你会多 ${fmt(d)} 积分` : '两边一样多'}</div><div class="row"><button class="btn alt" data-no="${o.id}">不要</button><button class="btn" data-ok="${o.id}">跟他换</button></div></div>`; }).join('') || '<div class="sub">还没有人要换</div>'}<div class="row pdR"><button class="btn alt" id="trBack">不换了，收回来</button></div>`, true);
    document.querySelectorAll('[data-ok]').forEach(b => twice(b, '再按一次确认换', () => trGo(b, 'offerOk', { id: b.dataset.ok }, () => { hide(); say('换成功了！东西已经放进你的仓库。'); })));
    document.querySelectorAll('[data-no]').forEach(b => b.onclick = () => trGo(b, 'offerDel', { id: b.dataset.no }, () => openTr(id, true)));
    $('trBack').onclick = () => trGo($('trBack'), 'tradeDel', { id }, hide);
  } else if (my) {
    show(`${top}<h3>你给他的</h3>${trPics(my.x)}<div class="sub">等他回复。他点头了才会换，现在东西还在你的仓库。</div><div class="row pdR"><button class="btn alt" id="trBack">不换了，收回来</button></div>`, true);
    $('trBack').onclick = () => trGo($('trBack'), 'offerDel', { id: my.id }, () => openTr(id, true));
  } else {
    show(`${top}<h3>选你要给的奖品</h3>${trPick()}<div class="row pdR"><span id="trN"></span><button class="btn" id="trOk">问他要不要换</button></div>`, true);
    // giving more than coming back has to be tapped twice
    let less = 0; const key = () => id + [...trSel].sort().join(), word = () => { $('trOk').textContent = less > 0 && trSure === key() ? `你会少 ${fmt(less)} 积分，再按一次` : '问他要不要换'; }; if (!keep) trSure = ''; // the first tap stays when the page is drawn anew
    trChoose(has => { less = Math.round((sumV(has) - worth) * 100) / 100; if (trSure !== key()) trSure = ''; word(); }, keep);
    $('trOk').onclick = () => { if (less > 0 && trSure !== key()) { trSure = key(); word(); return; } trGo($('trOk'), 'offer', { id, items: [...trSel] }, () => { openTr(id); tip('已经问他了，等他回复'); }); };
  }
  $('pgX').onclick = goBack; if (keep) $('modal').scrollTop = y;
}
setInterval(() => { if (ME && !busy && !trBusy && !document.hidden && CAT === '交易') loadTr().catch(() => {}); }, 4000);

// ---------- red packets, group, daily box, invite
let PERK = null, skew = 0, rainId = '', rainOld = false, dayRun = 0;
const nowS = () => Date.now() + skew, setPerk = p => { PERK = p; skew = p.now - Date.now(); return p; };
const loadPerks = async () => setPerk(await api('perks'));
const hms = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':'); };
const hr = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, clk = t => new Date(t + 8 * 3600e3).toISOString().slice(11, 16);
const slotSt = s => nowS() < s.from ? 'soon' : s.day.done ? 'done' : nowS() < s.to ? 'open' : 'over';
function rainTick() {
  const c = $('rainCd'); if (!PERK) return;
  if (ME && ME.daily && ME.dayNext <= nowS()) { ME.daily = false; paint(); if ($('dyG') && $('dyG').disabled) paintDay(); }
  const l = PERK.slots, o = PERK.on && l.find(s => slotSt(s) === 'open'), n = PERK.on && l.find(s => slotSt(s) === 'soon');
  c.textContent = o ? '抢红包' : n ? hms(n.from - nowS()) : ''; c.className = o ? 'go' : ''; c.hidden = !c.textContent;
  document.querySelectorAll('[data-cd]').forEach(e => { e.textContent = hms(+e.dataset.cd - nowS()); });
  if ($('rainP') && $('rainP').dataset.st !== l.map(slotSt).join()) paintRain();
}
setInterval(rainTick, 1000);
setInterval(() => { if (!document.hidden && $('rainP') && $('ov').classList.contains('show')) loadPerks().then(paintRain).catch(() => {}); }, 4000);
setInterval(() => { if (!document.hidden) loadPerks().then(rainTick).catch(() => {}); }, 60000);
loadPerks().then(rainTick).catch(() => {});
function paintRain() {
  const box = $('rainP'); if (!box || !PERK) return; const l = PERK.slots, top = $('rnT') && $('rnT').scrollLeft; box.dataset.st = l.map(slotSt).join();
  if (!PERK.on || !l.length) { box.innerHTML = '<div class="res">红包还没有开，请等通知。</div>'; return; }
  if (!l.some(s => s.id === rainId)) rainId = (l.find(s => slotSt(s) === 'open') || l.find(s => slotSt(s) === 'soon') || l[l.length - 1]).id;
  const s = l.find(x => x.id === rainId), st = slotSt(s), d = s.day, list = rainOld ? s.old : d, mine = d.in.find(x => x.me), low = !!ME && PERK.spent < PERK.min;
  box.innerHTML = `<div class="rnT" id="rnT">${l.map(x => { const t = slotSt(x); return `<button data-h="${x.id}" class="${x.id === rainId ? 'on' : ''}"><b>${hr(x.at)}</b><small>${{ soon: '未开始', open: '进行中', done: '已开奖', over: '已结束' }[t]}</small></button>`; }).join('')}</div>
    <div class="rnB"><svg viewBox="0 0 48 48"><rect x="9" y="4" width="30" height="40" rx="5" fill="#c4242f"/><path d="M9 9a5 5 0 0 1 5-5h20a5 5 0 0 1 5 5v5c-9 9-21 9-30 0z" fill="#e8434d"/><circle cx="24" cy="21" r="7" fill="#f7cf62"/><path d="M24 17.500l3.500 3.500-3.500 3.500-3.500-3.500z" fill="#a06a12"/></svg>${s.n || s.en ? `<b class="rnN" data-raw>${esc(nm(s))}</b>` : ''}<strong>${fmt(d.pot)} 积分</strong><span class="rnI">${d.max ? `每人最多 ${fmt(d.max)} 积分` : '积分随机'}${d.miss ? '<i> · </i><u>有些人会没有</u>' : ''}</span></div>
    <div class="rnC"><div class="li"><b>满 ${d.need} 人开奖</b><b>${d.n}/${d.need}</b></div><div class="rnG"><i style="width:${Math.min(100, d.n / d.need * 100)}%"></i></div>
      ${PERK.min ? `<div class="rnM"><span>今天要先消费 ${fmt(PERK.min)} 积分</span><b class="${low ? '' : 'ok'}">${low ? `${fmt(PERK.spent)}/${fmt(PERK.min)}` : '已达到'}</b></div>` : ''}
      <button class="btn" id="rnGo" ${st === 'open' && !d.mine && !low ? '' : 'disabled'}>${st === 'soon' ? `<span data-cd="${s.from}">${hms(s.from - nowS())}</span> <span>后开始</span>` : st === 'open' ? d.mine ? '已参加，等人满' : low ? `还差 ${fmt(+(PERK.min - PERK.spent).toFixed(2))} 积分` : '参加' : st === 'done' ? mine ? mine.v ? `你抢到 ${fmt(mine.v)} 积分` : '这次没抢到' : '已经抢完了' : d.n ? '人不够，没有开' : '已结束'}</button></div>
    <div class="li" style="margin:14px 0 8px"><b>参加的人（${list.n}）</b><div class="hs"><button data-o="" class="${rainOld ? '' : 'on'}">今天</button><button data-o="1" class="${rainOld ? 'on' : ''}">昨天</button></div></div>
    ${list.in.map((x, i) => `<div class="rnR ${x.me ? 'me' : ''}"><em>${i + 1}</em><i class="pl" style="background:${hue(x.who)}" data-raw>${first(x.who)}</i><div><b data-raw>${esc(x.who)}</b><small data-raw>${clk(x.at)}</small></div><strong>${x.v ? `${fmt(x.v)} 积分` : list.done ? '没抢到' : '等开奖'}</strong></div>`).join('') || '<div class="sub">还没有人参加</div>'}`;
  $('rnT').scrollLeft = top ?? 0; if (top == null) { const o = $('rnT').querySelector('.on'); $('rnT').scrollLeft = o.offsetLeft - 90; }
  box.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { rainId = b.dataset.h; paintRain(); }); box.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { rainOld = !!b.dataset.o; paintRain(); });
  $('rnGo').onclick = async () => { if (!ME) return askLogin(); $('rnGo').disabled = true; try { const r = await api('rainJoin', { id: rainId }); ME = r.me; setPerk(r.perks); paint(); paintRain(); } catch (e) { fail(e); loadPerks().then(paintRain).catch(() => {}); } };
}
let fromAcc = false; // a page opened from My page goes back to it
function goBack() { if (fromAcc) openAcc(); else hide(); }
const pageTop = t => `<div class="bxH"><button class="btn alt" id="pgX" aria-label="返回">‹</button><h2>${t}</h2></div>`;
$('pkRain').onclick = async () => { rainId = ''; rainOld = false; show(`${pageTop('红包')}<div class="d">时间到就可以参加。人满了，积分随机分给大家。</div><div id="rainP"></div>`, true); $('pgX').onclick = goBack; paintRain(); try { await loadPerks(); paintRain(); } catch (e) { fail(e); } };
$('pkGrp').onclick = async () => {
  try { await loadPerks(); } catch (e) { return fail(e); }
  const a = (u, n, c) => u ? `<a class="gp" style="background:${c}" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><b data-raw>${n}</b><span>加入 ›</span></a>` : '';
  show(`<h2>加入社群</h2><div class="d">最新消息和活动，都在群组里讲。</div>${a(PERK.wa, 'WhatsApp', '#157a3f')}${a(PERK.tg, 'Telegram', '#1b6d9e')}${PERK.wa || PERK.tg ? '' : '<div class="res">群组还没有开放，请等通知。</div>'}<div class="row"><button class="btn alt" id="pgX">关闭</button></div>`); $('pgX').onclick = goBack;
};
$('pkInv').onclick = () => {
  const url = location.origin + '/';
  show(`<h2>邀请好友</h2><div class="d">把链接发给朋友。朋友的户口，请找管理员开。</div><input class="lk" id="ivU" readonly data-raw value="${esc(url)}"><div class="row"><button class="btn alt" id="pgX">关闭</button><button class="btn alt" id="ivC">复制链接</button>${navigator.share ? '<button class="btn" id="ivS">发给朋友</button>' : ''}</div>`); $('pgX').onclick = goBack;
  $('ivC').onclick = async () => { try { await navigator.clipboard.writeText(url); } catch (e) { $('ivU').select(); document.execCommand('copy'); } $('ivC').textContent = '已复制'; };
  if ($('ivS')) $('ivS').onclick = () => navigator.share({ title: 'Luxora', url }).catch(() => {});
};
const dayName = x => x.k === 'item' || x.n ? nm(x) : `${fmt(x.v)} 积分`;
const dayCard = (x, c = '') => `<div class="dyC ${c}">${x.k === 'item' ? `${x.img ? `<img src="/img/${esc(x.img)}" alt="">` : `<i>${esc(x.e || '🎁')}</i>`}<small data-raw>${esc(nm(x))}</small>` : `<b>${fmt(x.v)}</b><small>积分</small>`}</div>`;
function paintDay(won) {
  const p = PERK, got = ME && ME.daily;
  show(`${pageTop('每日盲盒')}<div class="d">每 24 小时免费开一次。抽到积分马上拿，抽到奖品放进仓库。</div><div class="dyB"><div class="dyM"></div><div class="dyS" id="dyS">${won == null ? '<span class="dyQ">🎁</span>' : dayCard(won, 'win')}</div></div>
    <button class="btn dyG" id="dyG" ${got ? 'disabled' : ''}>${got ? `<span data-cd="${ME.dayNext}">${hms(ME.dayNext - nowS())}</span> <span>后再来</span>` : '免费开'}</button>
    <h3>里面有什么</h3><div class="dyL">${[...p.box].sort((x, y) => y.v - x.v).map(x => `<div>${x.k === 'item' ? `${x.img ? `<img src="/img/${esc(x.img)}" alt="">` : `<i>${esc(x.e || '🎁')}</i>`}<b data-raw>${esc(nm(x))}</b><small>${fmt(x.v)} 积分</small>` : `<b>${fmt(x.v)} 积分</b>`}<small>${+x.o.toFixed(3)}%</small></div>`).join('')}</div>
    <h3>最近开到的</h3>${p.log.map(x => `<div class="rnR"><i class="pl" style="background:${hue(x.who)}" data-raw>${first(x.who)}</i><div><b data-raw>${esc(x.who)}</b><small>${ago(x.at)}</small></div><strong ${x.n ? 'data-raw' : ''}>${esc(dayName(x))}</strong></div>`).join('') || '<div class="sub">还没有人开</div>'}`, true);
  $('pgX').onclick = goBack; $('dyG').onclick = openDay;
}
async function openDay() {
  if (!ME) return askLogin(); const b = $('dyG'); b.disabled = true; let r; try { r = await api('daily'); } catch (e) { fail(e); return; }
  const my = ++dayRun, l = PERK.box, got = { ...(l[r.i] || {}), v: r.v }, end = () => { if (my !== dayRun) return; dayRun++; ME = r.me; paint(); if (!$('dyS')) return; loadPerks().catch(() => {}).then(() => { if ($('dyS')) { paintDay(got); say(got.k === 'item' ? `恭喜！抽到 ${nm(got)}，已经放进仓库。` : `恭喜！抽到 ${fmt(r.v)} 积分。`); } }); };
  if (!$('dyS')) { ME = r.me; paint(); return; }
  const n = 30, seq = Array.from({ length: n + 4 }, (_, i) => i === n ? got : l[Math.floor(Math.random() * l.length)]);
  $('dyS').innerHTML = `<div class="dyT">${seq.map(x => dayCard(x)).join('')}</div>`; b.disabled = false; b.textContent = '跳过'; b.onclick = end;
  const t = $('dyS').firstChild; t.style.transform = 'translateX(-44px)'; t.offsetWidth; t.style.transition = 'transform 3.2s cubic-bezier(.12,.7,.15,1)'; t.style.transform = `translateX(${-44 - n * 96}px)`; setTimeout(end, 3500);
}
$('pkDay').onclick = async () => { if (!ME) return askLogin(); try { if (!PERK) await loadPerks(); paintDay(); await loadPerks(); if ($('dyS') && !$('dyS').querySelector('.dyT')) paintDay(); } catch (e) { fail(e); } };
const pkSave = async (b, msg) => { try { setPerk(await api('savePerk', b)); rainTick(); msg.textContent = '已保存，玩家马上看到'; return true; } catch (e) { msg.textContent = e.message; } };
// back office: red packets, each with its own time, points and number of players
async function openRainAdmin() {
  let p; try { p = await loadPerks(); } catch (e) { return fail(e); } editing = true;
  const l = p.slots.map(s => ({ id: s.id, n: s.n, en: s.en, t: hr(s.at), len: s.len, pot: s.pot, need: s.need, max: s.max, miss: s.miss }));
  show(`<h2>红包</h2><label class="fh"><input type="checkbox" id="qOn" ${p.on ? 'checked' : ''}><b>打开红包</b></label><div class="d">每个红包每天同一个时间开。人满了，积分随机分给大家。</div><label class="f">当天要消费多少积分才能参加（0 = 不用）<input id="qL" inputmode="decimal" value="${p.min}"></label>
    <div id="qB"></div><button class="btn" id="qA" style="width:100%">＋ 创建红包</button><div class="d" id="qS" style="margin-top:10px"></div>
    <div class="res" id="qM"></div><div class="row pdR"><button class="btn alt" id="qX">返回</button><button class="btn" id="qK">保存</button></div>`, true);
  const sum = () => { $('qS').textContent = `每天最多送出 ${fmt(+l.reduce((s, x) => s + num(x.pot), 0).toFixed(2))} 积分`; };
  const rows = () => {
    $('qB').innerHTML = l.map((x, i) => `<div class="pr" data-i="${i}"><div class="li"><b>红包 ${i + 1}</b><button class="btn alt" data-x>删除</button></div><div class="q2"><label>几点开<input type="time" data-k="t" value="${esc(x.t)}"></label><label>开几分钟<input inputmode="numeric" data-k="len" value="${esc(x.len)}"></label><label>总共多少积分<input inputmode="decimal" data-k="pot" value="${esc(x.pot)}"></label><label>满几个人开奖<input inputmode="numeric" data-k="need" value="${esc(x.need)}"></label><label>一人最多（0=不限）<input inputmode="decimal" data-k="max" value="${esc(x.max)}"></label><label>多少 % 的人拿不到<input inputmode="numeric" data-k="miss" value="${esc(x.miss)}"></label><label>名字（可以不填）<input data-k="n" maxlength="20" value="${esc(x.n || '')}"></label><label>英文名（可以不填）<input data-k="en" maxlength="30" value="${esc(x.en || '')}"></label></div></div>`).join('') || '<div class="res">还没有红包，按下面创建。</div>';
    $('qB').querySelectorAll('[data-i]').forEach(r => { const x = l[+r.dataset.i]; r.querySelectorAll('[data-k]').forEach(e => e.oninput = () => { x[e.dataset.k] = e.value; sum(); }); r.querySelector('[data-x]').onclick = () => { l.splice(+r.dataset.i, 1); rows(); }; }); sum();
  }; rows();
  $('qA').onclick = () => { if (l.length >= 48) return; const z = l[l.length - 1]; l.push({ t: '', len: z ? z.len : 60, pot: z ? z.pot : 10, need: z ? z.need : 5, max: z ? z.max : 5, miss: z ? z.miss : 20 }); rows(); $('qB').lastElementChild.scrollIntoView({ block: 'center' }); };
  $('qX').onclick = openPanel; $('qK').onclick = async () => { if (await pkSave({ on: $('qOn').checked, min: $('qL').value, rain: l }, $('qM'))) { l.splice(0, l.length, ...PERK.slots.map(s => ({ id: s.id, n: s.n, en: s.en, t: hr(s.at), len: s.len, pot: s.pot, need: s.need, max: s.max, miss: s.miss }))); rows(); } };
}
// back office: prizes of the daily box, points or things that go to storage
async function openDayAdmin() {
  let p; try { p = await loadPerks(); } catch (e) { return fail(e); } editing = true;
  const l = p.box.map(({ o, ...x }) => ({ ...x, w: +o.toFixed(3) }));
  show(`<h2>每日盲盒</h2><div class="d">玩家每 24 小时免费开一次，机率会给玩家看到。</div><div id="qB"></div><button class="btn" id="qA" style="width:100%">＋ 添加奖品</button>
    <div class="d" id="qT" style="margin:10px 0"></div><button class="btn alt" id="qF">自动补到 100%</button>
    <div class="res" id="qM"></div><div class="row pdR"><button class="btn alt" id="qX">返回</button><button class="btn" id="qK">保存</button></div>`, true);
  const tot = () => +l.reduce((s, x) => s + num(x.w), 0).toFixed(3);
  const sum = () => { const t = tot(); $('qT').innerHTML = t === 100 ? `平均每人每天拿 ${+(l.reduce((s, x) => s + num(x.v) * num(x.w), 0) / 100).toFixed(2)} 积分` : `<b style="color:var(--redt)">现在加起来 ${t}%，要刚好 100%</b>`; $('qF').hidden = t === 100 || !l.length; };
  const rows = () => {
    $('qB').innerHTML = l.map((x, i) => `<div class="pr" data-i="${i}"><div class="li"><b>奖品 ${i + 1}</b><button class="btn alt" data-x>删除</button></div>
      <div class="qI">${x.k === 'item' ? `<span class="qP">${x.img ? `<img src="/img/${esc(x.img)}" alt="">` : esc(x.e || '🎁')}</span>` : ''}<label class="f">送什么<select data-k="k"><option value="pts">积分，马上拿</option><option value="item" ${x.k === 'item' ? 'selected' : ''}>奖品，放进仓库</option></select></label></div>
      ${x.k === 'item' ? `<div class="q2"><label>奖品名字<input data-k="n" maxlength="40" value="${esc(x.n || '')}"></label><label>英文名（可以不填）<input data-k="en" maxlength="40" value="${esc(x.en || '')}"></label></div><label class="f">奖品图片<input id="dq${i}" type="file" accept="image/*"></label>` : ''}
      <div class="q2"><label>${x.k === 'item' ? '卖掉值多少积分' : '多少积分'}<input inputmode="decimal" data-k="v" value="${esc(x.v)}"></label><label>机率 %<input inputmode="decimal" data-k="w" value="${esc(x.w)}"></label></div></div>`).join('');
    $('qB').querySelectorAll('[data-i]').forEach(r => { const i = +r.dataset.i, x = l[i]; r.querySelectorAll('[data-k]').forEach(e => e.oninput = () => { x[e.dataset.k] = e.value; e.dataset.k === 'k' ? rows() : sum(); }); r.querySelector('[data-x]').onclick = () => { l.splice(i, 1); rows(); };
      if ($('dq' + i)) wireUp($('dq' + i), $('qM'), $('qK'), id => { x.img = id; if ($('qB')) rows(); }); }); sum();
  }; rows();
  $('qA').onclick = () => { if (l.length >= 30) return; l.push({ k: 'item', n: '', en: '', e: '', img: '', v: '', w: '' }); rows(); $('qB').lastElementChild.scrollIntoView({ block: 'center' }); };
  $('qF').onclick = () => { const b = l.reduce((m, x) => num(x.w) > num(m.w) ? x : m, l[0]), n = +(num(b.w) + 100 - tot()).toFixed(3); if (n <= 0) { $('qM').textContent = '太多了，请先改小一点'; return; } b.w = n; $('qM').textContent = ''; rows(); };
  $('qX').onclick = openPanel; $('qK').onclick = () => pkSave({ box: l }, $('qM'));
}
async function openGroupAdmin() {
  let p; try { p = await loadPerks(); } catch (e) { return fail(e); } editing = true;
  show(`<h2>社群</h2><label class="f">WhatsApp 群组链接<input id="qW" inputmode="url" placeholder="https://" value="${esc(p.wa)}"></label><label class="f">Telegram 群组链接<input id="qG" inputmode="url" placeholder="https://" value="${esc(p.tg)}"></label><div class="res" id="qM"></div><div class="row"><button class="btn alt" id="qX">返回</button><button class="btn" id="qK">保存</button></div>`);
  $('qX').onclick = openPanel; $('qK').onclick = () => pkSave({ wa: $('qW').value, tg: $('qG').value }, $('qM'));
}
// own cartoon faces for the avatars, drawn for Luxora
const TOONS = (() => {
  const eye = (x, y, r = 7, c = '#1b1430') => `<ellipse cx="${x}" cy="${y}" rx="${r * .86}" ry="${r}" fill="${c}"/><circle cx="${x + r * .28}" cy="${y - r * .36}" r="${r * .32}" fill="#fff"/><circle cx="${x - r * .3}" cy="${y + r * .4}" r="${r * .16}" fill="#fff" opacity=".8"/>`;
  const eyes = (y, d = 15, r = 7, c) => eye(50 - d, y, r, c) + eye(50 + d, y, r, c), blush = (y, d = 25, c = '#ff7d8e') => `<ellipse cx="${50 - d}" cy="${y}" rx="5.500" ry="3.200" fill="${c}" opacity=".55"/><ellipse cx="${50 + d}" cy="${y}" rx="5.500" ry="3.200" fill="${c}" opacity=".55"/>`;
  const smile = (y, w = 6, c = '#1b1430') => `<path d="M${50 - w} ${y}q${w} ${w} ${w * 2} 0" fill="none" stroke="${c}" stroke-width="2.600" stroke-linecap="round"/>`, bg = (a, b) => `<rect width="100" height="100" fill="${a}"/><circle cx="50" cy="56" r="45" fill="${b}"/>`;
  const L = [
    // fox in a scarf
    bg('#2f6f6a', '#3f8d85') + '<path d="M20 20l22 14-18 22zM80 20L58 34l18 22z" fill="#f08a2e"/><path d="M25 28l11 8-9 10zM75 28l-11 8 9 10z" fill="#4a2412"/><path d="M50 30c22 0 32 14 32 27S66 82 50 82 18 70 18 57s10-27 32-27z" fill="#f6983c"/><path d="M19 58c8-3 20 2 31 12 11-10 23-15 31-12 0 14-15 24-31 24S19 72 19 58z" fill="#fff4e4"/>' + eyes(56, 17) + '<ellipse cx="50" cy="66" rx="4.500" ry="3.400" fill="#1b1430"/>' + smile(71, 5) + '<path d="M22 80q28 14 56 0v20H22z" fill="#d3263c"/><path d="M62 88h12v12H62z" fill="#a81a2e"/>',
    // cat with headphones
    bg('#5b3b8c', '#7651ad') + '<path d="M22 24l20 10-16 16zM78 24L58 34l16 16z" fill="#3a3850"/><path d="M27 30l9 5-8 8zM73 30l-9 5 8 8z" fill="#ff9fb2"/><ellipse cx="50" cy="60" rx="31" ry="27" fill="#4a4866"/><path d="M50 33l-4 13h8zM38 35l1 9 5-1zM62 35l-1 9-5-1z" fill="#2f2d43"/>' + eyes(59, 14, 8, '#1a1626') + '<circle cx="36" cy="59" r="8" fill="none" stroke="#ffd75e" stroke-width="2.400"/><circle cx="64" cy="59" r="8" fill="none" stroke="#ffd75e" stroke-width="2.400"/><path d="M47 68h6l-3 3.500z" fill="#ff9fb2"/><path d="M43 73q3.500 4 7 0 3.500 4 7 0" fill="none" stroke="#e9e4ff" stroke-width="2.200" stroke-linecap="round"/><path d="M17 60C14 18 86 18 83 60" fill="none" stroke="#f3f0ff" stroke-width="5"/><rect x="10" y="50" width="14" height="24" rx="7" fill="#ff4d6d"/><rect x="76" y="50" width="14" height="24" rx="7" fill="#ff4d6d"/>',
    // little robot
    bg('#1d4e89', '#2d6cb5') + '<path d="M50 16v14" stroke="#cfd9e6" stroke-width="4"/><circle cx="50" cy="14" r="6" fill="#ffb52e"/><rect x="11" y="48" width="10" height="20" rx="4" fill="#ffb52e"/><rect x="79" y="48" width="10" height="20" rx="4" fill="#ffb52e"/><rect x="19" y="28" width="62" height="54" rx="17" fill="#e6edf5"/><rect x="26" y="38" width="48" height="32" rx="12" fill="#14253b"/><rect x="35" y="46" width="8" height="13" rx="4" fill="#5ff2e4"/><rect x="57" y="46" width="8" height="13" rx="4" fill="#5ff2e4"/><path d="M44 62q6 4 12 0" fill="none" stroke="#5ff2e4" stroke-width="2.600" stroke-linecap="round"/><path d="M32 82h36v18H32z" fill="#b9c6d6"/><circle cx="50" cy="92" r="4" fill="#ff4d6d"/>',
    // panda with a cap
    bg('#c5304a', '#dd4a62') + '<circle cx="24" cy="38" r="11" fill="#231f2e"/><circle cx="76" cy="38" r="11" fill="#231f2e"/><ellipse cx="50" cy="61" rx="33" ry="28" fill="#fffdf8"/><ellipse cx="34" cy="60" rx="10.500" ry="12" fill="#231f2e" transform="rotate(22 34 60)"/><ellipse cx="66" cy="60" rx="10.500" ry="12" fill="#231f2e" transform="rotate(-22 66 60)"/><circle cx="35.500" cy="59" r="4.600" fill="#fff"/><circle cx="64.500" cy="59" r="4.600" fill="#fff"/><circle cx="36" cy="60" r="2.800" fill="#231f2e"/><circle cx="64" cy="60" r="2.800" fill="#231f2e"/><ellipse cx="50" cy="69" rx="4.500" ry="3.200" fill="#231f2e"/>' + smile(74, 5) + '<path d="M22 42C24 16 76 16 78 42c-18-7-38-7-56 0z" fill="#2b59c3"/><path d="M50 34c18 0 32 5 37 12-22-5-52-6-66-3 6-6 16-9 29-9z" fill="#1d3f8f"/><circle cx="50" cy="24" r="3" fill="#ffd75e"/>',
    // ghost with a flame
    bg('#231942', '#3b2a68') + '<path d="M50 4c4 7 11 9 9 17-1 5-5 7-9 7s-9-3-9-8c0-4 3-6 4-9 2 2 3 3 3 5 3-3 3-7 2-12z" fill="#7be0ff"/><path d="M20 92V56c0-19 13-31 30-31s30 12 30 31v36l-10-7-10 8-10-8-10 8-10-8z" fill="#f4f1ff"/>' + eyes(54, 13, 8, '#2a1d52') + blush(66, 23, '#b49bff') + '<ellipse cx="50" cy="69" rx="5" ry="6" fill="#2a1d52"/><path d="M47 72q3-3 6 0-3 4-6 0z" fill="#ff7d9c"/>',
    // rabbit astronaut
    bg('#10233f', '#1d3a63') + '<g fill="#ffe28a"><circle cx="12" cy="20" r="1.800"/><circle cx="88" cy="28" r="1.500"/><circle cx="84" cy="10" r="2"/><circle cx="16" cy="70" r="1.500"/></g><path d="M38 34C30 6 42 0 46 30zM62 34C70 6 58 0 54 30z" fill="#fff"/><path d="M40 30c-4-14 0-18 3-2zM60 30c4-14 0-18-3-2z" fill="#ffb3c1"/><circle cx="50" cy="60" r="33" fill="#dfe8f2"/><circle cx="50" cy="59" r="26" fill="#fff"/>' + eyes(58, 11, 6.5) + blush(67, 17) + '<path d="M48 65h4l-2 2.500z" fill="#ff7d8e"/>' + smile(70, 4) + '<path d="M29 48q6-13 19-15" fill="none" stroke="#9fd4ff" stroke-width="4" stroke-linecap="round" opacity=".9"/><circle cx="50" cy="59" r="26" fill="#8ecbff" opacity=".14"/><path d="M26 86h48v14H26z" fill="#ff8a3c"/>',
    // tiger
    bg('#0f6b4f', '#178a66') + '<circle cx="25" cy="34" r="11" fill="#f5a623"/><circle cx="75" cy="34" r="11" fill="#f5a623"/><circle cx="25" cy="34" r="5.500" fill="#5a2c12"/><circle cx="75" cy="34" r="5.500" fill="#5a2c12"/><ellipse cx="50" cy="59" rx="34" ry="30" fill="#ffb833"/><path d="M47 30h6l-3 14zM36 32l5 1 0 10zM64 32l-5 1 0 10zM16 54l13 3-13 3zM84 54l-13 3 13 3zM18 67l12 0-10 6zM82 67l-12 0 10 6z" fill="#3a1d10"/><ellipse cx="50" cy="73" rx="16" ry="11" fill="#fff6e3"/>' + eyes(56, 14) + '<path d="M45 65h10l-5 5.500z" fill="#e0526a"/><path d="M42 74q4 4 8 0 4 4 8 0" fill="none" stroke="#3a1d10" stroke-width="2.400" stroke-linecap="round"/><path d="M44 77l2 4 2-3zM56 77l-2 4-2-3z" fill="#fff"/>',
    // little dragon
    bg('#8c2f1b', '#b0452a') + '<path d="M30 34C20 28 18 16 24 10c2 9 8 12 14 16zM70 34c10-6 12-18 6-24-2 9-8 12-14 16z" fill="#ffd75e"/><path d="M50 14l6 12H44z" fill="#f5733c"/><path d="M50 26c21 0 33 13 33 30 0 16-13 28-33 28S17 72 17 56c0-17 12-30 33-30z" fill="#2fae8f"/><path d="M28 66c4-7 12-9 22-9s18 2 22 9c0 11-10 18-22 18s-22-7-22-18z" fill="#c9f3d8"/>' + eyes(48, 17, 8) + '<circle cx="43" cy="65" r="2" fill="#1f6d5a"/><circle cx="57" cy="65" r="2" fill="#1f6d5a"/><path d="M38 72q12 8 24 0" fill="none" stroke="#1f6d5a" stroke-width="2.600" stroke-linecap="round"/><path d="M42 74l2.500 5 2.500-3.500z" fill="#fff"/><path d="M15 58L4 50l3 11-5 6 14 1zM85 58l11-8-3 11 5 6-14 1z" fill="#ffb03a"/>',
    // frog king
    bg('#4b2e83', '#6643a8') + '<circle cx="30" cy="40" r="14" fill="#63c24c"/><circle cx="70" cy="40" r="14" fill="#63c24c"/><ellipse cx="50" cy="62" rx="36" ry="25" fill="#74d35b"/><circle cx="30" cy="39" r="9.500" fill="#fff"/><circle cx="70" cy="39" r="9.500" fill="#fff"/>' + eye(31, 40, 6) + eye(69, 40, 6) + blush(63, 25) + '<path d="M29 65q21 15 42 0" fill="none" stroke="#256b22" stroke-width="3" stroke-linecap="round"/><path d="M36 28l-3-18 9 7 8-12 8 12 9-7-3 18z" fill="#ffd040" stroke="#c98a12" stroke-width="1.500"/><circle cx="50" cy="21" r="3" fill="#e2304c"/>',
    // shark hood
    bg('#0c7489', '#1593ac') + '<path d="M50 4c8 6 11 12 11 20H42c0-8 3-14 8-20z" fill="#41617f"/><path d="M50 18c25 0 37 18 37 42v40H13V60c0-24 12-42 37-42z" fill="#557a9d"/><path d="M50 32c17 0 26 12 26 27S66 86 50 86 24 74 24 59s9-27 26-27z" fill="#ffe2c7"/><path d="M24 54c3-14 12-22 26-22s23 8 26 22l-6-7-5 7-5-9-5 8-5-9-5 9-5-8-5 9-5-7z" fill="#fff"/><path d="M34 50c4-6 9-7 14-6M66 50c-4-6-9-7-14-6" stroke="#4a2a18" stroke-width="0" fill="none"/>' + eyes(63, 11, 6.5, '#3a2114') + blush(71, 18) + smile(74, 5, '#8a3b2a') + '<circle cx="24" cy="32" r="3.600" fill="#14202c"/><circle cx="76" cy="32" r="3.600" fill="#14202c"/>',
    // octopus
    bg('#f0a202', '#f8bb3c') + '<path d="M20 74c-8 2-12 12-6 16 5 3 7-3 12-5M80 74c8 2 12 12 6 16-5 3-7-3-12-5M34 80c-4 8-4 14 2 16M66 80c4 8 4 14-2 16" fill="none" stroke="#d9417b" stroke-width="9" stroke-linecap="round"/><path d="M50 14c22 0 33 16 33 35 0 18-11 34-33 34S17 67 17 49c0-19 11-35 33-35z" fill="#ef5b93"/><g fill="#ff94ba"><circle cx="32" cy="29" r="4.500"/><circle cx="42" cy="22" r="2.800"/><circle cx="70" cy="33" r="3.500"/></g><circle cx="36" cy="53" r="11" fill="#fff"/><circle cx="64" cy="53" r="11" fill="#fff"/>' + eye(37, 54, 7) + eye(63, 54, 7) + '<ellipse cx="50" cy="70" rx="5" ry="4" fill="#8d1f4c"/>',
    // star visitor
    bg('#33185c', '#4d2787') + '<path d="M40 28Q38 16 30 14M60 28q2-12 10-14" fill="none" stroke="#4fa3e8" stroke-width="4" stroke-linecap="round"/><path d="M29 6l2.400 5 5.500.700-4 3.800 1 5.500-4.900-2.700-4.900 2.700 1-5.500-4-3.800 5.500-.7zM71 6l2.400 5 5.500.700-4 3.800 1 5.500-4.900-2.700-4.900 2.700 1-5.500-4-3.800 5.500-.7z" fill="#ffe15a"/><path d="M50 26c22 0 35 11 35 27 0 17-16 31-35 31S15 70 15 53c0-16 13-27 35-27z" fill="#7cc7ff"/><path d="M24 40q8-9 20-9" fill="none" stroke="#c9e9ff" stroke-width="4" stroke-linecap="round"/><g fill="#3f86c9"><circle cx="46" cy="38" r="1.800"/><circle cx="52" cy="35" r="1.800"/><circle cx="57" cy="39" r="1.800"/></g>' + eyes(56, 17, 9.5, '#241347') + blush(68, 25, '#ff8fc0') + '<path d="M43 70q7 8 14 0z" fill="#241347"/><path d="M34 82h32v18H34z" fill="#ff5fa2"/>'
  ];
  return L.map(s => `<svg viewBox="0 0 100 100" aria-hidden="true">${s}</svg>`);
})();
// what is in the round frame: a cartoon, a picture, or the first letter of the name
const avPic = v => v[0] === 'p' && TOONS[v.slice(1) - 1] || (v[0] === 's' || v[0] === 'u' ? `<img src="/img/${esc(v.slice(1))}" alt="">` : '');
const avBox = v => `<div class="ava avI" data-raw>${avPic(v || '') || first(ME.name)}</div>`;
// a photo becomes a small square of its middle
async function square(file) {
  const u = URL.createObjectURL(file), i = new Image(); try { i.src = u; await new Promise((ok, no) => { i.onload = ok; i.onerror = no; }); const m = Math.min(i.naturalWidth, i.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 320; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 320, 320); g.drawImage(i, (i.naturalWidth - m) / 2, (i.naturalHeight - m) / 2, m, m, 0, 0, 320, 320); return c.toDataURL('image/jpeg', .85); } finally { URL.revokeObjectURL(u); }
}
async function openAvatar() {
  let l = []; try { l = (await api('avatars')).l; } catch (e) { return fail(e); } if (!ME) return;
  const all = [...l.map(i => 's' + i), ...TOONS.map((_, i) => 'p' + (i + 1))];
  show(`${pageTop('换头像')}<div class="avN">${avBox(ME.av)}</div><div class="avU"><label class="btn">拍照<input type="file" accept="image/*" capture="user" id="avC"></label><label class="btn alt">从相册选<input type="file" accept="image/*" id="avF"></label></div><div class="sub avT">PK 的时候，别人会看到你的头像和照片。</div>${ME.avh ? '<div class="sub avT"><b>你现在的照片别人还看不到。要给大家看，请再放一次。</b></div>' : ''}
    <h3>选一个卡通</h3><div class="avG">${all.map(v => `<button data-av="${v}" class="avI ${v === ME.av ? 'on' : ''}">${avPic(v)}</button>`).join('')}<button data-av="" class="avI ${ME.av ? '' : 'on'}"><b data-raw>${first(ME.name)}</b></button></div>`, true); $('pgX').onclick = goBack;
  let run = false; const set = async b => { if (run) return; run = true; try { apply(await api('setAvatar', b)); openAcc(); tip('头像换好了'); } catch (e) { fail(e); } run = false; };
  document.querySelectorAll('[data-av]').forEach(b => b.onclick = () => set({ p: b.dataset.av }));
  ['avC', 'avF'].forEach(k => $(k).onchange = async () => { const f = $(k).files[0]; if (!f || run) return; let d; try { d = await square(f); } catch (e) { $(k).value = ''; return say('这张图片不能用，请换一张'); } set({ data: d }); });
}
async function openAvAdmin() {
  let l; try { l = (await api('avatars')).l; } catch (e) { return fail(e); } editing = true;
  show(`<h2>头像图片</h2><div class="d">放在这里的图片，全部玩家换头像时都可以选，最多 40 张。请用你有权用的图片。</div><div class="avG">${l.map(i => `<div class="avI"><img src="/img/${esc(i)}" alt=""><button class="btn" data-x="${esc(i)}" aria-label="删除">×</button></div>`).join('')}</div>${l.length ? '' : '<div class="sub">还没有放图片。玩家现在可以选 12 个 Luxora 卡通。</div>'}<div class="res" id="avM"></div><div class="row"><button class="btn alt" id="avX">返回</button><label class="btn avL">加图片<input type="file" accept="image/*" multiple id="avA"></label></div>`);
  const put = async n => { await api('saveAvatars', { l: n }); openAvAdmin(); };
  $('avX').onclick = openPanel; document.querySelectorAll('[data-x]').forEach(b => twice(b, '删除？', () => put(l.filter(i => i !== b.dataset.x)).catch(fail)));
  $('avA').onchange = async () => { const fs = [...$('avA').files].slice(0, 40 - l.length); if (!fs.length) { if (l.length >= 40) $('avM').textContent = '最多 40 张'; return; } $('avM').textContent = '上传中…'; const n = [...l]; let bad = 0; for (const f of fs) try { n.push((await api('upload', { data: await square(f) })).id); } catch (e) { bad++; } try { await put(n); } catch (e) { return fail(e); } if (bad) say(`有 ${bad} 张不能用`); };
}
// level: one draw is one XP; it is only for show and gives nothing
const lvAt = l => 5 * l * (l + 1); // XP at which level l is finished
function level() { const xp = Object.values(ME.stats).reduce((s, x) => s + (x.total || 0), 0); let l = 1; while (xp >= lvAt(l)) l++; return { xp, l, lo: lvAt(l - 1), hi: lvAt(l) }; }
const AIC = { log: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>', top: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.500 5M17 6h3c0 3-1 5-3.500 5M12 14v4M8 20h8"/>', safe: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7.500a4 4 0 0 1 8 0V10M12 14v2.500"/>', tr: '<path d="M4 8.500h15M15 4.500l4 4-4 4M20 15.500H5M9 11.500l-4 4 4 4"/>', pk: '<path d="M4 4l11 11M20 4L9 15M6 13l5 5M18 13l-5 5M5 19l2.500-2.500M19 19l-2.500-2.500"/>', all: '<path d="M12 3.500l2.600 5.300 5.900.8-4.300 4.100 1 5.800-5.200-2.800-5.200 2.800 1-5.800-4.300-4.100 5.900-.8z"/>', app: '<rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M12 7v6M9.500 11l2.500 2.500 2.500-2.500M10.500 18h3"/>', set: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>' };
const aic = k => `<svg viewBox="0 0 24 24">${AIC[k]}</svg>`;
function openAcc() {
  if (!ME) return askLogin(); fromAcc = false; const v = level(), kept = ME.bag.filter(b => b.safe).length;
  const btn = (k, id, t, n) => `<button id="${id}">${aic(k)}<span>${t}</span>${n ? `<i class="dot">${n}</i>` : ''}</button>`;
  show(`<div class="mH"><div class="mU"><button id="mAv" aria-label="换头像">${avBox(ME.av)}<i><svg viewBox="0 0 24 24"><path d="M4 8h3.500l1.500-2.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/></svg></i></button><div><h2 data-raw>${esc(ME.name)}</h2><span class="mI">用户名：${esc(ME.id)} · ${{ main: 'Main', master: 'Master', user: '玩家' }[ME.role]}</span></div></div>
      <div class="mL"><div class="li"><b class="mB" data-raw>Lv ${v.l}</b><span>还差 ${v.hi - v.xp} XP 升级</span></div><div class="mP"><i style="width:${(v.xp - v.lo) / (v.hi - v.lo) * 100}%"></i></div><div class="li"><b data-raw>${v.xp} XP</b><small>抽 1 次得 1 XP</small><b data-raw>${v.hi} XP</b></div></div></div>
    <div class="mG"><span>我的积分</span><strong>${fmt(ME.pts)}</strong><div><button class="btn" id="mDay">每日盲盒</button><button class="btn alt" id="mRain">红包</button></div></div>
    <div class="m2"><button id="mInv"><b>邀请好友 ›</b><span>一起来玩</span></button><button id="accBag"><b>我的仓库 ›</b><strong>${ME.bag.length} 件</strong></button></div>
    <div class="mM"><div class="li"><b class="mT">更多功能</b><button class="btn alt" id="mGrp">社群</button></div><div class="m4">${btn('log', 'mLog', '抽奖记录')}${btn('top', 'mTop', '我的战利品')}${btn('safe', 'mSafe', '保险箱', kept)}${btn('tr', 'mTr', '交易', ME.trd)}${btn('pk', 'mPk', 'PK', ME.inv)}${btn('all', 'mAll', '大家中的 SP')}${btn('app', 'mApp', '下载 App')}${btn('set', 'mSet', '设置')}</div></div>
    <div class="sub mE">只用虚拟积分，不能提现</div>`, true); $('modal').classList.add('mine'); navAt('acc'); again = openAcc;
  const go = (id, f) => { $(id).onclick = () => { fromAcc = true; f(); }; }, tab = cat => () => { hide(); const t = document.querySelector(`[data-c="${cat}"]`); if (t) t.click(); scrollTo(0, 0); };
  go('mDay', () => $('pkDay').onclick()); go('mRain', () => $('pkRain').onclick()); go('mInv', () => $('pkInv').onclick()); go('mGrp', () => $('pkGrp').onclick());
  go('mLog', openMyLog); go('mTop', openTop); go('mSet', openSet); go('mAv', openAvatar); $('accBag').onclick = () => openBag(); $('mSafe').onclick = () => openBag(true); $('mAll').onclick = () => openFeed(); $('mApp').onclick = () => $('installBtn').onclick(); $('mTr').onclick = tab('交易'); $('mPk').onclick = tab('卡牌');
}
$('accBtn').onclick = openAcc;
async function openMyLog() {
  let l; try { l = (await api('myLog')).l; } catch (e) { return fail(e); }
  show(`${pageTop('抽奖记录')}<div class="d">你最近 100 次按的抽奖。</div><div id="mlL">${l.length ? '' : '<div class="res">还没有记录</div>'}</div>`, true); $('pgX').onclick = goBack;
  pieces($('mlL'), l, r => `<div class="hc"><div class="hh"><div><b data-raw>${esc(nm({ n: r.n, en: r.en }))}</b><small>${ago(r.at)}</small></div><b>抽 ${r.k} 次</b></div><div class="mR"><span>用了 ${fmt(r.s)} 积分</span><span>抽到 ${fmt(r.w)} 积分的奖品</span></div>${r.x.length ? `<div class="mX">${r.x.map(x => `<div class="tile w${x.t}"><em class="wT">${x.t}</em>${pic2(x)}<small data-raw>${esc(nm(x))}</small></div>`).join('')}</div>` : ''}</div>`, 0, 20);
}
function openTop() {
  const l = ME.bag.filter(b => b.t === 'SP' || b.t === 'A'), part = t => { const q = l.filter(b => b.t === t); return q.length ? `<div class="li" style="margin-top:14px"><b class="tr t${t}" data-raw>${t}</b><b class="trV">${q.length} 个，${fmt(sumV(q))} 积分</b></div>${trPics(q)}` : ''; };
  show(`${pageTop('我的战利品')}<div class="d">仓库和保险箱里的 SP 和 A 都在这里。</div>${part('SP')}${part('A')}${l.length ? '' : '<div class="res">还没有 SP 和 A</div>'}`, true); $('pgX').onclick = goBack;
}
function openSet() {
  const night = themeNow() === 'night', row = (t, b) => `<div class="mS"><b>${t}</b>${b}</div>`;
  show(`${pageTop('设置')}${row('语言', flags())}${row('夜间模式', `<button class="btn alt" id="sTh">${night ? '开' : '关'}</button>`)}${row('音乐', `<button class="btn alt" id="sMu">${$('musBtn').getAttribute('aria-pressed') === 'true' ? '开' : '关'}</button>`)}${ME.role === 'main' ? '' : row('密码', '<button class="btn alt" id="chpw">改密码</button>')}<div class="row"><button class="btn" id="logout">登出</button></div>`, true); $('pgX').onclick = goBack;
  $('sTh').onclick = () => { $('themeBtn').click(); fromAcc = true; openSet(); }; $('sMu').onclick = () => { $('musBtn').click(); openSet(); };
  $('logout').onclick = async () => { try { await api('logout'); location.reload(); } catch (e) { fail(e); } };
  if ($('chpw')) $('chpw').onclick = () => {
    show(`<h2>改密码</h2><label class="f">旧密码<input id="op" type="password"></label><label class="f">新密码（最少 6 个字）<input id="np" type="password"></label><div class="row"><button class="btn alt" id="cX">取消</button><button class="btn" id="cOk">保存</button></div>`);
    $('cX').onclick = openSet; $('cOk').onclick = async () => { try { await api('password', { old: $('op').value, pw: $('np').value }); hide(); say('密码改好了。'); } catch (e) { fail(e); } };
  };
}
// "download the app" strip on top: gone once installed, back if the app is removed again
let prompt_ = null;
const inApp = matchMedia('(display-mode: standalone)').matches || !!navigator.standalone, ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { return null; } };
function paintGet() {
  $('getApp').hidden = inApp || !!ls('luxora-installed');
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt_ = e; ls('luxora-installed', null); paintGet(); });
addEventListener('appinstalled', () => { prompt_ = null; ls('luxora-installed', '1'); paintGet(); });
paintGet();
$('installBtn').onclick = async () => {
  if (prompt_) { const p = prompt_; prompt_ = null; p.prompt(); try { if ((await p.userChoice).outcome === 'accepted') { ls('luxora-installed', '1'); paintGet(); } } catch (e) {} return; }
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  show(`<h2>下载 Luxora App</h2><div class="d" style="font-size:15px;line-height:1.9">${ios ? '1. 用 Safari 打开这个页面<br>2. 点底部的“分享”按钮<br>3. 选“添加到主屏幕”' : '1. 用 Chrome 打开这个页面<br>2. 点右上角菜单<br>3. 选“安装应用”或“添加到主屏幕”'}</div>
    <div class="ln"><input id="iU" readonly value="${esc(location.origin)}"><button class="btn alt" id="iC">复制网址</button></div><div class="row"><button class="btn alt" id="iX">关闭</button></div>`);
  $('iX').onclick = hide; $('iC').onclick = async () => { try { await navigator.clipboard.writeText(location.origin); } catch (e) { $('iU').select(); document.execCommand('copy'); } $('iC').textContent = '已复制'; };
};

// ---------- PK rooms
async function loadRooms(name, body) {
  if (!ME) return; const j = await api(name || 'rooms', body); ROOMS = j.rooms; SHOP.pk = j.pk; if (j.id && openRm) openRm = j.id; else if (openRm.startsWith('row:')) { const m = ROOMS.find(r => 'row:' + r.row === openRm && r.mine && r.st === 'wait'); if (m) openRm = m.id; } /* back at my own table: stay with that game to its end */ apply(j); renderGrid(); paintRoom();
  ROOMS.forEach(r => { if (r.mine && r.st === 'wait') waited.add(r.id); });
  const d = ROOMS.find(r => r.st === 'done' && waited.has(r.id) && !seenRm.has(r.id)); if (d && openRm !== d.id) roomNote(d); // a small note, never a screen by itself; only for a game this player was waiting for since the app was opened; an old game never comes back
  return j;
}
const waited = new Set();
// the table of a PK row that this player is at, or the oldest one with a free number
const asked = x => ROOMS.some(r => r.row === x.id && r.st === 'wait' && r.invited && !r.mine); // tables you are invited to come first
const rowWait = x => { const l = ROOMS.filter(r => r.row === x.id && r.st === 'wait'); return l.find(r => r.mine) || l.find(r => r.invited && r.can) || l.filter(r => r.can).pop(); };
const roomCards = () => ROOMS.filter(r => r.pick || (!r.row && r.st === 'wait')) /* finished games are gone, except a prize still to spin */ .slice(0, 8).map(r => `<div class="card pk rm" data-room="${esc(r.id)}"><div class="pki">⚔️</div><div style="flex:1;min-width:0"><div class="name"><span data-raw>${esc(nm({ n: r.name, en: r.en }))}</span></div><div class="desc">${r.kind === 'lot' ? `每人 ${fmt(r.cost)} 积分，赢的拿 SP` : isShare(r.kind) ? r.kind === 'luck' ? `每人 ${fmt(r.cost)} 积分，人人都有奖品` : `每人 ${fmt(r.cost)} 积分，大家平分奖品` : r.kind === 'rank' ? `每人 ${fmt(r.cost)} 积分，人人有奖` : r.prizes.length ? `每人 ${fmt(r.cost)} 积分，赢的转奖品` : `每人 ${fmt(r.cost)} 积分，赢的拿 ${fmt(r.cost * r.size)}`}</div>${r.st === 'wait' ? seatRow(r.size, r.seats) : ''}</div><div class="rs2"><b>${r.seats.length}/${r.size}</b><small>${r.pick ? '去转奖品' : r.st === 'done' ? '已结束' : r.mine ? '等人齐' : r.invited ? '邀请你' : '可以参加'}</small></div></div>`).join('');
let openRow = '';
const tip = t => { const old = $('toast'); if (old) old.remove(); const o = document.createElement('div'); o.id = 'toast'; o.textContent = t; document.body.appendChild(o); setTimeout(() => o.remove(), 4000); };
function roomNote(r) {
  seenRm.add(r.id); const me = r.seats.find(s => s.me), top = r.seats.find(s => s.win), old = $('toast'); if (old) old.remove(); if (!me) return;
  if (r.got) spun.add(r.id);
  const o = document.createElement('div'); o.id = 'toast';
  o.innerHTML = `<div><b>PK 开奖了</b><span>${isShare(r.kind) ? !me.l.length ? '这次没有拿到奖品' : `你分到 ${me.l.length} 个奖品，一共 ${worth(me)} 积分` : r.kind === 'rank' ? `<span>你拿到 ${me.pz.t}：</span><span>${esc(nm(me.pz))}</span>` : me.win ? r.pick ? '你赢了！可以转奖品' : `你赢了！+${fmt(r.cost * r.size)} 积分` : `<span data-raw>${esc(top.name)}</span> <span>赢了</span>`}</span></div><button class="btn">看结果</button>`;
  o.querySelector('button').onclick = () => { o.remove(); if (!busy) openRoom(r.id); }; document.body.appendChild(o); setTimeout(() => o.remove(), 8000);
}
function openRoom(id) { if (!ME) return askLogin(); wording = false; openId = ''; editing = false; openRm = id; openRow = id.startsWith('row:') ? id.slice(4) : ''; rdAt = 0; rmTab = ''; show('<div id="room"></div>', true); paintRoom(); loadRooms().catch(() => {}); }
// numbers with different chances: one line above them says which are good and which cannot win
let wording = false;
// Main types the words of a duel right in its room; players never see the pen
function editWords(row) {
  const box = $('room'), x = SHOP.pk.rows.find(q => q.id === row); if (!box || !x || !ME || ME.role !== 'main') return; wording = true;
  const en = LANG === 'en', v = { n: en ? x.en : x.n, d: en ? x.de : x.d, ct: en ? x.cte : x.ct };
  box.innerHTML = `<h2>改字</h2><label class="f">名字<input id="wN" maxlength="40" value="${esc(v.n || '')}"></label><label class="f">房间里的说明（不填就用原本的）<textarea id="wD" rows="3" maxlength="${en ? 200 : 120}">${esc(v.d || '')}</textarea></label>
    <div class="cvE"><div class="duel" id="wV"></div><label class="f" style="flex:1">封面的字（可以不填）<input id="wC" maxlength="${en ? 40 : 24}" value="${esc(v.ct || '')}"></label></div>
    <div class="row"><button class="btn alt" id="wX">取消</button><button class="btn" id="wOk">保存</button></div>`;
  const see = () => { $('wV').innerHTML = pkCover({ ...x, ct: $('wC').value, cte: '' }); }; see(); $('wC').oninput = see;
  $('wX').onclick = () => { wording = false; paintRoom(); };
  $('wOk').onclick = async () => { $('wOk').disabled = true; try { const b = { id: row, lang: LANG, n: $('wN').value, d: $('wD').value, ct: $('wC').value }; await loadRooms('pkText', b); wording = false; paintRoom(); } catch (e) { if ($('wOk')) $('wOk').disabled = false; fail(e); } };
}
function seatLine(r) {
  if (!r.so) return ''; const rank = r.kind === 'rank', en = LANG === 'en', e = 100 / r.size, g = new Map();
  r.so.forEach((v, i) => { const w = v <= 0 ? en ? 'cannot win' : '不会中' : v >= 100 ? en ? 'always wins' : '一定中' : Math.abs(v - e) < 0.5 ? en ? 'average chance' : '机会一般' : v > e ? en ? 'high chance' : '机会大' : en ? 'low chance' : '机会小'; g.set(w, [...(g.get(w) || []), i + 1]); });
  return `<div class="so" data-raw>${rank ? en ? 'SP: ' : 'SP：' : ''}${[...g].map(([w, l]) => en ? `No. ${l.join(', ')} ${w}` : `${l.join('、')} 号${w}`).join(en ? '; ' : '，')}${en ? '.' : '。'}</div>`;
}
// rounds that were played at this duel
let LOG = { row: '', no: '', l: [] }, rdAt = 0, rmTab = '';
const loadLog = async (row, no) => { if (LOG.busy) return; LOG.busy = 1; try { const { l } = await api('pkLog', { row }); LOG = { row, no, l }; paintRoom(); } catch (e) { LOG = { row, no, l: [] }; } };
const pic2 = x => x.img ? `<img src="/img/${esc(x.img)}" alt="">` : `<span class="te">${esc(x.e || '🎁')}</span>`;
const oldText = g => { const t = g.s.find(s => s.win); if (t.l) return `<span data-raw>${esc(t.name)}</span> <span>${g.s.some(s => +worth(s) > +worth(t)) ? `赢了 ${worth(t)} 积分` : `分到最多：${worth(t)} 积分`}</span>`; return `<span data-raw>${esc(t.name)}</span> ` + (t.z ? `<span>拿到 SP：</span><span>${esc(nm(t.z))}</span>` : g.z ? `<span>转到：</span><span>${esc(nm(g.z))}</span>` : g.pot ? `<span>赢了 ${fmt(g.pot)} 积分</span>` : '<span>赢了，正在转奖品</span>'); };
const logList = row => { const l = LOG.row === row ? LOG.l : []; return `<div class="rmL">${l.map(g => { const t = g.s.find(s => s.win), z = t.z || g.z, me = g.s.find(s => s.me); return `<div class="rlg"><div class="rlH"><b>第 ${g.k} 轮</b><time>${ago(g.at)}</time></div><div class="rlS" ${t.l ? 'hidden' : ''}>${[...g.s].sort((a, b) => a.s - b.s).map(s => `<span class="${s.win ? 'w' : ''}"><i class="pl avI" style="background:${hue(s.name)}" data-raw>${s.av && avPic(s.av) || first(s.name)}</i><em data-raw>${s.s}</em><b data-raw>${esc(s.name)}</b>${s.win ? ' 🏆' : ''}</span>`).join('')}</div>${z ? `<div class="rlZ">${pic2(z)}<span data-raw>${esc(nm(z))}</span><b>${fmt(z.v)} 积分</b></div>` : g.pot ? `<div class="rlZ"><b>赢了 ${fmt(g.pot)} 积分</b></div>` : ''}${t.l ? [...g.s].sort((a, b) => b.win - a.win || a.s - b.s).map(s => `<div class="lkR"><i class="pl avI" style="background:${hue(s.name)}" data-raw>${s.av && avPic(s.av) || first(s.name)}</i><div><div class="rlH"><b>${s.win ? '🏆 ' : ''}<span data-raw>${esc(s.name)}</span></b><span>一共 <b>${worth(s)} 积分</b></span></div><div class="chL">${s.l.map(x => chip(x.c)).join('')}</div></div></div>`).join('') : ''}</div>`; }).join('') || '<div class="sub">还没有对战记录</div>'}</div>`; };
const worth = s => fmt(+(s.l.reduce((a, x) => a + x.v, 0) + (s.add || 0)).toFixed(2)); // what a player got: prizes, plus the points that brought a winner up to the promised least
const gotText = s => s.l.length ? `${s.l.length} 个，${worth(s)} 积分` : '没有奖品';
const shareList = seats => `<div class="rmL">${[...seats].sort((a, b) => !!b.me - !!a.me || a.s - b.s).map(s => `<div class="rlg"><div class="rlH"><b><span data-raw>${esc(s.name)}</span>${s.me ? ' <span>（我）</span>' : ''}</b><b>${gotText(s)}</b></div>${s.add ? `<div class="d" style="margin:0 0 8px">保底补 ${fmt(s.add)} 积分</div>` : ''}<div class="shG">${s.l.map(x => `<div>${chip(x.c)}${pic2(x)}<span>${esc(nm(x))}</span><b>${fmt(x.v)}</b></div>`).join('')}</div></div>`).join('')}</div>`;
const roomPrizes = (r, rank) => r.prizes.length ? `<div class="pz rmP"><div class="rmI">${r.kind === 'lot' ? '每场从 SP、A、B、C 各抽 1 个。SP 给赢的人，A、B、C 每个随机给一个人，所以有人拿几个，有人会没有。' : r.kind === 'luck' ? `从下面 ${r.prizes.length} 种奖品里随机出。赢的最少拿 ${r.top} 个，总积分最多，最少 ${fmt(r.base)} 积分；其他人每人 ${r.low} 个。` : r.kind === 'share' ? `从下面 ${r.prizes.length} 种奖品里随机出，每人 ${r.low} 个。` : rank ? r.prizes.length > r.size ? '每人随机拿一个，人人有奖。同一种有几个，每轮随机出 1 个。' : '每人随机拿一个，人人有奖。' : `每一轮从 ${r.prizes.length} 个奖品里转出 1 个。`}${rank ? '' : ' <small>机会各不同</small>'}</div><div class="rmG ${r.prizes.length === 4 ? 'g4' : ''}">${r.prizes.map((x, i, l) => `<div><div class="pw">${pic2(x)}${isShare(r.kind) ? chip(signs(l)[i]) : x.t ? `<em class="tr t${x.t}">${x.t}</em>` : ''}</div><span>${esc(nm(x))}</span><b>${fmt(x.v)} 积分</b></div>`).join('')}</div></div>` : `<div class="pz rmP"><div class="res">赢的人拿走 ${fmt(r.cost * r.size)} 积分</div></div>`;
function paintRoom() {
  const box = $('room'); if (!box || !openRm || spinning || wording) return;
  let r = ROOMS.find(x => x.id === openRm); const k = SHOP.pk;
  if (!r && openRm.startsWith('row:')) { const x = k.rows.find(q => 'row:' + q.id === openRm); if (x) r = rowWait(x) || { id: '', row: x.id, kind: x.kind, name: x.n, en: x.en, cost: x.cost, size: x.size, top: isShare(x.kind) ? x.tl[0] : 0, low: isShare(x.kind) ? x.tl[1] : 0, base: isShare(x.kind) ? x.tl[2] : 0, so: x.so, st: 'wait', can: true, prizes: x.prizes, seats: [], wait: [], open: x.size }; }
  if (!r) { // the table is gone: go on with a new one of the same duel, or back to the list when the duel itself is gone
    const again = !openRm.startsWith('row:') && k.rows.some(q => q.id === openRow); if (again) { openRm = 'row:' + openRow; paintRoom(); } else hide(); tip(again ? '刚才那一桌已经关了，这是新的一桌' : '这个对战已经拿掉了'); return;
  }
  openRow = r.row || '';
  const rank = r.kind === 'rank', share = isShare(r.kind), live = r.st === 'done' && !seenRm.has(r.id), over = r.st === 'done' && !live, top = r.seats.find(s => s.win), pic = [k.img1, k.img2], label = n => (n < 3 ? (LANG === 'en' && k['en' + n] || k['n' + n]) : '') || n + ' 号';
  const own = r.row && k.rows.find(q => q.id === r.row), note = own ? nm({ n: own.d, en: own.de }) : '', pen = own && ME && ME.role === 'main' && !over && !live;
  if (live || r.pick || (over && r.got && !spun.has(r.id))) { rdAt = 0; rmTab = ''; } const no = r.no || (own && own.no) || 0; if (r.row && !live && (LOG.row !== r.row || LOG.no !== (own && own.no) + ':' + r.got)) loadLog(r.row, (own && own.no) + ':' + r.got);
  const past = rdAt && LOG.row === r.row && LOG.l.find(g => g.k === rdAt); if (rdAt && !past) rdAt = 0; const at = past ? past.k : no, last = LOG.row === r.row && LOG.l.length ? LOG.l[LOG.l.length - 1].k : no;
  const face = (s, n) => `<i class="av avI" style="background:${hue(s.name)}" data-raw>${s.av && avPic(s.av) || first(s.name)}</i>`, small = over && !rank && !share && r.prizes.length;
  const seatNow = i => { const n = i + 1, s = r.seats.find(q => q.s === n), free = !s && r.can, z = over && rank; return `<button class="seat ${s ? 'in' : ''} ${over && s.win ? 'win' : ''} ${s && s.me ? 'mine' : ''}" data-n1="${n}" ${free ? '' : 'disabled'}><span class="bub ${s ? '' : 'no'} ${over && share ? 'chs' : ''}">${s ? over ? share ? s.l.map(x => chip(x.c)).join('') : s.win ? '🏆' : '✓' : '准备好' : ''}</span>${over && share && s.win ? '<i class="wnr">赢</i>' : ''}<span class="cir">${z ? pic2(s.pz) : s ? face(s) : pic[i] ? `<img src="/img/${esc(pic[i])}" alt="">` : ''}<span class="sn">${z ? s.pz.t : n}</span></span>${z || /^\d 号$/.test(label(n)) ? '' : `<b>${esc(label(n))}</b>`}${s ? `<small><span data-raw>${esc(s.name)}</span>${s.me ? ' <span>（我）</span>' : ''}</small>` : `<small>${free ? '点我选' : '等人选'}</small>`}${z ? `<small class="zp">${fmt(s.pz.v)} 积分</small>` : over && share ? `<small class="zp">${gotText(s)}</small>` : ''}<span class="pod"></span></button>`; };
  const seatOld = i => { const n = i + 1, s = past.s.find(q => q.s === n); return s ? `<div class="seat in ${s.win ? 'win' : ''} ${s.me ? 'mine' : ''}"><span class="bub ${s.l ? 'chs' : ''}">${s.l ? s.l.map(x => chip(x.c)).join('') : s.win ? '🏆' : '✓'}</span>${s.l && s.win ? '<i class="wnr">赢</i>' : ''}<span class="cir">${s.z ? pic2(s.z) : face(s)}<span class="sn">${s.z ? s.z.t : n}</span></span><small><span data-raw>${esc(s.name)}</span>${s.me ? ' <span>（我）</span>' : ''}</small>${s.z ? `<small class="zp">${fmt(s.z.v)} 积分</small>` : s.l ? `<small class="zp">${gotText(s)}</small>` : ''}<span class="pod"></span></div>` : ''; };
  const say1 = over && r.kind === 'lot' ? (m => `<span>${m.win ? '你赢了，拿到 SP！' : m.l.length ? '这次没赢，也有奖品！' : '这次没有拿到奖品'}</span>${m.l.length ? `<br><span>你分到 ${m.l.length} 个奖品，一共 ${worth(m)} 积分</span><br><span>已放进仓库</span>` : ''}`)(r.seats.find(s => s.me) || top) : over && share ? (m => `${r.kind === 'luck' ? `<span>${m.win ? '你赢了，拿多一点！' : '这次没赢，也有奖品！'}</span><br>` : ''}<span>你分到 ${m.l.length} 个奖品，一共 ${worth(m)} 积分</span><br><span>已放进仓库</span>${m.add ? `<br><span>保底补 ${fmt(m.add)} 积分</span>` : ''}`)(r.seats.find(s => s.me) || top) : over ? rank ? `<span>你拿到 ${(r.seats.find(s => s.me) || top).pz.t}：</span><span>${esc(nm((r.seats.find(s => s.me) || top).pz))}</span><br><span>已放进仓库</span>` : resText(r, top) : live ? '开始！' : r.mine ? `等多 ${r.size - r.seats.length} 个人，人齐就开始` : '选一个号码就算参加，选了不能退出';
  const how = note ? `<span>每人 ${fmt(r.cost)} 积分</span><br><span class="nt" data-raw>${esc(note)}</span>` : r.kind === 'lot' ? `付 ${fmt(r.cost)} 积分选一个号码，人齐就开。赢的人拿 SP，A、B、C 随机给，有些人会没有奖品。` : r.kind === 'luck' ? `付 ${fmt(r.cost)} 积分选一个号码，人齐就直接分。人人都有奖品，随机一个人赢，赢的最少拿 ${r.top} 个，其他人每人 ${r.low} 个。` : share ? `付 ${fmt(r.cost)} 积分选一个号码，人齐就直接分，每人拿 ${r.low} 个奖品。` : rank ? `付 ${fmt(r.cost)} 积分选一个号码，人齐就开。每人拿一个奖品。` : r.prizes.length ? `付 ${fmt(r.cost)} 积分选一个号码，人齐就开。开到你的号码，你就转奖品。` : `付 ${fmt(r.cost)} 积分选一个号码，人齐就开。开到你的号码，${fmt(r.cost * r.size)} 积分归你。`;
  const again = over && !r.pick && !(r.got && !spun.has(r.id)), can = !over && !live && r.can && !past, y = $('modal').scrollTop;
  box.innerHTML = `<div class="bxH"><button class="btn alt" id="rmX" aria-label="关闭">‹</button><h2 data-raw>${esc(nm({ n: r.name, en: r.en }))}</h2>${pen ? '<button class="btn alt" id="rmE">✏️ <span>改字</span></button>' : ''}</div>
    <div class="d rmD">${how}</div>${over ? '' : seatLine(r)}
    <div class="seats stage n${r.size}">${Array.from({ length: r.size }, (_, i) => past ? seatOld(i) : seatNow(i)).join('')}</div>
    ${at ? `<div class="rdB"><button id="rdP" ${at > last ? '' : 'disabled'}>‹ 上一轮</button><div class="rdN">第 <b>${at}</b> 轮</div><button id="rdX" ${past ? '' : 'disabled'}>下一轮 ›</button></div>` : ''}
    <div class="res" id="rmRes" style="font-size:18px">${past ? oldText(past) : say1}</div>
    ${r.wait.length && !past ? `<div class="d"><span>还没参加</span>：<span data-raw>${r.wait.map(esc).join('、')}</span></div>` : ''}
    <div class="rmT"><button data-t="" class="${rmTab ? '' : 'on'}">奖品${r.prizes.length ? `（${r.prizes.length}）` : ''}</button><button data-t="log" class="${rmTab ? 'on' : ''}">对战记录</button></div>
    ${rmTab ? logList(r.row) : past && past.s[0].l ? shareList(past.s) : over && share ? shareList(r.seats) : !past && small ? wheel(r) : roomPrizes(r, rank)}
    <div class="rmB">${r.pick && !past && !live ? '<button class="btn" id="rmS">转奖品</button>' : again && !past ? '<button class="btn" id="rmA">再来 PK</button>' : past ? '<button class="btn" id="rdBack">回到现在这一轮</button>' : `<button class="btn" id="rmJ" ${can ? '' : 'disabled'}>${can ? `<span>加入对战</span> <small>${fmt(r.cost)} 积分</small>` : live ? '开始！' : r.mine ? '已参加，等人齐' : '满人了'}</button>`}</div>`;
  $('modal').scrollTop = y;
  $('rmX').onclick = hide; if ($('rmE')) $('rmE').onclick = () => editWords(r.row);
  if (at) { $('rdP').onclick = () => { const g = LOG.l.find(q => q.k < at); if (g) { rdAt = g.k; paintRoom(); } }; $('rdX').onclick = () => { const g = [...LOG.l].reverse().find(q => q.k > at); rdAt = g && g.k < no ? g.k : 0; paintRoom(); }; }
  if ($('rdBack')) $('rdBack').onclick = () => { rdAt = 0; paintRoom(); };
  box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { rmTab = b.dataset.t; paintRoom(); });
  const go = (n, body) => async () => { box.querySelectorAll('button:not(#rmX)').forEach(b => { b.disabled = true; }); try { await loadRooms(n, body); } catch (e) { fail(e); await loadRooms().catch(() => {}); paintRoom(); } };
  const sit = n => go('joinRoom', { ...(r.id ? { id: r.id } : { row: r.row }), n });
  box.querySelectorAll('button[data-n1]').forEach(b => b.onclick = sit(+b.dataset.n1));
  // the big button takes a free number; when the numbers differ, the best one that is left
  if ($('rmJ') && can) { const free = Array.from({ length: r.size }, (_, i) => i + 1).filter(n => !r.seats.some(s => s.s === n)); $('rmJ').onclick = sit(r.so ? free.reduce((a, n) => r.so[n - 1] > r.so[a - 1] ? n : a) : free[0]); }
  if ($('rmA')) { $('rmA').onclick = r.row && SHOP.pk.rows.some(x => x.id === r.row) ? () => openRoom('row:' + r.row) : () => { hide(); CAT = '卡牌'; renderTabs(); renderGrid(); }; }
  if ($('rmS')) $('rmS').onclick = async () => { $('rmS').disabled = true; try { await loadRooms('spinPrize', { id: r.id }); } catch (e) { fail(e); paintRoom(); } };
  if (over && r.got && !spun.has(r.id)) { spinWheel(r, top); return; }
  if (live) r.kind === 'lot' ? spinLot(r) : share ? spinShare(r) : rank ? spinRank(r) : spinRoom(r, top);
}
const spun = new Set(); // prize spins already shown on this screen
const wheel = r => `<div class="cards">${r.prizes.map((x, i) => `<div class="cd ${r.got && spun.has(r.id) ? (r.got === i + 1 ? 'mine' : 'dim') : ''}" data-w="${i + 1}">${pic(x, 60)}<b>${esc(nm(x))}</b><small>${fmt(x.v)} 积分</small></div>`).join('')}</div>`;
const resText = (r, top) => r.prizes.length ? `<span>开出 ${r.out} 号。</span> ` + (r.pick ? '<span>你赢了！按下面转奖品</span>' : r.got && !spun.has(r.id) ? '<span>转奖品中…</span>' : r.got ? `${top.me ? '<span>你转到：</span>' : `<span data-raw>${esc(top.name)}</span> <span>转到：</span>`}<span>${esc(nm(r.prizes[r.got - 1]))}</span>${top.me ? '<br><span>已放进仓库</span>' : ''}` : `<span data-raw>${esc(top.name)}</span> <span>赢了，正在转奖品</span>`) : `<span>开出 ${r.out} 号。</span> ` + (top.me ? `<span>你赢了！+${fmt(r.cost * r.size)} 积分</span>` : `<span data-raw>${esc(top.name)}</span> <span>赢了 ${fmt(r.cost * r.size)} 积分</span>`);
const wait = t => new Promise(k => setTimeout(k, t));
// the light runs round and slows down on the drawn one
async function runLight(sel, size, out) {
  const my = run;
  const steps = size * Math.ceil(16 / size) + out;
  for (let i = 1; i <= steps; i++) { document.querySelectorAll(sel).forEach((e, q) => e.classList.toggle('lit', q === (i - 1) % size)); if (i > steps - 7) __snd.ding(false, i); await wait(70 + Math.pow(i / steps, 5) * 480); if (my !== run) return; }
}
async function spinWheel(r, top) {
  spinning = true; const my = ++run; __snd.start(); await wait(300); if (my === run) await runLight('[data-w]', r.prizes.length, r.got); await wait(600);
  if (my !== run) { spun.add(r.id); return; }
  spun.add(r.id); __snd.end(); spinning = false; if (openRm === r.id) { paintRoom(); if (!heroFor(r) && top.me) __snd.win(); }
}
const prizeBit = x => `<span class="pb">${x.img ? `<img src="/img/${esc(x.img)}" alt="">` : `<span class="te">${esc(x.e || '🎁')}</span>`}</span><b>${esc(nm(x))}</b><small>${fmt(x.v)} 积分</small>`;
// everyone's card runs through the tiers, then they open one by one from the smallest prize up to SP
async function spinRank(r) {
  spinning = true; const my = ++run; seenRm.add(r.id); __snd.start(); const T = ['SP', 'A', 'B', 'C'].slice(0, r.size), el = n => document.querySelector(`[data-n1="${n}"]`), open = new Set();
  const t = setInterval(() => r.seats.forEach(s => { const e = el(s.s); if (e && !open.has(s.s)) e.querySelector('.sn').textContent = T[Math.floor(Math.random() * T.length)]; }), 80);
  await wait(1700);
  for (const s of [...r.seats].sort((a, b) => T.indexOf(b.pz.t) - T.indexOf(a.pz.t))) {
    if (s.win) await wait(500); if (my !== run) { clearInterval(t); return; } open.add(s.s); const e = el(s.s); if (e) { e.querySelector('.sn').textContent = s.pz.t; e.classList.add(s.win ? 'win' : 'stop'); } __snd.ding(s.win, s.s); await wait(900);
  }
  clearInterval(t); if (my !== run) return; __snd.end(); spinning = false; if (openRm === r.id) { paintRoom(); if (!heroFor(r) && r.seats.some(s => s.me && s.win)) __snd.win(); }
}
// C, B, A and last SP: the light runs over the players and stops at the one who gets it
async function spinLot(r) {
  spinning = true; const my = ++run; seenRm.add(r.id); __snd.start(); await wait(600); const el = n => document.querySelector(`[data-n1="${n}"]`);
  for (const t of ['C', 'B', 'A', 'SP']) {
    const s = r.seats.find(q => q.l.some(x => x.t === t)), steps = r.size * Math.ceil((t === 'SP' ? 14 : 7) / r.size) + (s ? s.s : 1); if (!s) continue;
    for (let i = 1; i <= steps; i++) { if (my !== run) return; document.querySelectorAll('[data-n1]').forEach((e, q) => e.classList.toggle('lit', q === (i - 1) % r.size)); await wait(60 + Math.pow(i / steps, 4) * 200); }
    if (my !== run) return; const e = el(s.s); if (e) { const b = e.querySelector('.bub'); if (!b.dataset.c) { b.dataset.c = 1; b.innerHTML = ''; b.classList.add('chs'); } b.innerHTML += chip(s.l.find(x => x.t === t).c); if (t === 'SP') e.classList.add('win'); } __snd.ding(t === 'SP', s.s); await wait(t === 'SP' ? 1200 : 650);
  }
  if (my !== run) return; __snd.end(); spinning = false; if (openRm === r.id) { paintRoom(); if (!heroFor(r) && r.seats.some(s => s.me && s.win)) __snd.win(); }
}
// no draw here: as soon as everyone is in, the prizes are handed out and shown
async function spinShare(r) {
  spinning = true; const my = ++run; seenRm.add(r.id); await wait(500); if (my !== run) return; spinning = false; if (openRm === r.id) { paintRoom(); if (!heroFor(r) && r.seats.some(s => s.me)) __snd.win(); }
}
async function spinRoom(r, top) {
  spinning = true; const my = ++run; seenRm.add(r.id); __snd.start();
  
  await wait(700); if (my === run) await runLight('[data-n1]', r.size, r.out); await wait(500); if (my !== run) return; __snd.end(); spinning = false; if (openRm === r.id) { paintRoom(); if (!heroFor(r) && top.me) __snd.win(); }
}
setInterval(() => { if (ME && !busy && !document.hidden && (openRm || CAT === '卡牌' || $('rmList') || ROOMS.some(r => r.mine && r.st === 'wait'))) loadRooms().then(() => { if ($('rmList')) paintRoomAdmin(); }).catch(() => {}); }, 3000);
async function openRoomAdmin() {
  let list; try { list = (await api('users')).users.filter(u => u.ok); await loadRooms(); } catch (e) { return fail(e); }
  editing = true; list = [{ id: 'main', name: ME.name, pts: ME.pts }, ...list];
  show(`<h2>PK 房间</h2><div class="d">创建的房间会一直在，玩完自动开新的一场，也会放进 PK 设置。</div><div class="d">选好玩家，他们会看到邀请，自己选号码才算参加，才会扣积分。没有选满的位子，谁都可以进。号码的机会跟着 PK 设置。</div>
    <div class="pr"><label class="f">房间名字<input id="mN" maxlength="24"></label><label class="f">每人多少积分<input id="mC" inputmode="decimal" value="10"></label>
      <div class="f">几个人玩</div><div class="rq" style="grid-template-columns:repeat(3,1fr)">${[2, 3, 4].map(n => `<button class="btn ${n === 4 ? '' : 'alt'}" data-n="${n}">${n} 人</button>`).join('')}</div>
      <label class="f">赢的人拿什么<select id="mP"><option value="">大家的积分</option>${SHOP.pk.rows.filter(q => q.prizes.length).map(q => `<option value="${esc(q.id)}">${isShare(q.kind) ? modeTag(q) : q.kind === 'rank' ? '人人有奖' : '转奖品'}：${esc(nm(q))}</option>`).join('')}</select></label>
      <div class="f">选玩家 <span id="mK"></span></div><div class="pick">${list.map(u => `<label><input type="checkbox" value="${esc(u.id)}"><span data-raw>${esc(u.name)} <small>${esc(u.id)}</small></span><b>${fmt(u.pts)}</b></label>`).join('')}</div>
      <div class="row"><button class="btn" id="mOk">创建房间</button></div></div>
    <h2 style="margin:14px 0 8px">现在的场次</h2><div class="d">这里删的只是这一场。要整个房间拿掉，去 PK 设置删。</div><div id="rmList"></div><div class="row"><button class="btn alt" id="mX">返回</button></div>`);
  let size = 4; const boxes = [...document.querySelectorAll('.pick input')], on = () => boxes.filter(b => b.checked).map(b => b.value);
  const count = () => { const n = on().length; $('mK').textContent = `${n} / ${size}`; boxes.forEach(b => { b.disabled = !b.checked && n >= size; }); };
  boxes.forEach(b => b.onchange = count); count(); paintRoomAdmin();
  document.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { if (on().length > b.dataset.n) return say('选的玩家比位子多'); size = +b.dataset.n; document.querySelectorAll('[data-n]').forEach(q => q.classList.toggle('alt', q !== b)); count(); });
  $('mP').onchange = () => { const q = SHOP.pk.rows.find(x => x.id === $('mP').value), one = q && (q.kind === 'rank' || isShare(q.kind)); if (one) { size = q.size; $('mC').value = q.cost; } document.querySelectorAll('[data-n]').forEach(b => { b.classList.toggle('alt', +b.dataset.n !== size); b.disabled = !!one; }); count(); };
  $('mX').onclick = openPanel;
  $('mOk').onclick = async () => { try { await loadRooms('addRoom', { name: $('mN').value, cost: num($('mC').value), prizes: $('mP').value, size, inv: on() }); boxes.forEach(b => { b.checked = false; }); $('mN').value = ''; count(); paintRoomAdmin(); say('房间创建好了。会一直在 PK 那边，要改就去 PK 设置。'); api('me').then(apply).catch(() => {}); } catch (e) { fail(e); } };
}
function paintRoomAdmin() {
  const box = $('rmList'); if (!box || box.querySelector('[data-arm]')) return;
  box.innerHTML = ROOMS.map(r => `<div class="pr"><b data-raw>${esc(r.name)}</b> <span>${r.st === 'done' ? '已结束' : '等待中'}</span><div class="sub">每人 ${fmt(r.cost)} 积分 · ${r.seats.length}/${r.size}</div><div>${r.seats.map(s => `<div class="${s.win ? 'pos' : ''}"><span data-raw>${esc(s.name)}</span> <b>${s.pz ? s.pz.t : s.s}</b>${s.win ? ' 🏆' : ''}</div>`).join('')}${r.wait.map(n => `<div class="sub"><span data-raw>${esc(n)}</span> <span>还没参加</span></div>`).join('')}</div><div class="row"><button class="btn alt" data-close="${esc(r.id)}">${r.st === 'wait' ? '删除房间，退回积分' : '删除'}</button></div></div>`).join('') || '<div class="d">还没有房间。</div>';
  box.querySelectorAll('[data-close]').forEach(b => b.onclick = async () => { try { await loadRooms('delRoom', { id: b.dataset.close }); paintRoomAdmin(); } catch (e) { fail(e); } });
}

// ---------- back office
$('adminBtn').onclick = openPanel;
function openPanel() {
  if (ME.role === 'master') return openUsers('user');
  editing = false;
  const card = (id, t, d) => `<button class="btn alt pn" id="${id}">${t}<span>${d}</span></button>`;
  show(`<h2>后台 · Main</h2><div class="d">你是最高级，全部都可以控制。</div>
    ${ME.noVolume ? '<div class="warn">还没有加 Volume：每次更新，户口、积分和设置都会清空。请在 Railway 给 luxora 加 Volume，路径填 /data。</div>' : ''}
    ${card('pnR', '数据报表', '每天几个人玩、登录、玩几次、输赢多少分')}${card('pnU', '用户户口', '开户口、放积分、扣积分、停用')}${card('pnZ', '安全', '谁登录了 Main、谁试错密码')}${card('pnB', '盲盒和机率', '奖品、机率、保底、价钱、图片（只有 Main）')}${card('pnF', '节日气氛', '圣诞、新年、开斋节、屠妖节等，自动换装饰')}${card('pnT', '音乐', '试听 24 首，选平时放哪首、转的时候放哪首')}${card('pnQ', '红包', '创建红包：几点开、多少积分、几个人')}${card('pnD', '每日盲盒', '添加奖品、图片、机率')}${card('pnW', '社群', 'WhatsApp 和 Telegram 群组链接')}${card('pnA', '头像图片', '放图片给玩家选来做头像')}${card('pnG', 'PK 房间', '选 2 到 4 个玩家一起玩')}${card('pnP', 'PK 设置', '积分、机率、图片（只有 Main）')}${card('pnM', 'Master', '开 Master 户口，他可以帮你开用户')}
    <div class="row"><button class="btn alt" id="pnS">给自己加 100 积分</button><button class="btn alt" id="pnX">关闭</button></div>`);
  $('pnZ').onclick = openSec; $('pnR').onclick = () => openReport(); $('pnU').onclick = () => openUsers('user'); $('pnM').onclick = () => openUsers('master'); $('pnB').onclick = openBoxes; $('pnF').onclick = openFest; $('pnT').onclick = openMusic; $('pnQ').onclick = openRainAdmin; $('pnD').onclick = openDayAdmin; $('pnW').onclick = openGroupAdmin; $('pnA').onclick = openAvAdmin; $('pnG').onclick = openRoomAdmin; $('pnP').onclick = () => openPkAdmin(); $('pnX').onclick = hide;
  $('pnS').onclick = async () => { try { await api('points', { id: 'main', n: 100 }); apply(await api('me')); } catch (e) { fail(e); } };
}
const TUNES = { vegas: ['热闹赌场', '快，有喇叭'], casino: ['轻松爵士', '像酒店里的赌场'], bigband: ['大乐队', '很快，喇叭多'], lucky: ['开心叮当', '铃铛声，像老虎机'], rush: ['大奖倒数', '最快，很紧张，适合转的时候'], disco: ['迪斯科', '复古舞厅'], neon: ['霓虹城市', '八十年代电子'], edm: ['电子舞曲', '像夜店'], house: ['深夜舞池', '钢琴加舞曲'], funk: ['放克节奏', '很有型'], hiphop: ['街头嘻哈', '慢，鼓很重'], latin: ['拉丁热情', '手鼓和喇叭'], samba: ['嘉年华', '拉丁，很热闹'], tango: ['探戈', '有味道，很贵气'], bossa: ['沙滩酒吧', '轻松，笛子'], reggae: ['海岛慢摇', '慢，度假感觉'], rock: ['摇滚之夜', '吉他'], agent: ['神秘特工', '有点神秘'], chip: ['怀旧电玩', '以前的游戏机'], west: ['西部牛仔', '轻快好玩'], orient: ['东方好运', '中国风'], waltz: ['华丽圆舞', '像皇宫'], lounge: ['高级酒廊', '很慢，很放松'], piano: ['深夜钢琴', '最安静'] };
function openMusic() {
  editing = true; const C = () => SHOP.music, pick = (k, t, d) => `<div class="muR" data-mu="${k}"><button class="muP" data-try="${k}" aria-label="试听"></button><div><b>${t}</b><small>${d}</small></div><button class="muB" data-bg="${k}">平时</button><button class="muB" data-sp="${k}">转</button></div>`;
  show(`<h2>音乐</h2><div class="d">按 ▶ 试听。按「平时」就是平时放这首，按「转」就是转的时候放这首。一按就保存，全部玩家都会换。</div><div class="muT"><label><input type="checkbox" id="muF"> 节日的时候也放音乐</label></div>
    <div class="muR" data-mu=""><div><b>不放音乐 / 跟平时一样</b><small>「平时」= 平时没有音乐；「转」= 跟平时同一首</small></div><button class="muB" data-bg="">平时</button><button class="muB" data-sp="">转</button></div>
    ${__mus.list.map(k => pick(k, ...TUNES[k])).join('')}<div class="row pdR"><button class="btn alt" id="muX">返回</button></div>`, true);
  const box = $('modal'), draw = () => { const c = C(); $('muF').checked = c.fest; box.querySelectorAll('.muB').forEach(b => { const n = 'bg' in b.dataset ? b.dataset.bg === c.bg : b.dataset.sp === c.spin; b.classList.toggle('on', n); b.setAttribute('aria-pressed', n); }); box.querySelectorAll('.muP').forEach(b => { const n = b.dataset.try === __mus.trying(); b.textContent = n ? '■' : '▶'; b.classList.toggle('on', n); }); };
  const keep = async x => { try { const y = box.scrollTop; apply(await api('saveMusic', { ...C(), ...x })); draw(); box.scrollTop = y; } catch (e) { fail(e); draw(); } };
  box.querySelectorAll('.muP').forEach(b => b.onclick = () => { __mus.test(b.dataset.try === __mus.trying() ? '' : b.dataset.try); draw(); });
  box.querySelectorAll('.muB').forEach(b => b.onclick = () => keep('bg' in b.dataset ? { bg: b.dataset.bg } : { spin: b.dataset.sp }));
  $('muF').onchange = () => keep({ fest: $('muF').checked }); $('muX').onclick = openPanel; draw();
}
// the trial tune ends when the music page is left, however that happens
new MutationObserver(() => { if (window.__mus && __mus.trying() && !($('muF') && $('ov').classList.contains('show'))) __mus.test(''); }).observe($('ov'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
async function openSec() {
  let j; try { j = await api('sec'); } catch (e) { return fail(e); } editing = false; const others = j.on.filter(x => !x.me).length;
  show(`<h2>安全</h2>${j.weak ? '<div class="warn">Main 的密码太短，容易被猜到。请到 Railway 的 Variables 改长一点，最少 12 个字。</div>' : ''}
    <h3>现在登录着 Main 的手机</h3>${j.on.map(x => `<div class="rnR ${x.me ? 'me' : ''}"><div><b data-raw>${esc(x.d) || '?'}</b><small>${ago(x.at)}</small></div><strong>${x.me ? '这一台' : ''}</strong></div>`).join('')}
    <div class="d" style="margin-top:8px">有不认识的手机，就按下面，然后去 Railway 改 Main 的密码。</div>${others ? '<button class="btn" id="zOut">其他手机全部登出</button>' : ''}
    <h3>最近试错密码的</h3>${j.bad.map(x => `<div class="rnR"><div><b data-raw>${esc(x.id)}</b><small><span data-raw>${esc(x.d)}</span> · <span>${ago(x.at)}</span></small></div><strong>错 ${x.n} 次</strong></div>`).join('') || '<div class="sub">没有人试错</div>'}
    <h3>备份</h3><div class="d">每天自动备份一次，留最近 7 天。现在有 ${j.backups} 份。</div>
    <div class="row pdR"><button class="btn alt" id="zX">返回</button></div>`, true);
  $('zX').onclick = openPanel; if ($('zOut')) twice($('zOut'), '再按一次确认全部登出', async () => { try { await api('secOut'); openSec(); } catch (e) { fail(e); } });
}
async function openUsers(role) {
  editing = true;
  const main = ME.role === 'main', mas = role === 'master';
  let list; try { list = (await api('users')).users.filter(u => u.role === role); } catch (e) { return fail(e); }
  show(`<h2>${mas ? 'Master 户口' : main ? '用户户口' : '后台 · Master'}</h2><div class="d">${mas ? 'Master 可以开用户、放分、扣分、停用自己开的用户。不可以改盲盒、机率和 PK。' : '积分是免费送的，只能在游戏里玩，不能买卖，也不能换钱。'}</div>
    <div class="pr"><label class="f">用户名（3 到 20 个英文字母或数字）<input id="uId" autocomplete="off" autocapitalize="off" autocorrect="off"></label><label class="f">名字<input id="uName" maxlength="20" autocomplete="off"></label><label class="f">密码（最少 6 个字，开好后给他）<input id="uPw" autocomplete="off" autocapitalize="off"></label>
      <label class="f">多放多少积分（新户口已送 5）<input id="uPts" inputmode="decimal" value="0"></label><div class="row"><button class="btn" id="uAdd">开户口</button></div></div>
    <h2 style="margin:16px 0 8px">全部户口 (${list.length})</h2>
    ${list.map(u => `<div class="pr" data-u="${esc(u.id)}"><b style="font-size:16px">${esc(u.name)}</b>${u.ok ? '' : '（已停用）'}<div class="sub">用户名：${esc(u.id)}${main && u.by !== 'main' ? ' · 由 ' + esc(u.by) + ' 开' : ''}</div><div style="margin:4px 0 8px"><span>现在有</span> <b>${fmt(u.pts)}</b> <span>积分</span><div class="sub">${u.log.slice(0, 3).map(l => new Date(l.at).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'zh-CN', { month: 'numeric', day: 'numeric' }) + ' ' + (l.n > 0 ? '+' : '') + l.n + '（' + esc(l.by) + '）').join(LANG === 'en' ? ', ' : '、')}</div></div>
      <div class="ln"><input class="am" inputmode="decimal" placeholder="积分"><button class="btn" data-a="1">放分</button><button class="btn alt" data-a="-1">扣分</button></div>
      <div class="ln"><input class="np" placeholder="新密码" autocomplete="off" autocapitalize="off"><button class="btn alt" data-a="pw">改密码</button></div>
      ${u.av ? `<div class="mS"><span class="avS avI">${avPic(u.av)}</span><button class="btn alt" data-a="av">清掉照片</button></div>` : ''}${main ? `<div class="mS"><b>抽 100 次</b><button class="btn ${u.h100 ? '' : 'alt'}" data-a="h100">${u.h100 ? '开' : '关'}</button></div>` : ''}<div class="row"><button class="btn alt" data-a="tog">${u.ok ? '停用' : '开通'}</button><button class="btn alt" data-a="del">删除</button></div></div>`).join('') || '<div class="d">还没有户口。</div>'}
    <div class="row">${main ? '' : '<button class="btn" id="uR">数据报表</button>'}<button class="btn alt" id="uX">${main ? '返回' : '关闭'}</button></div>`);
  $('uX').onclick = main ? openPanel : hide; if ($('uR')) $('uR').onclick = () => openReport();
  const run = async (btn, name, body, ok) => { btn.disabled = true; try { await api(name, body); const y = $('modal').scrollTop; await openUsers(role); $('modal').scrollTop = y; if (ok) say(ok); } catch (e) { btn.disabled = false; fail(e); } };
  $('uAdd').onclick = () => { const id = $('uId').value.trim().toLowerCase(); run($('uAdd'), 'addUser', { id, name: $('uName').value, pw: $('uPw').value, pts: num($('uPts').value), role }, `户口开好了。用户名：${id}。把用户名和密码给他就可以登录。`); };
  document.querySelectorAll('[data-u]').forEach(el => {
    const id = el.dataset.u, q = a => el.querySelector(`[data-a="${a}"]`);
    ['1', '-1'].forEach(s => q(s).onclick = () => { const n = num(el.querySelector('.am').value); if (!n) return say('请填多少积分。'); run(q(s), 'points', { id, n: n * s }); });
    q('pw').onclick = () => run(q('pw'), 'resetPw', { id, pw: el.querySelector('.np').value }, '密码改好了。');
    if (q('av')) twice(q('av'), '再按一次清掉', b => run(b, 'clearAvatar', { id }));
    if (q('h100')) q('h100').onclick = () => run(q('h100'), 'set100', { id, on: !list.find(u => u.id === id).h100 });
    q('tog').onclick = () => run(q('tog'), 'toggleUser', { id });
    twice(q('del'), '再按一次删除', b => run(b, 'delUser', { id }));
  });
}
// win is green, loss is red
const net = v => { v = Math.round(v * 100) / 100; return `<b class="${v < 0 ? 'neg' : v > 0 ? 'pos' : ''}">${v > 0 ? '+' : ''}${fmt(v)}</b>`; };
async function openReport(from, to) {
  let j; try { j = await api('report', { from, to }); } catch (e) { return fail(e); }
  editing = true;
  const shift = n => { const d = new Date(j.today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const R = [['今天', j.today, j.today], ['昨天', shift(-1), shift(-1)], ['7 天', shift(-6), j.today], ['本月', j.today.slice(0, 8) + '01', j.today]], t = j.total;
  const on = R.findIndex(q => q[1] === j.from && q[2] === j.to), box = (l, v) => `<div><span>${l}</span><strong>${v}</strong></div>`;
  show(`<h2>数据报表</h2><div class="rq">${R.map((q, i) => `<button class="btn ${i === on ? '' : 'alt'}" data-q="${i}">${q[0]}</button>`).join('')}</div>
    <div class="rd"><label>由 <input type="date" id="rF" value="${j.from}" max="${j.today}"></label><label>到 <input type="date" id="rT" value="${j.to}" max="${j.today}"></label></div>
    <div class="rs">${box('有玩的人', t.c + ' / ' + t.all)}${box('登录次数', t.l)}${box('玩的次数', t.p)}${box('总共用了', fmt(t.s))}${box('总共赢回', fmt(t.w))}${box('玩家输赢', net(t.w - t.s))}</div>
    <h2>谁放了多少积分</h2><table class="rt" style="margin-bottom:18px"><thead><tr><th>谁放的</th><th>放分</th><th>扣分</th><th>一共</th></tr></thead><tbody>
    ${j.gave.map(x => `<tr><td><b data-raw>${esc(x.name)}</b>${x.me ? ' <span>（我）</span>' : ''}</td><td>${fmt(x.a)}</td><td>${fmt(x.t)}</td><td><b>${fmt(+(x.a - x.t).toFixed(2))}</b></td></tr>`).join('') || '<tr><td colspan="4">这几天没有人放积分</td></tr>'}</tbody></table>
    <h2>每个玩家</h2><table class="rt"><thead><tr><th>名字</th><th>现有积分</th><th>登入</th><th>玩</th><th>输赢</th></tr></thead><tbody>
    ${j.rows.map(x => `<tr><td><b data-raw>${esc(x.name)}</b><small data-raw>${esc(x.id)}</small>${x.gone ? '<small>已删除</small>' : ''}</td><td>${fmt(x.pts)}</td><td>${x.l}</td><td>${x.p}</td><td>${net(x.w - x.s)}<small>用 ${fmt(x.s)}</small><small>赢 ${fmt(x.w)}</small></td></tr>`).join('') || '<tr><td colspan="5">还没有玩家</td></tr>'}</tbody>
    <tfoot><tr><td>全部</td><td>${fmt(t.pts)}</td><td>${t.l}</td><td>${t.p}</td><td>${net(t.w - t.s)}</td></tr></tfoot></table>
    ${j.days.length > 1 ? `<h2 style="margin-top:18px">每天</h2><table class="rt"><thead><tr><th>日期</th><th>几个人玩</th><th>登入</th><th>玩</th><th>输赢</th></tr></thead><tbody>${j.days.map(d => `<tr><td>${d.d.slice(8)}/${d.d.slice(5, 7)}</td><td>${d.c}</td><td>${d.l}</td><td>${d.p}</td><td>${net(d.w - d.s)}</td></tr>`).join('')}</tbody></table>` : ''}
    <div class="d" style="margin-top:12px">输赢 = 抽到的东西可以卖的积分，减掉用掉的积分。红色是玩家输，绿色是玩家赢。10连抽算 10 次。</div>
    <div class="row pdR"><button class="btn alt" id="rX">返回</button></div>`, true);
  $('rX').onclick = openPanel;
  document.querySelectorAll('[data-q]').forEach(b => b.onclick = () => openReport(R[b.dataset.q][1], R[b.dataset.q][2]));
  $('rF').onchange = $('rT').onchange = () => { if ($('rF').value && $('rT').value) openReport($('rF').value, $('rT').value); };
}
async function upload(file) {
  const bmp = await createImageBitmap(file);
  for (const [max, ql] of [[700, .85], [600, .7], [400, .7]]) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', ql); if (data.length < 780e3) return (await api('upload', { data })).id;
  }
  throw new Error('图片太大');
}
// wire a file input: upload, then hand the picture id to `done`
function wireUp(el, msg, saveBtn, done) {
  el.onchange = async () => {
    if (!el.files[0]) return; saveBtn.disabled = true; msg.textContent = '上传中…';
    try { done(await upload(el.files[0])); msg.textContent = '图片已上传，记得按保存'; } catch (e) { msg.textContent = '上传失败，请换一张照片再试'; }
    saveBtn.disabled = false;
  };
}
function openBoxes() {
  editing = true;
  show(`<h2>盲盒和机率</h2><div class="d">选一个盲盒来修改，或新增一个。</div>${SHOP.boxes.map(b => `<div class="li"><span>${esc(bn(b))}</span><button class="btn alt" data-e="${esc(b.id)}">编辑</button></div>`).join('')}
    <div class="row"><button class="btn alt" id="bX">返回</button><button class="btn" id="bNew">+ 新盲盒</button></div>`);
  document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => editBox(boxOf(b.dataset.e)));
  $('bX').onclick = openPanel;
  $('bNew').onclick = () => editBox({ id: '', name: '新盲盒', desc: '', cat: '高爆赏', cost: 30, lo: 100, hi: 300, alo: 50, ahi: 100, pitySp: 0, pityA: 0, img: '', pool: [{ n: 'SP 大奖', e: '🌟', t: 'SP', w: 5, sell: 30 }, { n: '普通奖品', e: '🎁', t: 'B', w: 95, sell: 6 }] });
}
function editBox(b) {
  editing = true; let img = b.img;
  const rows = b.pool.map(x => ({ ...x })), sum = () => rows.reduce((s, x) => s + (num(x.ev) >= 1 ? 0 : num(x.w)), 0);
  show(`<h2>编辑盲盒</h2><label class="f">名字<input id="aName" value="${esc(b.name)}"></label><label class="f">英文名字（可以不填）<input id="aNameE" value="${esc(b.nameEn)}"></label><label class="f">说明<input id="aDesc" value="${esc(b.desc)}"></label><label class="f">英文说明（可以不填）<input id="aDescE" value="${esc(b.descEn)}"></label><label class="f">每抽积分<input id="aCost" inputmode="decimal" value="${b.cost}"></label>
    <div class="f">中了 SP 以后，隔几抽才出下一个 SP（全部玩家一起算）</div><div class="ln"><input id="aLo" inputmode="numeric" value="${b.lo}" aria-label="最少几抽"><b style="align-self:center">到</b><input id="aHi" inputmode="numeric" value="${b.hi}" aria-label="最多几抽"></div><div class="sub" style="margin-bottom:12px">在这两个数字之间随机出一个 SP。两个都填 0 = 不隔，SP 照自己的次数或机率出。</div><div class="f">中了 A 以后，隔几抽才出下一个 A（全部玩家一起算）</div><div class="ln"><input id="bLo" inputmode="numeric" value="${b.alo}" aria-label="最少几抽"><b style="align-self:center">到</b><input id="bHi" inputmode="numeric" value="${b.ahi}" aria-label="最多几抽"></div><div class="sub" style="margin-bottom:12px">跟 SP 一样，在这两个数字之间随机出一个 A。两个都填 0 = 不隔。</div><label class="f">抽满几次必中 SP（0 = 不保底）<input id="aSp" inputmode="numeric" value="${b.pitySp}"></label><label class="f">抽满几次必中 A（0 = 不保底）<input id="aA" inputmode="numeric" value="${b.pityA}"></label>
    <label class="f">分类<select id="aCat">${['高爆赏', '卡牌', ...(b.cat === '零食' ? ['零食'] : []), '潮玩'].map(c => `<option value="${c}" ${c === b.cat ? 'selected' : ''}>${catName(c)}</option>`).join('')}</select></label><label class="f">照片（不选就保留原来的）<input id="aImg" type="file" accept="image/*"></label>
    <div class="d">“每抽 1000 次，才出 1 次”：全部玩家加起来，抽满 1000 次才会出（大概第 1001 到 1300 次之间随机出），出了从 0 重新算。填 1 和 1，就是平时每抽都出这个，别的没中就给它。填 0 就不用次数，照机率% 出。次数只有你看到，玩家看到的是平均机率。</div><div class="f" id="aTot"></div><div id="aRows"></div><button class="btn alt" id="aAdd">+ 加奖品</button>
    <div class="res" id="aMsg"></div><div class="row">${b.id ? '<button class="btn alt" id="aDel">删除盲盒</button>' : ''}<button class="btn alt" id="aX">返回</button><button class="btn" id="aOk">保存</button></div>`);
  const total = () => { const apart = x => x.t === 'SP' ? num($('aHi').value) : x.t === 'A' && num($('bHi').value), every = rows.find(x => num(x.ev) === 1 && !apart(x)); if (every) { const o = rows.reduce((s, x) => s + (num(x.ev) >= 1 || apart(x) ? 0 : num(x.w)), 0), l = +(100 - o).toFixed(3); $('aTot').textContent = l > 0 ? `其他合计 ${+o.toFixed(3)}%，剩下的 ${l}% 给每抽都出的那个` : '其他奖品已经 100%，请改小一点'; return; }
    $('aTot').textContent = '目前合计：' + +sum().toFixed(3) + '%' + (sum() < 99.9995 ? `，剩下的 ${+(100 - sum()).toFixed(4)}% 会归机率最大的那个` : sum() > 100.0005 ? `，超过的 ${+(sum() - 100).toFixed(4)}% 会从机率最大的那个扣` : '');
  };
  const paintRows = () => {
    $('aRows').innerHTML = rows.map((x, i) => `<div class="pr" data-i="${i}"><div class="g"><input data-k="e" value="${esc(x.e)}" aria-label="图标"><input data-k="n" value="${esc(x.n)}" aria-label="奖品名字"><span></span><input data-k="en" value="${esc(x.en)}" placeholder="英文名（可以不填）" aria-label="英文名（可以不填）"></div>
      <div class="h"><label>等级 <select data-k="t">${['SP', 'A', 'B', 'C'].map(t => `<option ${t === x.t ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>机率% <input data-k="w" inputmode="decimal" value="${esc(x.w)}"></label></div>
      <div class="h"><label>卖出得积分 <input data-k="sell" inputmode="decimal" value="${esc(x.sell || 0)}"></label><label>送积分 <input data-k="bonus" inputmode="decimal" value="${esc(x.bonus || 0)}"></label></div>
      <div class="h"><label>每抽 <input data-k="ev" inputmode="numeric" value="${esc(x.ev || 0)}"> 次</label><label>才出 <input data-k="tm" inputmode="numeric" value="${esc(x.tm || 1)}"> 次</label></div>${x.per > 1 && !(num(x.ev) > 1) ? `<button class="btn alt" data-old style="margin-bottom:8px">用回以前的：每抽 ${fmt(x.per)} 次才出 ${fmt(x.times || 1)} 次</button>` : ''}
      <div class="h">${x.img ? `<img src="/img/${esc(x.img)}" alt="" style="width:48px;height:48px;object-fit:contain">` : ''}<label>图片 <input type="file" accept="image/*" data-up style="width:180px"></label><button class="btn alt" data-rm>删</button></div></div>`).join('');
    $('aRows').querySelectorAll('[data-i]').forEach(el => {
      const x = rows[el.dataset.i];
            el.querySelectorAll('[data-k]').forEach(f => f.oninput = () => { x[f.dataset.k] = f.value; total(); });
      const old = el.querySelector('[data-old]'); if (old) old.onclick = () => { x.ev = x.per; x.tm = x.times || 1; paintRows(); };
      el.querySelector('[data-rm]').onclick = () => { rows.splice(+el.dataset.i, 1); paintRows(); };
      wireUp(el.querySelector('[data-up]'), $('aMsg'), $('aOk'), id => { x.img = id; if ($('aRows')) paintRows(); });
    });
    total();
  };
  paintRows();
  $('aAdd').onclick = () => { rows.push({ n: '新奖品', e: '🎁', t: 'B', w: 0, sell: 0 }); paintRows(); };
  $('aX').onclick = openBoxes;
  wireUp($('aImg'), $('aMsg'), $('aOk'), id => { img = id; });
  $('aOk').onclick = async () => {
    const box = { id: b.id, name: $('aName').value, desc: $('aDesc').value, nameEn: $('aNameE').value, descEn: $('aDescE').value, cost: num($('aCost').value), lo: num($('aLo').value), hi: num($('aHi').value), alo: num($('bLo').value), ahi: num($('bHi').value), pitySp: num($('aSp').value), pityA: num($('aA').value), cat: $('aCat').value, img, pool: rows.map(x => ({ ...x, w: num(x.w), sell: num(x.sell), bonus: num(x.bonus), ev: num(x.ev), tm: num(x.tm) || 1, per: num(x.per), times: num(x.times) || 1 })) };
    $('aOk').disabled = true;
    try { apply(await api('saveBox', { box })); openBoxes(); } catch (e) { $('aMsg').textContent = e.message; $('aOk').disabled = false; }
  };
  if ($('aDel')) twice($('aDel'), '再按一次确认删除', async () => { try { apply(await api('delBox', { id: b.id })); openBoxes(); } catch (e) { fail(e); } });
}
// same rule as the server
function spinOdds(w) { const t = w.reduce((a, b) => a + b, 0); if (!t) return w.map(() => 100 / w.length); const o = [...w], i = o.indexOf(Math.max(...o)); if (o[i] + 100 - t > 0) { o[i] += 100 - t; return o; } return o.map(v => v / t * 100); }
function openPkAdmin(draft, msg) {
  editing = true; const k = draft && draft.rows ? draft : JSON.parse(JSON.stringify(SHOP.pk)); k.rows.forEach(r => r.prizes.forEach(x => { if (x.w === undefined) x.w = tiered(r.kind) ? 0 : Math.round((x.o || 0) * 100) / 100; }));
  const f = (id, l, v, m) => `<label class="f">${l}<input id="${id}" value="${esc(v)}" ${m ? 'inputmode="decimal"' : ''}></label>`, up = (id, l) => `<label class="f">${l}<input id="${id}" type="file" accept="image/*"></label>`;
  show(`<h2>PK 设置</h2><div class="d">玩家选号码，人齐才开。每个号码的机率可以自己填，玩家会看到哪个机会大、哪个机会小；不填就大家一样。对战有放奖品，赢的人就转奖品，转到什么拿什么，机率照你填的，只有你看到。没有放奖品，赢的人拿走大家的积分。<br>“人人有奖”是人齐后，SP、A、B、C 奖品随机分给大家，一人一个。同一种可以放几个，每一轮随机出其中一个。<br>“平分奖品”是人齐后直接分，每人一样多。奖品照你填的机率出，只有你看到。<br>“人人都有”不用抽，人齐就直接分。随机一个人赢，每个人都拿到奖品，赢的拿多一点，输的拿少一点。奖品照你填的机率出。<br>“随机拿奖”是每场从 SP、A、B、C 各抽 1 个。SP 给赢的人，A、B、C 每个随机给一个人，所以有些人会没有奖品。同一种有几个，机率照你填的，只有你看到，每一种自己加起来 100%。</div>
    ${k.rows.map((r, i) => `<div class="pr duelE"><div class="li" style="margin:0 0 6px"><h2 style="margin:0">第 ${i + 1} 个对战</h2><button class="btn alt" data-delrow="${i}">删除对战</button></div>${f('kn' + i, '名字', r.n)}${f('ke' + i, '英文名（可以不填）', r.en)}${f('kc' + i, '每人多少积分', r.cost, 1)}<label class="f">几个人玩<select id="ks${i}">${[2, 3, 4].map(n => `<option value="${n}" ${n === r.size ? 'selected' : ''}>${n} 人</option>`).join('')}</select></label>
      <h3>封面</h3><div class="cvE"><div class="duel" id="kV${i}"></div><div>${up('kf' + i, '封面图片')}<button class="btn alt" id="kfx${i}">拿掉图片</button></div></div>
      <label class="f">封面的字（可以不填）<input id="kt${i}" maxlength="24" value="${esc(r.ct || '')}"></label><label class="f">封面的英文字（可以不填）<input id="kte${i}" maxlength="40" value="${esc(r.cte || '')}"></label><label class="f">字放在哪里<select id="kp${i}">${[['t', '上面'], ['m', '中间'], ['b', '下面']].map(([v, l]) => `<option value="${v}" ${v === (r.cp || 'b') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="kkB"><h3>玩法</h3><label class="f"><select id="kk${i}" aria-label="玩法"><option value="spin">一个人赢</option><option value="rank" ${r.kind === 'rank' ? 'selected' : ''}>人人有奖（SP、A、B、C 随机分）</option><option value="share" ${r.kind === 'share' ? 'selected' : ''}>平分奖品（每人一样多）</option><option value="luck" ${r.kind === 'luck' ? 'selected' : ''}>人人都有，赢的拿多一点</option><option value="lot" ${r.kind === 'lot' ? 'selected' : ''}>随机拿奖，有些人会没有</option></select></label></div><div class="kkB hro" id="kH${i}"></div><h3>每个号码中的机率</h3><div class="soE" id="kO${i}"></div><div class="d" id="kOt${i}" style="margin:6px 0 12px"></div>
      <label class="f" id="kL${i}"><span id="kLt${i}"><span>赢的人最少拿几个奖品（不填 = 自动）</span><input id="km${i}" inputmode="numeric" value="${esc(r.top || '')}"></span><span id="kLb${i}"><span>赢的人最少拿多少积分（不填 = 跟每人付的一样）</span><input id="kb${i}" inputmode="decimal" value="${esc(r.base || '')}"></span><span id="kLl${i}"></span><input id="kn2${i}" inputmode="numeric" value="${esc(r.low || '')}"></label><h3>这个对战的奖品</h3><div id="kP${i}"></div><button class="btn alt" id="kAdd${i}">+ 加奖品</button><div class="d" id="kT${i}" style="margin:10px 0 0"></div></div>`).join('')}
    ${k.rows.length < 40 ? '<button class="btn alt" id="kNew" style="margin-bottom:14px">+ 加对战</button>' : ''}
    <div class="pr"><h2>号码</h2>${f('k1', '第一个号码的名字', k.n1)}${f('k1e', '第一个号码的英文名（可以不填）', k.en1)}${up('ki1', '第一个号码图片')}${f('k2', '第二个号码的名字', k.n2)}${f('k2e', '第二个号码的英文名（可以不填）', k.en2)}${up('ki2', '第二个号码图片')}</div>
    <div class="row pdR"><div class="res" id="kMsg" style="flex-basis:100%;margin:0"></div><button class="btn alt" id="kX">返回</button><button class="btn" id="kOk">保存</button></div>`, true);
  $('kX').onclick = openPanel;
  wireUp($('ki1'), $('kMsg'), $('kOk'), id => { k.img1 = id; }); wireUp($('ki2'), $('kMsg'), $('kOk'), id => { k.img2 = id; });
  k.rows.forEach((r, i) => {
    const box = $('kP' + i), total = () => {
      const n = r.prizes.length; if (isShare(r.kind) && !tiered(r.kind)) {
        const k = +$('ks' + i).value, o = spinOdds(r.prizes.map(x => num(x.w))), m = o.filter(v => v > 0).length, [top, low] = gives(r, m, k), ask = r.kind === 'luck' ? num(r.top) + num(r.low) * (k - 1) : num(r.low) * k, t = +r.prizes.reduce((a, x) => a + num(x.w), 0).toFixed(4), all = top + low * (k - 1), come0 = onceOdds(o, Math.min(all, m)), base = r.kind === 'luck' ? num(r.base) || num($('kc' + i).value) : 0, up = base ? topUp(o, r.prizes.map(x => num(x.v)), top, low, k, base) : { ext: o.map(() => 0), miss: 0 }, come = come0.map((v, p) => Math.min(1, v + up.ext[p])), avg = r.prizes.reduce((a, x, p) => a + num(x.v) * (come0[p] + up.ext[p]), up.miss), sumAll = +r.prizes.reduce((a, x, p) => a + (o[p] > 0 ? num(x.v) : 0), 0).toFixed(2), pay = num($('kc' + i).value) * k, big = r.prizes.reduce((a, x, p) => o[p] > 0 && (!(o[a] > 0) || num(x.v) > num(r.prizes[a].v)) ? p : a, 0);
        $('kT' + i).innerHTML = !n ? '' : `<div>${r.kind === 'luck' ? `赢的最少拿 ${top} 个，输的每人 ${low} 个` : `每人 ${low} 个，一场一共送 ${all} 个`}</div>${ask > m ? `<div><b style="color:var(--redt)">你填的要送 ${ask} 个，奖品只有 ${m} 个，所以先用自动</b></div>` : ''}${base ? `<div>赢的最少拿 ${fmt(base)} 积分，不够就从奖品里再加给他，平均每场加 ${fmt(Math.round(up.ext.reduce((a, b) => a + b, 0) * 10) / 10)} 个</div>${sumAll < base ? `<div><b style="color:var(--redt)">全部奖品加起来才 ${fmt(sumAll)} 积分，不够 ${fmt(base)}，剩下的会补积分</b></div>` : ''}` : ''}<div>每个奖品一场只出一次。送越多个，大奖越容易出</div><div>最大的奖 ${+(come[big] * 100).toFixed(1)}% 的场会出</div><div>${!t ? '<b style="color:var(--redt)">没有填机率，每个奖品机会一样，大奖也会常常出</b>' : t < 99.99 ? `机率加起来 ${t}%，剩下的 ${+(100 - t).toFixed(4)}% 归最大的那个` : t > 100.01 ? `机率加起来 ${t}%，多出来的从最大的那个扣` : '机率加起来 100%'}</div><b ${avg > pay ? 'style="color:var(--redt)"' : ''}>平均送出 ${fmt(Math.round(avg * 10) / 10)} 积分，大家一共付 ${fmt(pay)} 积分</b>${avg > pay ? '<div><b style="color:var(--redt)">送出的比收到的多，请送少几个，或者把大奖的机率改小</b></div>' : ''}`; return; }
      if (r.kind === 'lot') {
        let avg = 0; const pay = num($('kc' + i).value) * +$('ks' + i).value, lines = ['SP', 'A', 'B', 'C'].map(t => { const l = r.prizes.filter(x => x.t === t), o = spinOdds(l.map(x => num(x.w))), s = +l.reduce((q, x) => q + num(x.w), 0).toFixed(4); avg += l.reduce((q, x, p) => q + num(x.v) * o[p] / 100, 0); l.forEach((x, p) => { const e = box.querySelector(`[data-p="${r.prizes.indexOf(x)}"] [data-real]`); if (e) e.innerHTML = `<b>抽到这个 ${t} 的机会：${+o[p].toFixed(4)}%</b>`; }); return l.length < 2 ? '' : `<div>${t}：<span>${!s ? '没有填机率，每个奖品机会一样' : s < 99.99 ? `机率加起来 ${s}%，剩下的 ${+(100 - s).toFixed(4)}% 归最大的那个` : s > 100.01 ? `机率加起来 ${s}%，多出来的从最大的那个扣` : '机率加起来 100%'}</span></div>`; }).join('');
        $('kT' + i).innerHTML = `${lines}<b ${avg > pay ? 'style="color:var(--redt)"' : ''}>平均送出 ${fmt(+avg.toFixed(1))} 积分，大家一共付 ${fmt(pay)} 积分</b>`; return;
      }
      if (tiered(r.kind)) { $('kT' + i).innerHTML = `<b>平均送出 ${fmt(+['SP', 'A', 'B', 'C'].reduce((a, t) => { const l = r.prizes.filter(x => x.t === t); return a + (l.length ? l.reduce((b, x) => b + num(x.v), 0) / l.length : 0); }, 0).toFixed(1))} 积分，大家一共付 ${fmt(num($('kc' + i).value) * +$('ks' + i).value)} 积分</b>`; return; }
      const o = spinOdds(r.prizes.map(x => num(x.w))), t = r.prizes.reduce((a, x) => a + num(x.w), 0), T = +t.toFixed(4);
      $('kT' + i).innerHTML = n ? `<div>${!t ? '没有填机率，每个奖品机会一样' : t < 99.99 ? `机率加起来 ${T}%，剩下的 ${+(100 - t).toFixed(4)}% 归最大的那个` : t > 100.01 ? `机率加起来 ${T}%，多出来的从最大的那个扣` : '机率加起来 100%'}</div><b>平均送出 ${fmt(Math.round(r.prizes.reduce((a, x, p) => a + num(x.v) * o[p] / 100, 0) * 10) / 10)} 积分，大家一共付 ${fmt(num($('kc' + i).value) * +$('ks' + i).value)} 积分</b>` : '';
    };
    const cover = () => { r.ct = $('kt' + i).value; r.cte = $('kte' + i).value; r.cp = $('kp' + i).value; $('kV' + i).innerHTML = pkCover(r); $('kfx' + i).hidden = !r.img; }; cover();
    $('kt' + i).oninput = $('kte' + i).oninput = $('kp' + i).onchange = cover; $('kfx' + i).onclick = () => { r.img = ''; cover(); };
    wireUp($('kf' + i), $('kMsg'), $('kOk'), id => { r.img = id; if ($('kV' + i)) cover(); }); $('kc' + i).oninput = total; $('km' + i).oninput = () => { r.top = $('km' + i).value; total(); }; $('kb' + i).oninput = () => { r.base = $('kb' + i).value; total(); }; $('kn2' + i).oninput = () => { r.low = $('kn2' + i).value; total(); };
    const hero = () => {
      const on = !!r.ho, h = r.hero || 'dragon', own = !HERO.K[h]; $('kH' + i).innerHTML = `<div class="mS"><b>赢了，主题人物跑出来</b><button class="btn ${on ? '' : 'alt'}" data-ho>${on ? '开' : '关'}</button></div>${on ? `<div class="hO">${Object.keys(HERO.K).map(k => `<button data-hk="${k}" class="${k === h ? 'on' : ''}"><svg viewBox="-10 60 420 500">${HERO.figure(k)}</svg><span>${HERO.K[k].n}</span></button>`).join('')}<label class="${own ? 'on' : ''}">${own ? `<img src="/img/${esc(h)}" alt="">` : '<b>＋</b>'}<span>${own ? '换图片' : '放自己的图片'}</span><input type="file" accept="image/*" data-hu></label></div><div class="sub">自己的图片最好是透明底的 PNG，全身、一个人物。请用你有权用的图片。</div><div class="row" style="margin:8px 0"><button class="btn alt" data-ht>看一下</button></div>${$('kk' + i).value === 'share' ? '<div class="sub"><b>平分奖品没有人赢，所以不会跑出来。</b></div>' : ''}` : ''}`;
      const q = s => $('kH' + i).querySelector(s); q('[data-ho]').onclick = () => { r.ho = !on; hero(); }; if (!on) return; $('kH' + i).querySelectorAll('[data-hk]').forEach(b => b.onclick = () => { r.hero = b.dataset.hk; hero(); });
      q('[data-hu]').onchange = async e => { const f = e.target.files[0]; if (!f) return; $('kOk').disabled = true; $('kMsg').textContent = '上传中…'; try { const id = await heroUp(f); r.hero = id; $('kMsg').textContent = '图片已上传，记得按保存'; if ($('kH' + i)) hero(); } catch (x) { $('kMsg').textContent = '上传失败，请换一张照片再试'; } if ($('kOk')) $('kOk').disabled = false; };
      q('[data-ht]').onclick = () => { HERO.play({ k: r.hero || 'dragon', name: ME.name, pic: HERO.picOf(ME.av, ME.name), line: '拿到 100 积分' }); __snd.win(); };
    }; hero();
    const TT = ['SP', 'A', 'B', 'C'], fresh1 = t => ({ n: t + ' 奖', en: t + ' prize', e: ['👑', '🥇', '🥈', '🥉'][TT.indexOf(t)], img: '', v: 0, w: 0, t });
    const fit = () => { if (tiered(r.kind)) r.prizes = TT.slice(0, r.kind === 'lot' ? 4 : +$('ks' + i).value).flatMap((t, q) => { const own = r.prizes.filter((x, p) => (x.t || TT[p]) === t); return own.length ? own.map(x => ({ ...x, t })) : [fresh1(t)]; }); };
    const paintO = () => {
      const n = +$('ks' + i).value, rk = tiered($('kk' + i).value); const sh = $('kk' + i).value === 'share'; { const v = $('kk' + i).value; $('kL' + i).hidden = !isShare(v) || tiered(v); $('kLt' + i).hidden = $('kLb' + i).hidden = v !== 'luck'; $('kLl' + i).textContent = v === 'luck' ? '输的人每人拿几个（不填 = 自动）' : '每人拿几个奖品（不填 = 自动）'; } $('kO' + i).hidden = $('kOt' + i).hidden = $('kO' + i).previousElementSibling.hidden = sh; r.so = Array.from({ length: n }, (_, q) => (r.so || [])[q] ?? '');
      const sum = () => { const t = +r.so.reduce((a, v) => a + num(v), 0).toFixed(2); $('kOt' + i).innerHTML = `${!t ? '没有填，每个号码机会一样' : t === 100 ? '加起来 100%' : `<b style="color:var(--redt)">现在加起来 ${t}%，要刚好 100%</b>`}${rk ? '<br><span>这是拿到 SP 的机会，其他奖品照样随机分</span>' : ''}`; };
      $('kO' + i).innerHTML = r.so.map((v, q) => `<label>${q + 1} 号 %<input inputmode="decimal" data-so="${q}" value="${esc(v)}"></label>`).join('');
      $('kO' + i).querySelectorAll('[data-so]').forEach(e => e.oninput = () => { r.so[+e.dataset.so] = e.value; if (n === 2) { const o = 1 - e.dataset.so, v = e.value.trim(); r.so[o] = v ? +Math.max(0, 100 - num(v)).toFixed(2) : ''; $('kO' + i).querySelector(`[data-so="${o}"]`).value = r.so[o]; } sum(); }); sum();
    }; paintO();
    $('ks' + i).onchange = () => { fit(); paintP(); paintO(); }; let other = [];
    $('kk' + i).onchange = () => { const was = tiered(r.kind); r.kind = $('kk' + i).value; if (was !== tiered(r.kind)) { const keep = r.prizes; r.prizes = other; other = keep; } /* only the SP, A, B, C way has a list of its own */ fit(); paintP(); paintO(); hero(); };
    const paintP = () => {
      const many = t => r.prizes.filter(x => x.t === t).length > 1, add = p => tiered(r.kind) && r.prizes.length < 20 && (r.prizes[p + 1] || {}).t !== r.prizes[p].t ? `<button class="btn alt addT" data-add="${r.prizes[p].t}">+ 加 ${r.prizes[p].t} 奖品</button>` : '';
      box.innerHTML = r.prizes.map((x, p) => `<div class="pze" data-p="${p}"><label class="pzi">${x.img ? `<img src="/img/${esc(x.img)}" alt="">` : `<span>${esc(x.e || '🎁')}</span>`}<small>${x.img ? '换图片' : '放图片'}</small><input type="file" accept="image/*" data-up></label>
        <div>${x.t && tiered(r.kind) ? `<em class="tr t${x.t}">${x.t}</em>` : ''}<input data-k="n" value="${esc(x.n)}" aria-label="奖品名字"><input data-k="en" value="${esc(x.en)}" placeholder="英文名（可以不填）" aria-label="英文名（可以不填）"><div class="ln"><label>积分 <input data-k="v" inputmode="decimal" value="${esc(x.v)}"></label></div>${r.kind === 'lot' ? `<div class="ln" style="margin-top:6px"><label>机率% <input data-k="w" inputmode="decimal" value="${esc(x.w || '')}"></label>${many(x.t) ? '<button class="btn alt" data-rm>删</button>' : ''}</div><div class="sub" data-real style="margin-top:6px"></div>` : tiered(r.kind) ? many(x.t) ? '<div class="ln" style="margin-top:6px"><button class="btn alt" data-rm>删</button></div>' : '' : isShare(r.kind) ? `<div class="ln" style="margin-top:6px"><label>等级 <select data-k="t">${['S', ...TT].map(t => `<option ${t === tagOf(x) ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>` + `<div class="ln" style="margin-top:6px"><label>机率% <input data-k="w" inputmode="decimal" value="${esc(x.w)}"></label><button class="btn alt" data-rm>删</button></div>` : `<div class="ln" style="margin-top:6px"><label>机率% <input data-k="w" inputmode="decimal" value="${esc(x.w)}"></label><button class="btn alt" data-rm>删</button></div>`}</div></div>${add(p)}`).join('');
      box.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { if (r.prizes.length >= 20) return; const t = b.dataset.add, at = r.prizes.map(x => x.t).lastIndexOf(t) + 1; r.prizes.splice(at, 0, { ...fresh1(t), v: r.prizes[at - 1].v }); paintP(); });
      box.querySelectorAll('[data-p]').forEach(el => { const x = r.prizes[el.dataset.p]; el.querySelectorAll('[data-k]').forEach(q => q.oninput = () => { x[q.dataset.k] = q.value; if (q.dataset.k === 'n') { const g = el.querySelector('select[data-k=t]'), m = TAG.exec(q.value.trim()); if (g && m) { x.t = m[1].toUpperCase(); g.value = x.t; } } total(); }); const rm = el.querySelector('[data-rm]'); if (rm) rm.onclick = () => { r.prizes.splice(+el.dataset.p, 1); paintP(); }; wireUp(el.querySelector('[data-up]'), $('kMsg'), $('kOk'), id => { x.img = id; if (box.isConnected) paintP(); }); });
      $('kAdd' + i).hidden = tiered(r.kind) || r.prizes.length >= 20; total(); if (r.prizes.length >= 20) $('kT' + i).innerHTML += '<div>已经 20 个奖品，最多就 20 个</div>';
    };
    paintP(); $('kAdd' + i).onclick = () => { r.prizes.push({ n: '新奖品', en: '', e: '🎁', img: '', v: 0, w: 0, ...(isShare(r.kind) ? { t: 'C' } : {}) }); paintP(); };
  });
  const read = () => ({ ...k, n1: $('k1').value, n2: $('k2').value, en1: $('k1e').value, en2: $('k2e').value, rows: k.rows.map((r, i) => ({ ...r, n: $('kn' + i).value, en: $('ke' + i).value, top: num(r.top), low: num(r.low), cost: num($('kc' + i).value), size: +$('ks' + i).value, so: (r.so || []).map(num), prizes: r.prizes.map(x => ({ ...x, v: num(x.v), w: num(x.w) })) })) });
  const redo = (fn, m, to) => { const d = read(); fn(d.rows); openPkAdmin(d, m); const l = document.querySelectorAll('.duelE'); if (l[to]) l[to].scrollIntoView(); };
  document.querySelectorAll('[data-delrow]').forEach(b => { const n = +b.dataset.delrow; twice(b, '再按一次删除', () => redo(l => l.splice(n, 1), '已拿掉，按保存才会真的删掉', Math.max(0, n - 1))); });
  if ($('kNew')) $('kNew').onclick = () => redo(l => l.push({ id: '', n: '新对战', en: '', e: '⚔️', img: '', bg: '#ffd23f', kind: 'spin', cost: 10, size: 2, prizes: [] }), '', k.rows.length);
  if (msg) $('kMsg').textContent = msg;
  $('kOk').onclick = async () => {
    const pk = read();
    $('kOk').disabled = true;
    try { apply(await api('savePk', { pk })); openPanel(); } catch (e) { $('kMsg').textContent = e.message; $('kOk').disabled = false; }
  };
}

// ---------- start
$('flags').innerHTML = flags();
function paintTheme() {
  const night = themeNow() === 'night', b = $('themeBtn'); if (b.dataset.t === String(night)) return; b.dataset.t = String(night);
  b.innerHTML = `<svg viewBox="0 0 24 24">${night ? '<circle cx="12" cy="12" r="4.500"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300L19 19M19 5l-1.700 1.700M6.700 17.300L5 19"/>' : '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>'}</svg>`;
  b.setAttribute('aria-label', night ? '换成白天模式' : '换成夜间模式');
}
$('themeBtn').onclick = () => {
  const d = new Date(), h = d.getHours(); d.setHours(h < 7 ? 7 : h < 19 ? 19 : 31, 0, 0, 0); // the next 7 am or 7 pm
  try { localStorage.setItem('luxora-mode', `${themeNow() === 'night' ? 'day' : 'night'}|${d.getTime()}`); } catch (e) {} paintTheme();
};
paintTheme(); setInterval(paintTheme, 15000); document.addEventListener('visibilitychange', paintTheme);
const refresh = async () => { if (busy || !ME || document.hidden) return; try { const j = await api('me'); if (!busy) apply(j); } catch (e) {} };

// ---------- pull to update: down at the very top, or up at the very bottom
let VER0 = ''; api('ver').then(j => { VER0 = j.v; }).catch(() => {});
async function updateAll() {
  const { v } = await api('ver'); if (VER0 && v !== VER0) { location.reload(); return new Promise(() => {}); } VER0 = v; // a new version is online: load it
  const j = await api('me'); if (busy || spinning) return; apply(j); await Promise.all([ME && loadRooms(), loadPerks()]); rainTick();
  if (!$('ov').classList.contains('show') || busy || spinning) return; const m = $('modal'), y = m.scrollTop;
  if ([...m.querySelectorAll('input:not([readonly]),textarea')].some(e => e.value)) return; // someone is typing here
  if ($('rainP')) paintRain(); else if ($('feedL')) { feedKey = ''; await loadFeed(); } else if ($('dyS') && !$('dyS').querySelector('.dyT')) paintDay(); else if (again) await again();
  m.scrollTop = y; fitScreen();
}
{
  const P = document.createElement('div'); P.id = 'ptr'; P.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.500-5.800"/><path d="M20.500 2.500v5h-5"/></svg>'; document.body.appendChild(P);
  let from = null, side = 0, far = 0, run2 = false; const NEED = 62;
  const put = d => { P.style.transform = `translate(-50%,${side > 0 ? d : -d}px) rotate(${d * 4}deg)`; P.style.opacity = Math.min(1, d / 40); P.className = `${side < 0 ? 'low' : ''} ${d >= NEED ? 'rdy' : ''}`; };
  const off = () => { from = null; side = 0; far = 0; if (!run2) { P.style.opacity = 0; P.className = ''; } };
  addEventListener('touchstart', e => {
    from = null; const o = $('ov').classList.contains('show'), t = e.target; if (run2 || e.touches.length !== 1 || busy || spinning || editing || wording || e.target.closest('#sayBox') || (o && !$('ov').classList.contains('full') && !t.closest('nav')) || t.closest('#hist,input,textarea,select,.bxB')) return; // quick taps on the draw buttons are never a pull
    const q = o && !t.closest('nav') ? $('modal') : document.scrollingElement; from = { x: e.touches[0].clientX, y: e.touches[0].clientY, up: q.scrollTop <= 1, down: q.scrollTop + q.clientHeight >= q.scrollHeight - 2 }; if (!from.up && !from.down) from = null;
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!from) return; const dx = e.touches[0].clientX - from.x, dy = e.touches[0].clientY - from.y;
    if (!side && e.cancelable && Math.abs(dy) > Math.abs(dx) && (dy > 0 ? from.up : from.down)) e.preventDefault(); // from the first bit on, or the phone drags the whole page
    if (!side) { if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) { from = null; return; } if (Math.abs(dy) < 12) return; if (dy > 0 ? !from.up : !from.down) { from = null; return; } side = Math.sign(dy); }
    far = Math.max(0, Math.min(90, (dy * side - 12) * .5)); put(far);
    if (side && e.cancelable) e.preventDefault(); // the phone must not drag the whole page along
  }, { passive: false });
  addEventListener('touchcancel', off);
  addEventListener('touchend', async () => {
    if (!from || !side) return off(); if (far < NEED) return off();
    run2 = true; from = null; P.style.transform = `translate(-50%,${side > 0 ? 62 : -62}px)`; P.classList.add('spin'); const t = Date.now();
    try { await updateAll(); await wait(Math.max(0, 600 - (Date.now() - t))); tip('已经更新'); } catch (e) { tip('更新不到，请看看网络'); } run2 = false; off();
  });
}
setInterval(refresh, 30000); document.addEventListener('visibilitychange', refresh);
(async () => {
  renderTabs();
  try { const j = await api('me'); apply(j); if (j.setup) say('还没有设 MAIN_PASSWORD，请到 Railway 的 Variables 设定。'); else if (!j.me) askLogin(); else loadRooms().catch(() => {}); }
  catch (e) { say(e.message); }
})();

// ---------- sound and big-win effects
(function(){
  let ac = null, out = null, loop = null, beat = 0, next = 0, slow = 0, lastDing = 0, off = false;
  try{ off = localStorage.getItem('luxora-mute') === '1'; }catch(e){}
  function init(){
    try{
      if(!ac){
        const C = window.AudioContext || window.webkitAudioContext; if(!C) return;
        ac = new C(); out = ac.createGain(); out.gain.value = off ? 0 : .5;
        const k = ac.createDynamicsCompressor(); out.connect(k); k.connect(ac.destination);
      }
      if(ac.state !== 'running') ac.resume().catch(() => {});
    }catch(e){ ac = null; }
  }
  document.addEventListener('click', init, true);
  document.addEventListener('visibilitychange', () => { if(ac){ (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}); } });
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function note(m, t, len, vol, type, to){
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'triangle';
    o.frequency.setValueAtTime(hz(m), t); if(to) o.frequency.exponentialRampToValueAtTime(hz(to), t + len);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.01, len / 4)); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + .02);
  }
  function noise(t, len, vol, freq, q){
    const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = b.getChannelData(0);
    for(let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1; g.gain.value = vol; s.connect(f); f.connect(g); g.connect(out); s.start(t);
  }
  // the machine itself: the handle, the reels clicking past, a reel stopping
  const tick = (t, i) => { noise(t, .022, 1.1, i % 4 ? 2600 : 3300, 3); note(i % 4 ? 79 : 84, t, .028, .1, 'square'); note(50, t, .03, .16, 'sine'); };
  const pull = t => { noise(t, .07, 1.4, 500); note(45, t, .12, .5, 'sine', 33); for(let i = 0; i < 6; i++) noise(t + .08 + i * .035, .02, .8, 1800 + i * 200, 3); noise(t + .32, .09, 1.5, 420); note(43, t + .32, .16, .6, 'sine', 30); };
  function sched(){
    if(!ac) return;
    if(next < ac.currentTime) next = ac.currentTime + .03;
    while(next < ac.currentTime + .25){ tick(next, beat++); const left = slow - next; next += slow && left < .7 ? .06 + Math.min(.7, .7 - left) * .16 : .06; } // slows down before the last reel stops
  }
  const S = window.__snd = {
    start(ms){ S.stop(); if(!ac) return; beat = 0; pull(ac.currentTime); next = ac.currentTime + .42; slow = ms ? ac.currentTime + ms / 1000 : 0; sched(); loop = setInterval(sched, 90); },
    stop(){ if(loop){ clearInterval(loop); loop = null; } },
    ding(sp, i){
      if(navigator.vibrate) try{ navigator.vibrate(sp ? 80 : 15); }catch(e){}
      if(!ac || performance.now() - lastDing < 60) return; lastDing = performance.now();
      const t = ac.currentTime, m = 84 + [0, 2, 4, 7, 9][i % 5];
      noise(t, .06, 1.5, 700); note(48, t, .13, .6, 'sine', 34); note(m, t, .5, .34, 'sine'); note(m + 12, t, .3, .12, 'sine');
      if(sp) [0, 4, 7, 12].forEach((x, k) => note(84 + x, t + .08 * k, .5, .3, 'triangle'));
    },
    end(){ S.stop(); if(ac) [72, 76, 79].forEach((m, k) => note(m, ac.currentTime + .06 * k, .5, .25)); },
    win(){
      if(navigator.vibrate) try{ navigator.vibrate([0, 100, 1300, 300, 80, 200]); }catch(e){}
      if(!ac) return; const t = ac.currentTime, b = t + 1.4;
      note(48, t, 1.4, .3, 'sawtooth', 84);
      noise(b, .9, .9, 300); note(40, b, .7, .7, 'sine', 24);
      [[72,0],[72,.14],[72,.28],[76,.42],[79,.66],[76,.9],[79,1.04],[84,1.2]].forEach(([m, d], k) => { const L = k === 7 ? 1.2 : .26; note(m, b + d, L, .3, 'square'); note(m - 12, b + d, L, .3); note(m + 7, b + d, L, .14); });
      for(let i = 0; i < 26; i++) note(88 + Math.random() * 12, b + .2 + i * .085, .14, .1, 'sine');
    },
    muted: () => off,
    toggle(){ off = !off; if(out) out.gain.value = off ? 0 : .5; try{ localStorage.setItem('luxora-mute', off ? '1' : '0'); }catch(e){} return off; }
  };
  const base = window.celebrate;
  window.celebrate = function(item){
    base(item); S.win();
    const m = document.getElementById('spMsg'), f = m && m.parentNode; if(!f) return;
    f.style.background = 'rgba(42,7,16,.93)'; f.style.zIndex = 75;
    m.style.color = '#ffe08a'; m.style.fontSize = '26px'; m.style.textAlign = 'center'; m.style.padding = '0 16px'; m.style.position = 'relative';
    document.getElementById('spReveal').style.position = 'relative';
    const ray = document.createElement('div'); ray.className = 'fxRay'; f.prepend(ray);
    const t = document.createElement('div'); t.className = 'fxBig'; t.textContent = '中大奖！'; f.appendChild(t);
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){ ray.style.animation = 'none'; return; }
    const c = document.createElement('canvas'); c.className = 'fxCoin'; f.appendChild(c);
    const W = c.width = innerWidth, Hh = c.height = innerHeight, x = c.getContext('2d');
    const P = Array.from({length:110}, (_, i) => i < 50
      ? {x:W / 2, y:Hh * .5, vx:(Math.random() - .5) * 900, vy:-300 - Math.random() * 800, d:0}
      : {x:Math.random() * W, y:-30, vx:(Math.random() - .5) * 60, vy:150 + Math.random() * 200, d:Math.random() * 1.5});
    P.forEach(p => { p.r = 9 + Math.random() * 11; p.a = Math.random() * 6; p.s = 5 + Math.random() * 8; });
    let t0 = 0, last = 0;
    const tick = now => {
      if(!c.isConnected) return;
      if(!t0) t0 = last = now;
      const T = (now - t0) / 1000 - 1.4, dt = Math.min(.05, (now - last) / 1000); last = now;
      x.clearRect(0, 0, W, Hh);
      if(T > 0) P.forEach(p => {
        if(T < p.d) return;
        p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.s * dt;
        x.save(); x.translate(p.x, p.y); x.scale(Math.max(.15, Math.abs(Math.cos(p.a))), 1);
        x.beginPath(); x.arc(0, 0, p.r, 0, 7); x.fillStyle = '#ffd23f'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#b8790f'; x.stroke();
        x.beginPath(); x.arc(0, 0, p.r * .55, 0, 7); x.strokeStyle = '#e09a1a'; x.stroke(); x.restore();
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
})();

// ---------- eye button on every password box
(function () {
  const svg = open => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${open ? '' : '<path d="M4 4l16 16"/>'}</svg>`;
  const add = () => document.querySelectorAll('#modal input[type=password]:not([data-eye])').forEach(i => {
    i.dataset.eye = '1';
    const w = document.createElement('span'), b = document.createElement('button'); w.className = 'eye'; b.type = 'button';
    i.replaceWith(w); w.append(i, b);
    const set = open => { i.type = open ? 'text' : 'password'; b.innerHTML = svg(open); b.setAttribute('aria-label', open ? '隐藏密码' : '显示密码'); };
    set(false);
    b.onpointerdown = e => e.preventDefault(); // keep the keyboard open
    b.onclick = e => { e.preventDefault(); set(i.type === 'password'); };
    if (i.form) i.form.addEventListener('submit', () => set(false));
  });
  new MutationObserver(add).observe($('modal'), { childList: true }); add();
})();

// ---------- prize pictures: a plain white backdrop inside the photo is cleared, so the tile's own colour (white by day, black at night) shows
// only backdrop joined to the edge goes; pictures that fill their frame, like cards, and covers stay as they are
const CUT = new Map(), cutId = i => { const m = /\/img\/([^/?#]+)$/.exec(i.getAttribute('src') || ''); return m && !i.closest('.art,.pki,.avI,.hro,#hero') ? m[1] : ''; };
function clearBack(img) {
  const k = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k); if (w < 8 || h < 8) return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
  const im = g.getImageData(0, 0, w, h), d = im.data, n = w * h, lo = new Uint8Array(n), far = new Uint8Array(n);
  for (let p = 0; p < n; p++) lo[p] = d[p * 4 + 3] < 10 ? 255 : Math.min(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]);
  const light = p => d[p * 4 + 3] < 10 || lo[p] > 232 && Math.max(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) - lo[p] < 14;
  const edge = []; for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x); for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  const ok = edge.filter(light); if (ok.length < edge.length * 0.25) return null;
  const mid = v => v.sort((a, b) => a - b)[v.length >> 1], bg = [0, 1, 2].map(k => mid(ok.map(p => d[p * 4 + 3] < 10 ? 255 : d[p * 4 + k]))); // the backdrop's own shade
  for (let p = 0; p < n; p++) far[p] = d[p * 4 + 3] < 10 ? 0 : Math.max(Math.abs(d[p * 4] - bg[0]), Math.abs(d[p * 4 + 1] - bg[1]), Math.abs(d[p * 4 + 2] - bg[2]));
  const noise = mid(ok.map(p => far[p])), tight = Math.min(7, 2 + noise * 2), LOOSE = 8;
  const near = (p, f) => { const x = p % w; if (x) f(p - 1); if (x < w - 1) f(p + 1); if (p >= w) f(p - w); if (p < n - w) f(p + w); };
  // is anything set within r (a square)? outside the picture counts as not set
  const grow = (m, r) => { const run = (src, len, step, lines, jump) => { const o = new Uint8Array(n); for (let l = 0; l < lines; l++) { let s = l * jump, cnt = 0; for (let i = 0; i < Math.min(r, len); i++) cnt += src[s + i * step]; for (let i = 0; i < len; i++) { if (i + r < len) cnt += src[s + (i + r) * step]; if (i - r - 1 >= 0) cnt -= src[s + (i - r - 1) * step]; o[s + i * step] = cnt ? 1 : 0; } } return o; }; return run(run(m, w, 1, h, w), h, w, w, 1); };
  const flood = (from, may) => { const s = new Uint8Array(n), st = []; for (const p of from) if (may(p) && !s[p]) { s[p] = 1; st.push(p); } while (st.length) near(st.pop(), q => { if (!s[q] && may(q)) { s[q] = 1; st.push(q); } }); return s; };
  // connected pieces of a mask: [pixels, what they touch outside of the mask]
  const pieces = m => { const s = new Uint8Array(n), out = []; for (let p = 0; p < n; p++) if (m[p] && !s[p]) { const a = [p], rim = []; s[p] = 1; for (let i = 0; i < a.length; i++) near(a[i], q => { if (!m[q]) rim.push(q); else if (!s[q]) { s[q] = 1; a.push(q); } }); out.push([a, rim]); } return out; };
  // 1. backdrop: joined to the edge by a way that is wide enough, so a gap in a pale outline lets nothing in
  const solid = new Uint8Array(n); for (let p = 0; p < n; p++) solid[p] = far[p] > tight ? 1 : 0;
  const wide = grow(solid, 3), core = flood(edge, p => !wide[p]); let back = core;
  for (let r = 0; r < 7; r++) { const b = new Uint8Array(back); for (let p = 0; p < n; p++) if (!back[p] && far[p] <= (r < 4 ? tight : LOOSE)) near(p, q => { if (back[q]) b[p] = 1; }); back = b; }
  const ink = new Uint8Array(n); for (let p = 0; p < n; p++) ink[p] = lo[p] < 150 ? 1 : 0; const inky = grow(ink, 5);
  // 2. backdrop that is left over (narrow gaps, holes): goes when what is around it is dark; around something pale it is the thing itself
  const rest = new Uint8Array(n), all = flood(edge, p => far[p] < LOOSE); for (let p = 0; p < n; p++) rest[p] = !back[p] && all[p] ? 1 : 0;
  const R = Math.round(Math.max(w, h) * 0.055), no = m => { const o = new Uint8Array(n); for (let p = 0; p < n; p++) o[p] = m[p] ? 0 : 1; return o; }, deep = no(grow(no(rest), Math.round(R * 0.6)));
  for (const [a, rim] of pieces(rest)) { const t = rim.filter(q => !back[q]); if (!t.length) continue; let dark = 0; for (const q of t) if (inky[q]) dark++; let same = 0, big = 0; for (const p of a) { if (far[p] <= tight) same++; if (deep[p]) big = 1; }
    if (dark > t.length * 0.6 || big && same > a.length * 0.85) for (const p of a) back[p] = 1; }
  // 3. white that was taken out between two pale sides of the thing comes back
  const kept = new Uint8Array(n); for (let p = 0; p < n; p++) kept[p] = back[p] ? 0 : 1; const grey = new Uint8Array(n); for (let p = 0; p < n; p++) grey[p] = lo[p] < 230 ? 1 : 0; const sharp = grow(grey, 3); // where white was lost inside the thing its side fades softly; a real side has a grey edge
  const open = grow(no(grow(kept, R)), R), fill = new Uint8Array(n); for (let p = 0; p < n; p++) fill[p] = back[p] && !open[p] ? 1 : 0;
  for (const [a, rim] of pieces(fill)) { let pale = 0, side = 0, soft = 0; for (const q of rim) if (kept[q]) { side++; if (lo[q] > 205) pale++; if (!sharp[q]) soft++; } if (side > rim.length * 0.65 && pale > side * 0.75 && soft > side * 0.75 && !a.some(q => { const x = q % w; return !x || x === w - 1 || q < w || q >= n - w; })) for (const p of a) back[p] = 0; }
  // smooth outline: near-white specks and teeth at the border go
  const count = r => { const a = new Int32Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) for (let x = 0, t = 0; x < w; x++) { t += back[y * w + x] ? 0 : 1; a[(y + 1) * (w + 1) + x + 1] = a[y * (w + 1) + x + 1] + t; } return p => { const x = p % w, y = p / w | 0, x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1); return (a[y1 * (w + 1) + x1] - a[y0 * (w + 1) + x1] - a[y1 * (w + 1) + x0] + a[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)); }; };
  for (let k = 0; k < 3; k++) { const c4 = count(4), gone = []; for (let p = 0; p < n; p++) if (!back[p] && far[p] <= 12 && c4(p) < 0.45) gone.push(p); for (const p of gone) back[p] = 1; }
  let left = 0; for (let p = 0; p < n; p++) if (!back[p]) left++; if (left < n * 0.03) return null; // nearly all white: leave it
  // 4. soften the light rim that the photo leaves around the thing, but not on a white thing
  const seen = new Uint8Array(back), c2 = count(2);
  for (let r = 0; r < 2; r++) { const rim = []; for (let p = 0; p < n; p++) if (!seen[p]) { let e = 0; near(p, q => { if (seen[q]) e = 1; }); if (e) rim.push(p); }
    for (const p of rim) { if (lo[p] > 150) { let v = 255; near(p, q => { if (!back[q]) near(q, z => { if (!back[z]) near(z, y => { if (!back[y]) v = Math.min(v, lo[y]); }); }); }); if (v < 170) d[p * 4 + 3] = Math.min(d[p * 4 + 3], Math.round((255 - lo[p]) / 105 * 255)); else d[p * 4 + 3] = Math.min(d[p * 4 + 3], Math.round(Math.min(1, Math.max(0.15, (c2(p) - 0.25) / 0.45)) * 255)); } seen[p] = 1; } }
  for (let p = 0; p < n; p++) if (back[p]) d[p * 4 + 3] = 0;
  g.putImageData(im, 0, 0); return c;
}
// Finished pictures are kept on the phone, so the work is done once and not at every start. At night a picture whose white is still there stays hidden until it is ready.
const CUT_V = 'luxora-cut-2', WAIT = new Set(), jobs = []; let cutBusy = false;
const cutBox = (async () => { try { for (const k of await caches.keys()) if (k.startsWith('luxora-cut-') && k !== CUT_V) await caches.delete(k); const b = await caches.open(CUT_V), l = await b.keys(); for (const k of l.slice(0, Math.max(0, l.length - 300))) await b.delete(k); return b; } catch (e) { return null; } })();
// a quick look at a tiny copy: has it a white edge at all?
function whiteEdge(img) {
  try { const s = 24, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, s, s); const d = g.getImageData(0, 0, s, s).data; let n = 0;
    for (let p = 0; p < s * s; p++) { const x = p % s, y = p / s | 0; if (x && y && x < s - 1 && y < s - 1) continue; if (d[p * 4 + 3] < 10 || Math.min(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) > 222) n++; } return n > (4 * s - 4) * 0.12; } catch (e) { return true; }
}
const swapPic = i => { const id = cutId(i), u = CUT.get(id); if (u) i.src = u; else if (id && (WAIT.has(id) || !CUT.has(id))) i.classList.add('cutW'); else i.classList.remove('cutW'); }; // not looked at yet: hidden too
function cutDone(id, blob) {
  WAIT.delete(id); if (blob) CUT.set(id, URL.createObjectURL(blob));
  document.querySelectorAll('img').forEach(i => { if (cutId(i) === id) { if (blob) i.src = CUT.get(id); else i.classList.remove('cutW'); } });
}
// what is on the screen now comes first
const cutRank = id => { const open = $('ov').classList.contains('show'); let r = 9; document.querySelectorAll('img').forEach(i => { if (cutId(i) !== id) return; const q = i.getBoundingClientRect(), seen = q.width && q.bottom > 0 && q.top < innerHeight, top = !open || $('modal').contains(i); r = Math.min(r, top ? seen ? 0 : 1 : 2); }); return r; };
async function cutRun() {
  if (cutBusy) return; cutBusy = true;
  while (jobs.length) {
    await new Promise(r => setTimeout(r, 0)); // one picture at a time, so the screen stays smooth
    let k = 0, best = 99; jobs.forEach((q, i) => { const r = cutRank(q.id) + q.n * 3; if (r < best) { best = r; k = i; } }); const q = jobs.splice(k, 1)[0];
    try {
      const own = new Image(); own.src = '/img/' + q.id; await Promise.race([own.decode().catch(() => {}), new Promise(r => setTimeout(r, 6000))]); if (!own.naturalWidth) throw 0;
      const c = clearBack(own), blob = c && await new Promise(r => c.toBlob(r)); if (c) { c.width = c.height = 0; if (!blob) throw 0; }
      cutDone(q.id, blob); const b = await cutBox; if (b) b.put('/cut/' + q.id, new Response(blob || '', { headers: { 'Content-Type': blob ? 'image/png' : 'text/plain' } })).catch(() => {});
    } catch (e) { if (++q.n < 4) setTimeout(() => { jobs.push(q); cutRun(); }, 700 * q.n); else { cutDone(q.id, null); CUT.delete(q.id); } } // did not work: tried again, a few times now and once more when the picture is shown again
  }
  cutBusy = false;
}
document.addEventListener('load', async e => {
  const i = e.target; if (!i || i.tagName !== 'IMG') return; if (/^blob:/.test(i.src)) return i.classList.remove('cutW');
  const id = cutId(i); if (!id) return; if (CUT.has(id)) return swapPic(i); CUT.set(id, ''); if (whiteEdge(i)) WAIT.add(id); document.querySelectorAll('img').forEach(swapPic); if (!WAIT.has(id)) return;
  try { const b = await cutBox, r = b && await b.match('/cut/' + id); if (r) { const x = await r.blob(); return cutDone(id, x.size ? x : null); } } catch (x) {}
  jobs.push({ id, n: 0 }); cutRun();
}, true);
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.classList.remove('cutW'); }, true);
new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.tagName === 'IMG') swapPic(n); else n.querySelectorAll('img').forEach(swapPic); } }).observe(document.body, { childList: true, subtree: true });

// no menu, no selecting, no copying by a long press (or a right click), except in boxes to type in
for (const k of ['contextmenu', 'selectstart', 'dragstart', 'copy', 'cut']) document.addEventListener(k, e => { const t = e.target.nodeType === 1 ? e.target : e.target.parentElement; if (!(t && t.closest('input,textarea'))) e.preventDefault(); });
