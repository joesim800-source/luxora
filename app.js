// Luxora client. All draws, points and accounts are decided by the server.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let ME = null, SHOP = {boxes: [], pk: null}, CAT = '高爆赏', AUTO = null, BUSY = false;
const CATS = ['高爆赏', '卡牌', '零食', '潮玩'];

async function api(name, body) {
  const r = await fetch('/api/' + name, {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body || {}), credentials: 'same-origin'
  });
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) throw Object.assign(new Error(j.error || '出错了，请再试'), {code: r.status});
  return j;
}
function say(msg) { $('sayText').textContent = msg; $('say').classList.add('show'); }
$('sayOk').onclick = () => $('say').classList.remove('show');
function apply(j) {
  if (j.me) { ME = j.me; $('pts').textContent = ME.pts; }
  if (j.shop) SHOP = j.shop;
  $('adminBtn').hidden = !(ME && (ME.role === 'main' || ME.role === 'master'));
  $('daily').disabled = !!(ME && ME.daily);
  $('daily').textContent = ME && ME.daily ? '今天已领取' : '每日免费领 20 积分';
}
const boxOf = id => SHOP.boxes.find(b => b.id === id);
const fmt = n => (Math.round(n * 100) / 100).toString();

// ---------- login
function askLogin(msg) {
  $('modal').innerHTML = `<h2>登录</h2><div class="d">${esc(msg || '请输入你的用户名和密码。没有户口请找管理员开。')}</div>
    <label class="f">用户名<input id="lid" autocomplete="username"></label>
    <label class="f">密码<input id="lpw" type="password" autocomplete="current-password"></label>
    <div class="res" id="lerr"></div>
    <div class="row"><button class="btn" id="lgo">登录</button></div>`;
  $('ov').classList.add('show');
  const go = async () => {
    try {
      const j = await api('login', {id: $('lid').value.trim(), pw: $('lpw').value});
      apply(j); $('ov').classList.remove('show'); render();
    } catch (e) { $('lerr').textContent = e.message; }
  };
  $('lgo').onclick = go;
  $('lpw').onkeydown = e => { if (e.key === 'Enter') go(); };
}

// ---------- shop
function renderTabs() {
  $('tabs').innerHTML = CATS.map(c => `<button class="tab ${c === CAT ? 'on' : ''}" data-c="${c}">${c === '卡牌' ? 'PK' : c}</button>`).join('');
  document.querySelectorAll('.tab').forEach(b => b.onclick = () => { CAT = b.dataset.c; render(); });
}
function render() {
  renderTabs();
  const list = SHOP.boxes.filter(b => CAT === '高爆赏' || b.cat === CAT);
  $('grid').innerHTML = list.map(b => `
    <div class="card" data-id="${esc(b.id)}">
      <div class="art" style="background:${esc(b.bg || '#ffd23f')}">${b.img ? `<img src="/img/${esc(b.img)}" alt="" style="width:100%;height:100%;object-fit:cover">` : esc(b.e || '🎁')}</div>
      <div class="body"><div class="name">${esc(b.name)}</div><div class="desc">${esc(b.desc)}</div>
      <div class="price">${fmt(b.cost)} <small>积分 / 抽</small></div></div>
    </div>`).join('') || '<div class="res">这里还没有盲盒</div>';
  document.querySelectorAll('.card').forEach(c => c.onclick = () => openBox(c.dataset.id));
  if (CAT === '卡牌' && SHOP.pk) {
    $('grid').insertAdjacentHTML('beforebegin', '');
    $('grid').insertAdjacentHTML('beforeend', `<div class="card" id="pkCard" style="grid-column:1/-1;flex-direction:row;align-items:center;gap:12px;padding:12px;cursor:pointer">
      <div style="font-size:44px">🎲</div><div style="flex:1"><div class="name">1 号 还是 2 号</div>
      <div class="desc">每次 ${fmt(SHOP.pk.cost)} 积分，猜对拿 ${fmt(SHOP.pk.reward)} 积分</div></div></div>`);
    $('pkCard').onclick = openPk;
  }
}

function openBox(id) {
  const b = boxOf(id); if (!b) return;
  const total = b.pool.reduce((s, x) => s + (x.per ? 0 : x.w), 0) || 1;
  const sorted = [...b.pool].sort((x, y) => (y.t === 'SP') - (x.t === 'SP') || (y.t === 'A') - (x.t === 'A'));
  const st = (ME && ME.stats && ME.stats[b.id]) || {sp: 0, a: 0, total: 0};
  const pity = [];
  if (b.pitySp) pity.push(`距离必中 SP：还差 ${Math.max(0, b.pitySp - st.sp)} 抽`);
  if (b.pityA) pity.push(`距离必中 A：还差 ${Math.max(0, b.pityA - st.a)} 抽`);
  $('modal').innerHTML = `<h2>${esc(b.name)}</h2><div class="d">${esc(b.desc)} · 每抽 ${fmt(b.cost)} 积分</div>
    <div class="d" style="font-weight:700">${esc(pity.join(' · '))}</div>
    <div class="tiles">${sorted.map(x => `<div class="tile"><div class="tp">${esc(x.t)}</div><span class="te">${x.img ? `<img src="/img/${esc(x.img)}" alt="" style="width:100%;height:80px;object-fit:contain">` : esc(x.e)}</span><div>${esc(x.n)}</div><div class="sub">${x.per ? '保底奖' : (Math.round(x.w / total * 10000) / 100) + '%'} · 回收 ${fmt(x.sell)} 积分</div></div>`).join('')}</div>
    <div class="res" id="res"></div>
    <div class="row">
      <button class="btn alt" id="close">关闭</button>
      <button class="btn" id="d1">抽一次（${fmt(b.cost)}）</button>
      <button class="btn alt" id="a1">自动</button>
      <button class="btn" id="d10">10连抽（${fmt(b.cost * 10)}）</button>
      <button class="btn alt" id="a10">自动</button>
    </div>`;
  $('ov').classList.add('show');
  $('close').onclick = () => { stopAuto(); $('ov').classList.remove('show'); };
  $('d1').onclick = () => doDraw(b.id, 1);
  $('d10').onclick = () => doDraw(b.id, 10);
  $('a1').onclick = () => toggleAuto(b.id, 1);
  $('a10').onclick = () => toggleAuto(b.id, 10);
}

// ---------- draw
async function doDraw(boxId, n) {
  if (BUSY) return;
  if (!ME) return askLogin();
  BUSY = true;
  try {
    const j = await api('draw', {box: boxId, n});
    apply(j);
    await playSlot(boxOf(boxId), j.items, n);
    return true;
  } catch (e) {
    stopAuto();
    if (e.code === 401) return askLogin(e.message);
    say(e.message);
    return false;
  } finally { BUSY = false; }
}

function playSlot(box, items, n) {
  return new Promise(resolve => {
    const hit = items.map(i => box.pool[i]);
    const big = hit.some(x => x.t === 'SP');
    const reels = $('reels');
    reels.innerHTML = '';
    const strips = hit.map((x, k) => {
      const wrap = document.createElement('div');
      wrap.className = 'reel' + (n === 1 ? ' one' : '');
      const s = document.createElement('div'); s.className = 's';
      // a row of random pool items, the winner is the last one
      const cells = [];
      for (let i = 0; i < 18; i++) cells.push(box.pool[Math.floor(Math.random() * box.pool.length)]);
      cells.push(x);
      s.innerHTML = cells.map(c => `<div class="c">${c.img ? `<img src="/img/${esc(c.img)}" alt="" style="width:90%;height:90%;object-fit:contain">` : esc(c.e)}</div>`).join('');
      wrap.appendChild(s); reels.appendChild(wrap);
      return {s, wrap, x};
    });
    $('slN').textContent = '';
    $('slot').classList.add('show');
    $('slAuto').textContent = AUTO ? '停' : '自动';
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      strips.forEach(q => { q.s.style.transition = 'none'; q.s.style.transform = `translateY(-${18 * 88}px)`; });
      const lines = hit.filter(x => x.t !== 'C').map(x => x.n);
      $('slN').textContent = big ? '中大奖！' + (lines[0] || '') : hit.map(x => x.n).join('、');
      if (big) strips.forEach(q => q.x.t === 'SP' && q.wrap.classList.add('sp'));
      clearTimeout(timer);
      setTimeout(() => { $('slot').classList.remove('show'); showWin(hit); resolve(); }, big ? 1400 : 700);
    };
    strips.forEach((q, k) => {
      setTimeout(() => {
        q.s.style.transform = `translateY(-${18 * 88}px)`;
      }, 60 + k * 120);
    });
    const timer = setTimeout(finish, 1400 + n * 200);
    $('slSkip').onclick = finish;
  });
}
$('slAuto').onclick = () => { if (AUTO) stopAuto(); else { /* only stops; start from a draw button */ } };

function showWin(hit) {
  if (AUTO) return; // auto mode never pops up a window
  const list = hit.map(x => `${x.t === 'SP' ? '🌟 ' : ''}${esc(x.n)}`).join('<br>');
  $('modal').innerHTML = `<h2>抽到了</h2><div class="res" style="font-size:16px;line-height:1.7">${list}</div>
    <div class="row"><button class="btn alt" id="wclose">继续</button></div>`;
  $('ov').classList.add('show');
  $('wclose').onclick = () => { if (!AUTO) $('ov').classList.remove('show'); };
  if (!AUTO) return;
}

// ---------- auto
function toggleAuto(boxId, n) {
  if (AUTO) { stopAuto(); return; }
  AUTO = {boxId, n};
  $('slAuto').textContent = '停';
  step();
}
function stopAuto() { AUTO = null; }
async function step() {
  if (!AUTO) return;
  const {boxId, n} = AUTO;
  const b = boxOf(boxId);
  if (!b || !ME || ME.pts < b.cost * n) { stopAuto(); say('积分不够，自动停了'); return; }
  const ok = await doDraw(boxId, n);
  if (ok && AUTO) setTimeout(step, 300); else stopAuto();
}

// ---------- bag
function openBag() {
  if (!ME) return askLogin();
  const bag = ME.bag || [];
  const sum = bag.reduce((s, b) => s + (Number(b.v) || 0), 0);
  $('modal').innerHTML = `<h2>仓库</h2><div class="d">卖掉的东西会变成积分。卖掉后就不在仓库了。</div>
    ${bag.length ? bag.map(b => `<div class="li"><span>${esc(b.e)} ${esc(b.n)}</span><button class="btn alt" data-sell="${esc(b.id)}">卖 +${fmt(b.v)}</button></div>`).join('') : '<div class="res">仓库还是空的</div>'}
    <div class="row">${bag.length ? `<button class="btn" id="sellAll">全部卖掉 +${fmt(sum)}</button>` : ''}<button class="btn alt" id="bclose">关闭</button></div>`;
  $('ov').classList.add('show');
  $('bclose').onclick = () => $('ov').classList.remove('show');
  document.querySelectorAll('[data-sell]').forEach(el => el.onclick = async () => {
    try { apply(await api('sell', {item: el.dataset.sell})); openBag(); } catch (e) { say(e.message); }
  });
  if ($('sellAll')) $('sellAll').onclick = async () => {
    if (!$('sellAll').dataset.arm) { $('sellAll').dataset.arm = 1; $('sellAll').textContent = '再按一次确认'; return; }
    try { apply(await api('sell', {all: true})); openBag(); } catch (e) { say(e.message); }
  };
}
$('bagBtn').onclick = openBag;

// ---------- daily and PK
$('daily').onclick = async () => {
  if (!ME) return askLogin();
  try { apply(await api('daily')); render(); say('领到 20 积分'); } catch (e) { say(e.message); }
};
function openPk() {
  if (!ME) return askLogin();
  const k = SHOP.pk;
  $('modal').innerHTML = `<h2>1 号还是 2 号</h2><div class="d">每次 ${fmt(k.cost)} 积分，猜对拿 ${fmt(k.reward)} 积分。纯运气。</div>
    <div class="res" id="res">选一个</div>
    <div class="row" style="justify-content:center"><button class="btn" id="p1">${esc(k.n1)}</button><button class="btn" id="p2">${esc(k.n2)}</button></div>
    <div class="row"><button class="btn alt" id="pclose">关闭</button></div>`;
  $('ov').classList.add('show');
  $('pclose').onclick = () => $('ov').classList.remove('show');
  const play = async pick => {
    try {
      const j = await api('pk', {pick});
      apply(j);
      $('res').textContent = (j.win ? '猜对了！' : '没猜中。') + `开出 ${j.ans} 号`;
    } catch (e) { $('res').textContent = e.message; }
  };
  $('p1').onclick = () => play(1); $('p2').onclick = () => play(2);
}

// ---------- account
$('accBtn').onclick = () => {
  if (!ME) return askLogin();
  $('modal').innerHTML = `<h2>${esc(ME.name)}</h2><div class="d">ID：${esc(ME.id)} · 身份：${{main: '主管理员', master: '管理员', user: '玩家'}[ME.role]}</div>
    <div class="li"><span>积分</span><b>${fmt(ME.pts)}</b></div>
    <div class="li"><span>仓库</span><b>${(ME.bag || []).length} 件</b></div>
    <div class="row"><button class="btn alt" id="chpw">改密码</button><button class="btn alt" id="logout">登出</button><button class="btn alt" id="aclose">关闭</button></div>`;
  $('ov').classList.add('show');
  $('aclose').onclick = () => $('ov').classList.remove('show');
  $('logout').onclick = async () => { await api('logout'); location.reload(); };
  $('chpw').onclick = () => {
    $('modal').innerHTML = `<h2>改密码</h2><label class="f">旧密码<input id="op" type="password"></label><label class="f">新密码（至少 6 个字）<input id="np" type="password"></label><div class="row"><button class="btn alt" id="aclose2">取消</button><button class="btn" id="cpw">保存</button></div>`;
    $('aclose2').onclick = () => $('ov').classList.remove('show');
    $('cpw').onclick = async () => {
      try { await api('password', {old: $('op').value, pw: $('np').value}); say('密码已改'); $('ov').classList.remove('show'); }
      catch (e) { say(e.message); }
    };
  };
};

// ---------- admin (main and master)
$('adminBtn').onclick = openAdmin;
async function openAdmin() {
  let list = [];
  try { list = (await api('users')).users; } catch (e) { say(e.message); return; }
  const isMain = ME.role === 'main';
  $('modal').innerHTML = `<h2>后台 · ${isMain ? 'Main' : 'Master'}</h2>
    <div class="d">${isMain ? '你可以开 Master 和玩家户口，也能调积分。' : '你可以开玩家户口，并给玩家加减积分。'}</div>
    <div class="user"><b>开新户口</b>
      <label class="f">用户名（3-20 个英文字母或数字）<input id="nid"></label>
      <label class="f">名字<input id="nname"></label>
      <label class="f">密码（至少 6 个字）<input id="npw" type="password"></label>
      <label class="f">开户口时送的积分<input id="npts" type="number" value="0" min="0"></label>
      ${isMain ? '<label class="f">身份<select id="nrole"><option value="user">玩家</option><option value="master">Master</option></select></label>' : ''}
      <div class="row"><button class="btn" id="addU">开户口</button></div>
    </div>
    <div class="d" style="font-weight:700">我开的户口</div>
    ${list.map(u => `<div class="user ${u.ok ? '' : 'off'}" data-u="${esc(u.id)}">
      <div class="h"><div><b>${esc(u.name)}</b> <span class="sub">${esc(u.id)} · ${u.role === 'master' ? 'Master' : '玩家'} · ${u.ok ? '正常' : '已停用'}</span></div><b>${fmt(u.pts)} 积分</b></div>
      <div class="row" style="justify-content:flex-start">
        <input type="number" class="amt" placeholder="积分" style="width:90px;font:inherit;padding:6px;border:2px solid var(--ink);border-radius:8px">
        <button class="btn alt" data-act="give">加/扣</button>
        <button class="btn alt" data-act="tog">${u.ok ? '停用' : '开通'}</button>
        <button class="btn alt" data-act="pw">重设密码</button>
        <button class="btn alt" data-act="del">删除</button>
      </div></div>`).join('') || '<div class="res">还没有户口</div>'}
    <div class="row"><button class="btn alt" id="aX">关闭</button></div>`;
  $('ov').classList.add('show');
  $('aX').onclick = () => $('ov').classList.remove('show');
  $('addU').onclick = async () => {
    try {
      await api('addUser', {id: $('nid').value.trim().toLowerCase(), name: $('nname').value, pw: $('npw').value, pts: Number($('npts').value) || 0, role: isMain && $('nrole') ? $('nrole').value : 'user'});
      say('户口已开'); openAdmin();
    } catch (e) { say(e.message); }
  };
  document.querySelectorAll('[data-u] [data-act]').forEach(btn => btn.onclick = async () => {
    const id = btn.closest('[data-u]').dataset.u, act = btn.dataset.act;
    try {
      if (act === 'give') {
        const n = Number(btn.parentElement.querySelector('.amt').value);
        if (!n) return say('请先填积分（负数是扣分）');
        await api('points', {id, n});
      } else if (act === 'tog') await api('toggleUser', {id});
      else if (act === 'pw') {
        const pw = prompt('新密码（至少 6 个字）');
        if (!pw) return;
        await api('resetPw', {id, pw});
      } else if (act === 'del') {
        if (!btn.dataset.arm) { btn.dataset.arm = 1; btn.textContent = '再按确认'; return; }
        await api('delUser', {id});
      }
      openAdmin();
    } catch (e) { say(e.message); }
  });
}

// ---------- start
(async function start() {
  try {
    const j = await api('me');
    apply(j);
    if (!j.me) { if (!j.setup) { say('服务器还没设 MAIN_PASSWORD，请找管理员在 Railway 设定。'); } else askLogin(); }
    render();
  } catch (e) { say('连不上服务器，请刷新再试'); }
})();
