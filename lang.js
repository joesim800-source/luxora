// Two languages. The page is written in Chinese; in English mode every text that appears is translated here.
let LANG = 'zh';
try { if (localStorage.getItem('luxora-lang') === 'en') LANG = 'en'; } catch (e) {}
document.documentElement.lang = LANG === 'en' ? 'en' : 'zh-CN';
const FLAG = {
  zh: '<svg viewBox="0 0 30 20"><path fill="#de2910" d="M0 0h30v20H0z"/><path fill="#ffde00" d="M5 2l.7 2.1h2.2L6.1 5.4l.7 2.1L5 6.2 3.2 7.5l.7-2.1L2.1 4.1h2.2zM10 1.4l.3.7h.8l-.6.5.2.8-.7-.5-.7.5.2-.8-.6-.5h.8zM12 3.4l.3.7h.8l-.6.5.2.8-.7-.5-.7.5.2-.8-.6-.5h.8zM12 6.2l.3.7h.8l-.6.5.2.8-.7-.5-.7.5.2-.8-.6-.5h.8zM10 8.2l.3.7h.8l-.6.5.2.8-.7-.5-.7.5.2-.8-.6-.5h.8z"/></svg>',
  en: '<svg viewBox="0 0 60 40"><path fill="#012169" d="M0 0h60v40H0z"/><path stroke="#fff" stroke-width="8" d="M0 0l60 40M60 0L0 40"/><path stroke="#c8102e" stroke-width="3" d="M0 0l60 40M60 0L0 40"/><path stroke="#fff" stroke-width="13" d="M30 0v40M0 20h60"/><path stroke="#c8102e" stroke-width="8" d="M30 0v40M0 20h60"/></svg>'
};
const flags = () => `<span class="lang">${[['zh', '中文'], ['en', 'EN']].map(([k, n]) => `<button type="button" data-lang="${k}" class="${k === LANG ? 'on' : ''}" aria-label="${k === 'zh' ? 'Chinese' : 'English'}" data-raw>${FLAG[k]}${n}</button>`).join('')}</span>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-lang]'); if (!b || b.dataset.lang === LANG) return;
  try { localStorage.setItem('luxora-lang', b.dataset.lang); sessionStorage.setItem('luxora-nointro', '1'); } catch (x) {}
  location.reload();
});

const DICT = {
  '后台': 'Admin', '每日免费领 20 积分': 'Claim 20 free pts', '今天已领取': 'Claimed today', '装到主页': 'Install', '仓库': 'Storage', '我的户口': 'Account', '我的积分': 'My points', '积分': 'pts',
  '高爆赏': 'Hot', '零食': 'Snacks', '潮玩': 'Toys', '知道了': 'OK', '好': 'OK', '关闭': 'Close', '取消': 'Cancel', '保存': 'Save', '返回': 'Back', '编辑': 'Edit', '删除': 'Delete', '删': 'Delete',
  '登录': 'Log in', '用户名': 'Username', '密码': 'Password', '先看看': 'Just browse', '请输入用户名和密码。没有户口，请找管理员开。': 'Enter your username and password. No account? Ask the admin to open one.',
  '显示密码': 'Show password', '隐藏密码': 'Hide password', '连不上服务器，请检查网络再试': 'Cannot reach the server. Check your connection and try again.', '出错了，请再试一次': 'Something went wrong. Please try again.',
  '还没有设 MAIN_PASSWORD，请到 Railway 的 Variables 设定。': 'MAIN_PASSWORD is not set. Set it in Railway under Variables.',
  '查看抽奖数据': 'View draw stats', '抽奖数据': 'Draw stats', '收起': 'Hide', '总抽数': 'Total draws', '次': 'draws', '大家一起累积，有人中就归 0': 'shared count, resets when anyone wins', '这里的次数是全部玩家加起来的。任何一个人抽到 SP，大家的 SP 次数一起归 0，再重新累积。': 'These counts add up the draws of all players. When anyone wins an SP, the SP count goes back to 0 for everyone.', '自动': 'Auto', '停': 'Stop',
  '这个盲盒已经下架了': 'This box is no longer available', '积分不够，自动停了': 'Not enough points, auto stopped', '10连抽结果': '10-draw results', '恭喜抽到': 'You got', '已放进仓库': 'Saved to your storage',
  '♠ 幸运转轮 ♣': '♠ LUCKY SPIN ♣', '转动中…': 'Spinning…', '跳过': 'Skip', '开声音': 'Sound on', '关声音': 'Sound off', '10 连抽完成': '10 draws done', '中大奖！': 'JACKPOT!',
  '卖掉的东西会变成积分，卖掉就没有了，要再抽到才有。': 'Sold items turn into points and are gone until you draw them again.', '仓库还是空的': 'Your storage is empty', '再按一次确认全部卖掉': 'Tap again to sell all', '领到 20 积分。': 'You got 20 points.',
  '只用虚拟积分，不能提现': 'Virtual points only, no cash-out', '打开仓库': 'Open storage', '我的仓库': 'My storage', '改密码': 'Change password', '登出': 'Log out', '旧密码': 'Old password', '新密码（最少 6 个字）': 'New password (at least 6 characters)', '密码改好了。': 'Password changed.', '玩家': 'Player',
  '装到手机主页': 'Install on your phone', '1. 用 Safari 打开这个页面': '1. Open this page in Safari', '2. 点底部的“分享”按钮': '2. Tap the Share button', '3. 选“添加到主屏幕”': '3. Choose “Add to Home Screen”', '1. 用 Chrome 打开这个页面': '1. Open this page in Chrome', '2. 点右上角菜单': '2. Tap the menu at the top right', '3. 选“安装应用”或“添加到主屏幕”': '3. Choose “Install app” or “Add to Home screen”', '直接安装': 'Install now',
  '选一个': 'Pick one', '后台 · Main': 'Admin · Main', '后台 · Master': 'Admin · Master', '你是最高级，全部都可以控制。': 'You have full control of everything.',
  '还没有加 Volume：每次更新，户口、积分和设置都会清空。请在 Railway 给 luxora 加 Volume，路径填 /data。': 'No Volume yet: every update wipes accounts, points and settings. Add a Volume to luxora in Railway, mounted at /data.',
  '用户户口': 'Player accounts', '开户口、放积分、扣积分、停用': 'Open accounts, add or take points, disable', '盲盒和机率': 'Boxes and odds', '奖品、机率、保底、价钱、图片（只有 Main）': 'Prizes, odds, guarantees, price, pictures (Main only)', 'PK 设置': 'PK settings', '积分、机率、图片（只有 Main）': 'Points, odds, pictures (Main only)', '开 Master 户口，他可以帮你开用户': 'Open Master accounts, who can open players for you', '给自己加 100 积分': 'Give myself 100 pts',
  'Master 户口': 'Master accounts', 'Master 可以开用户、放分、扣分、停用自己开的用户。不可以改盲盒、机率和 PK。': 'A Master can open players, add or take points, and disable players they opened. They cannot change boxes, odds or PK.', '积分是免费送的，只能在游戏里玩，不能买卖，也不能换钱。': 'Points are free and only for play. They cannot be bought, sold or exchanged for money.',
  '用户名（3 到 20 个英文字母或数字）': 'Username (3 to 20 letters or numbers)', '名字': 'Name', '密码（最少 6 个字，开好后给他）': 'Password (at least 6 characters, give it to them)', '多放多少积分（新户口已送 5）': 'Extra points (new accounts already get 5)', '开户口': 'Open account', '（已停用）': '(disabled)', '现在有': 'Balance', '放分': 'Add', '扣分': 'Take', '新密码': 'New password', '停用': 'Disable', '开通': 'Enable', '还没有户口。': 'No accounts yet.', '请填多少积分。': 'Enter how many points.', '再按一次删除': 'Tap again to delete',
  '图片太大': 'Picture is too large', '上传中…': 'Uploading…', '图片已上传，记得按保存': 'Picture uploaded. Remember to save.', '上传失败，请换一张照片再试': 'Upload failed. Try another picture.', '选一个盲盒来修改，或新增一个。': 'Pick a box to edit, or add a new one.', '+ 新盲盒': '+ New box', '编辑盲盒': 'Edit box', '说明': 'Description', '英文名字（可以不填）': 'English name (optional)', '英文说明（可以不填）': 'English description (optional)', '每抽积分': 'Points per draw', '抽满几次必中 SP（0 = 不保底）': 'Guaranteed SP after how many draws (0 = off)', '抽满几次必中 A（0 = 不保底）': 'Guaranteed A after how many draws (0 = off)', '分类': 'Category', '照片（不选就保留原来的）': 'Picture (leave empty to keep the current one)',
  '+ 加奖品': '+ Add prize', '删除盲盒': 'Delete box', '再按一次确认删除': 'Tap again to delete', '图标': 'Icon', '奖品名字': 'Prize name', '英文名（可以不填）': 'English name (optional)', '等级': 'Tier', '机率%': 'Odds %', '卖出得积分': 'Sells for', '送积分': 'Bonus pts', '过了': 'After', '出': 'gives', '图片': 'Picture', '新盲盒': 'New box', '新奖品': 'New prize', '普通奖品': 'Common prize', 'SP 大奖': 'SP grand prize',
  '每次积分': 'Points per play', '猜对奖励积分': 'Points for a correct guess', '第一个号码的名字': 'Name of the first side', '第二个号码的名字': 'Name of the second side', '第一个号码的英文名（可以不填）': 'English name of the first side (optional)', '第二个号码的英文名（可以不填）': 'English name of the second side (optional)', '第一个号码开出的机率（%，会公开显示）': 'Odds of the first side (%, shown to players)', '第一个号码图片': 'Picture of the first side', '第二个号码图片': 'Picture of the second side',
  '数据报表': 'Reports', '每天几个人玩、登录、玩几次、输赢多少分': 'Players, logins, plays, points won and lost by day', '今天': 'Today', '昨天': 'Yesterday', '7 天': '7 days', '本月': 'Month', '登入': 'Logins', '由': 'From', '到': 'To', '有玩的人': 'Players active', '登录次数': 'Logins', '玩的次数': 'Plays', '总共用了': 'Points spent', '总共赢回': 'Points won', '玩家输赢': 'Players net', '每个玩家': 'By player', '现有积分': 'Balance', '玩': 'Plays', '输赢': 'Net', '已删除': 'Deleted', '还没有玩家': 'No players yet', '全部': 'Total', '每天': 'By day', '日期': 'Date', '几个人玩': 'Players',
  '输赢 = 抽到的东西可以卖的积分，减掉用掉的积分。红色是玩家输，绿色是玩家赢。10连抽算 10 次。': 'Net = what the drawn items sell for, minus the points spent. Red means the player lost, green means the player won. A 10-draw counts as 10 plays.',
  
  '最少要有一个奖品填机率%': 'At least one prize needs odds %', '填 0 或 1 = 用上面的机率%': '0 or 1 = use the odds above', '全部改用机率%（次数变 0）': 'Use odds % for all (counts to 0)', '有填次数的：填 1000，就是全部玩家加起来前 1000 次一定不出，过了才随机出（大概第 1001 到 1300 次之间），出了重新算。没填次数的，就照机率% 出。次数只有你看到，玩家看到的是平均机率。': 'With a count: 1000 means the prize cannot come out in the first 1000 draws of all players together, then comes out at random (about draw 1001 to 1300), and the count restarts. Without a count, the odds % is used. Only you see the count; players see the average chance.', '机率写着“平均”的奖品，要大家一起抽够次数之后才会出，出了再重新累积。': 'Prizes marked “avg” can only come out after enough draws by all players together. After one is won, the count starts again.',
  '“出几次”不能比“每几次”大': 'The win count cannot be larger than the draw count',
  '保险箱里一共': 'Total in the safe', '保险箱': 'Safe', '← 仓库': '← Storage', '放进': 'Keep', '放进保险箱': 'Put in the safe', '拿出来': 'Take out', '保险箱还是空的': 'The safe is empty', '放在这里的东西不会被卖掉。想卖就先拿出来。': 'Items here cannot be sold. Take them out first if you want to sell.', '卖掉的东西会变成积分，卖掉就没有了。想留着的，放进保险箱。': 'Sold items turn into points and are gone. Put items you want to keep in the safe.',
  // server messages
  '找不到这个户口': 'Account not found', '你不能管理这个户口': 'You cannot manage this account', '密码最少 6 个字': 'Password needs at least 6 characters', '试太多次了，请等 10 分钟再试': 'Too many tries. Please wait 10 minutes.', '用户名或密码不对': 'Wrong username or password', '这个户口停用了，请联系管理员': 'This account is disabled. Please contact the admin.', 'Main 的密码要在 Railway 的 Variables 改': 'Change the Main password in Railway under Variables', '旧密码不对': 'Old password is wrong', '找不到这个盲盒': 'Box not found', '仓库满了，请先卖掉一些东西': 'Storage is full. Sell something first.', '这个东西已经不在仓库了': 'This item is no longer in your storage', '今天已经领了': 'Already claimed today', '用户名要 3 到 20 个英文字母或数字': 'Username must be 3 to 20 letters or numbers', '这个用户名有人用了': 'This username is taken', '请填 0.01 到 100000 的积分': 'Enter 0.01 to 100000 points', '最少要有一个奖品': 'Add at least one prize', '请填每抽要多少积分': 'Enter the points per draw', '机率要 0 到 100': 'Odds must be 0 to 100', '请填每次要多少积分': 'Enter the points per play', '这张图片不能用，请换一张': 'This picture cannot be used. Try another.', '没有这个功能': 'Not available', '不支持': 'Not supported', '太大了': 'Too large', '资料不对': 'Bad data', '请先登录': 'Please log in', '你没有权限': 'You do not have permission', '服务器出错，请再试一次': 'Server error. Please try again.',
  // sample boxes
  '热浪传说': 'Heatwave Legend', '火凤凰系列': 'Phoenix series', '火凤凰': 'Phoenix', '月影卡': 'Moonshadow Card', '海浪卡': 'Ocean Card', '星光卡': 'Starlight Card', '草叶卡': 'Leaf Card', '小礼物': 'Small Gift', '食光宝盒': 'Snack Time Box', '零食主题': 'Snack theme', '零食大礼包': 'Mega Snack Pack', '巧克力礼盒': 'Chocolate Gift Box', '饼干盒': 'Cookie Box', '糖果': 'Candy', '陀螺战斗赏': 'Spinner Battle', '玩具主题': 'Toy theme', '传说陀螺': 'Legend Spinner', '金属陀螺': 'Metal Spinner', '发射器': 'Launcher', '贴纸': 'Sticker', '星海对决': 'Star Duel', '火焰竞技': 'Flame Arena', '月影神秘': 'Moon Mystery'
};
const PAT = [
  [/^平均 (.+%)$/, 'avg $1'],
  [/^我抽了 (\d+) 次$/, 'I drew $1 times'],
  [/^用回以前的：过了 (\d+) 次出 (\d+) 次$/, 'Use the old count: after $1, gives $2'],
  [/^用 ([\d.]+)$/, 'spent $1'], [/^赢 ([\d.]+)$/, 'won $1'], [/^积分 \/ 抽$/, 'pts / draw'], [/^抽一次（(.+) 积分）$/, 'Draw 1 ($1 pts)'], [/^10连抽（(.+) 积分）$/, 'Draw 10 ($1 pts)'], [/^([\d.]+) 抽$/, '$1 draws'], [/^([\d.]+) 积分$/, '$1 pts'],
  [/^(.*) · 每抽 (.+) 积分$/, '$1 · $2 pts per draw'], [/^(再抽 .+) · (再抽 .+)$/, '$1 · $2'], [/^再抽 (\d+) 次内必中 (\w+)$/, 'Guaranteed $2 within $1 draws'], [/^抽到：(.+)$/, 'You got: $1'], [/^恭喜抽到 (.+)！$/, 'You got $1!'],
  [/^收到 (.+) 积分，现在有 (.+) 积分。$/, 'You received $1 points. Balance: $2.'], [/^管理员扣了 (.+) 积分，现在有 (.+) 积分。$/, 'The admin took $1 points. Balance: $2.'],
  [/^积分不够：你有 (.+) 积分，这次要 (.+) 积分。可以去仓库卖东西，或领每日积分。$/, 'Not enough points: you have $1, this costs $2. Sell items in your storage or claim your daily points.'], [/^积分不够，要 (.+) 积分$/, 'Not enough points, you need $1'],
  [/^卖 \+(.+)$/, 'Sell +$1'], [/^全部卖掉 \+(.+)$/, 'Sell all +$1'], [/^(\d+) 件$/, '$1 items'], [/^用户名：(\S+) · 由 (\S+) 开$/, 'Username: $1 · opened by $2'], [/^用户名：(\S+) · (\S+)$/, 'Username: $1 · $2'], [/^用户名：(\S+)$/, 'Username: $1'],
  [/^每次 (.+) 积分，猜对拿 ([\d.]+)$/, '$1 pts per play, win $2'], [/^每次 (.+) 积分，猜对拿 (.+) 积分。(.+) 开出的机率 (.+)%，(.+) 开出的机率 (.+)%。$/, '$1 points per play, a correct guess wins $2. Odds: $3 $4%, $5 $6%.'], [/^猜对 (\d+) 次 · 猜错 (\d+) 次$/, 'Right $1 · Wrong $2'], [/^开出 (.+)，猜对了！\+(.+) 积分$/, 'Result: $1. Correct! +$2 points'], [/^开出 (.+)，没猜中。$/, 'Result: $1. Not this time.'], [/^(\d+) 号$/, 'No. $1'],
  [/^全部户口 \((\d+)\)$/, 'All accounts ($1)'], [/^户口开好了。用户名：(.+)。把用户名和密码给他就可以登录。$/, 'Account opened. Username: $1. Give them the username and password to log in.'], [/^目前合计：([\d.]+)%，剩下的 (.+)% 会归机率最大的那个$/, 'Total now: $1%. The remaining $2% goes to the most common prize.'], [/^目前合计：([\d.]+)%，超过的 (.+)% 会从机率最大的那个扣$/, 'Total now: $1%. The extra $2% is taken from the most common prize.'], [/^目前合计：([\d.]+)%$/, 'Total now: $1%'], [/^第 (\d+) 个对战名字$/, 'Name of match $1'], [/^第 (\d+) 个对战英文名（可以不填）$/, 'English name of match $1 (optional)'], [/^第 (\d+) 个对战图片$/, 'Picture of match $1']
];
function tr(s) {
  if (LANG !== 'en' || !/[\u4e00-\u9fff]/.test(s)) return s;
  const [, a, m, z] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  if (Object.hasOwn(DICT, m)) return a + DICT[m] + z;
  for (const [re, out] of PAT) { const g = re.exec(m); if (g) return a + out.replace(/\$(\d)/g, (_, i) => tr(g[i])) + z; }
  return s;
}
// the English name of a box, prize or match when one was filled in
const nm = x => LANG === 'en' && x.en || x.n, bn = b => LANG === 'en' && b.nameEn || b.name, bd = b => LANG === 'en' && b.descEn || b.desc;
if (LANG === 'en') {
  const fix = n => {
    if (n.nodeType === 3) { if (/^(SCRIPT|STYLE)$/.test(n.parentNode && n.parentNode.nodeName) || (n.parentElement && n.parentElement.closest('[data-raw]'))) return; const t = tr(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
    else if (n.nodeType === 1) { ['placeholder', 'aria-label'].forEach(k => { const v = n.getAttribute(k); if (v) { const t = tr(v); if (t !== v) n.setAttribute(k, t); } }); n.childNodes.forEach(fix); }
  };
  document.title = 'Luxora Virtual Blind Box (Demo)';
  fix(document.body);
  new MutationObserver(l => l.forEach(m => m.type === 'childList' ? m.addedNodes.forEach(fix) : fix(m.target))).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-label'] });
}
