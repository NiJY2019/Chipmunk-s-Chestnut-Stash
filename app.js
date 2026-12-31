'use strict';
// 金额一律以“分”存为整数，避免浮点误差
const KEY = 'jz-data-v1';
const DEFAULT_CATS = ['服饰', '外食', '超市', '交通', '居住', '娱乐', '医疗', '其他'];
const fresh = () => ({
  cats: DEFAULT_CATS.map((name, i) => ({ id: 'c' + i, name })),
  entries: [],            // {id, cat, cents, date:'YYYY-MM-DD'}
  budget: { total: 0, cats: {} } // 每周预算（分），0 = 未设
});

let db = fresh();
try { db = JSON.parse(localStorage.getItem(KEY)) || db; } catch { /* 数据损坏时用空白数据 */ }
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch { alert('保存失败：手机存储空间不足或浏览器禁止存储'); }
};

// ---------- 日期工具（本地时区） ----------
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const monday = d => addDays(d, -((d.getDay() + 6) % 7));
const md = d => `${d.getMonth() + 1}/${d.getDate()}`;

// ---------- 汇总 ----------
const between = (from, to) => { const a = iso(from), b = iso(to); return db.entries.filter(e => e.date >= a && e.date <= b); };
const sum = list => list.reduce((t, e) => t + e.cents, 0);
const weekOf = d => between(monday(d), addDays(monday(d), 6));
const monthOf = d => between(addMonths(d, 0), addDays(addMonths(d, 1), -1));
const byCat = list => list.reduce((m, e) => (m[e.cat] = (m[e.cat] || 0) + e.cents, m), {});

const yuan = c => '¥' + (c / 100).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
const short = c => !c ? '' : c >= 1000000 ? (c / 1000000).toFixed(1) + '万' : String(Math.round(c / 100));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const catName = id => (db.cats.find(c => c.id === id) || { name: '未知' }).name;
const activeCats = () => db.cats.filter(c => !c.hidden);

// ---------- 状态 ----------
const state = { tab: 'add', calMode: 'month', cursor: new Date(), period: 'week', cat: null };
const $ = s => document.querySelector(s);

const entryList = (list, showDate) => list.length
  ? [...list].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).map(e =>
    `<div class="item"><span>${esc(catName(e.cat))}${showDate ? ` <span class="mute">${md(parse(e.date))}</span>` : ''}</span>
     <span>${yuan(e.cents)} <button data-del="${e.id}" aria-label="删除">删除</button></span></div>`).join('')
  : '<p class="mute">暂无记录</p>';

const catBars = list => {
  const rows = Object.entries(byCat(list)).sort((a, b) => b[1] - a[1]);
  const total = sum(list);
  return rows.map(([id, c]) =>
    `<div class="row"><span>${esc(catName(id))}</span><span style="text-align:right">${yuan(c)} · ${Math.round(c / total * 100)}%</span></div>
     <div class="track"><i style="width:${c / rows[0][1] * 100}%"></i></div>`).join('') || '<p class="mute">暂无记录</p>';
};

const seg = (attr, options, current) => `<div class="row seg">${options.map(([v, label]) =>
  `<button data-${attr}="${v}" class="${v === current ? 'on' : ''}">${label}</button>`).join('')}</div>`;

// ---------- 页面 ----------
function addPage() {
  const now = new Date(), today = between(now, now);
  return `<div class="card"><div class="mute">今天支出</div><div class="big">${yuan(sum(today))}</div>
      <div class="mute">本周 ${yuan(sum(weekOf(now)))} · 本月 ${yuan(sum(monthOf(now)))}</div></div>
    <div class="grid">${activeCats().map(c => `<button data-cat="${c.id}">${esc(c.name)}</button>`).join('')}</div>
    <div class="card"><h2>今天明细</h2>${entryList(today)}</div>`;
}

function calPage() {
  const cur = state.cursor, mode = state.calMode, sel = iso(cur);
  let title, list, body = '', from, count;
  if (mode === 'month') {
    title = `${cur.getFullYear()}年${cur.getMonth() + 1}月`;
    list = monthOf(cur);
    from = monday(addMonths(cur, 0));
    const last = addDays(addMonths(cur, 1), -1);
    count = Math.round((addDays(monday(last), 6) - from) / 864e5) + 1;
  } else if (mode === 'week') {
    from = monday(cur); count = 7;
    title = `${md(from)} – ${md(addDays(from, 6))}`;
    list = weekOf(cur);
  } else {
    title = `${cur.getFullYear()}年${md(cur)}`;
    list = between(cur, cur);
  }
  if (count) {
    body = '<div class="card"><div class="cal">' + [...'一二三四五六日'].map(w => `<span class="mute">${w}</span>`).join('');
    for (let i = 0; i < count; i++) {
      const d = addDays(from, i), k = iso(d);
      const cls = [k === sel ? 'sel' : '', mode === 'month' && d.getMonth() !== cur.getMonth() ? 'out' : ''].join(' ');
      body += `<button data-day="${k}" class="${cls}">${d.getDate()}<small>${short(sum(between(d, d)))}</small></button>`;
    }
    body += '</div></div>';
  }
  const day = between(cur, cur);
  let detail = `<div class="card"><h2>${md(cur)} 明细 · ${yuan(sum(day))}</h2>${entryList(day)}
      <p class="mute" style="margin:10px 0 6px">补记到 ${md(cur)}</p>
      <div class="grid mini">${activeCats().map(c => `<button data-cat="${c.id}">${esc(c.name)}</button>`).join('')}</div></div>`;
  if (mode === 'week') detail += `<div class="card"><h2>本周明细</h2>${entryList(list, true)}</div>`;
  return seg('mode', [['day', '日'], ['week', '周'], ['month', '月']], mode) +
    `<div class="card head"><div class="row"><button data-step="-1" aria-label="上一个">‹</button><b>${title}</b><button data-step="1" aria-label="下一个">›</button></div>
     <div class="big">${yuan(sum(list))}</div></div>${body}${detail}`;
}

// 过去 n 个完整周（不含本周）中，从首次记账起算的均值
function history(now, n = 4) {
  const first = db.entries.reduce((m, e) => !m || e.date < m ? e.date : m, '');
  const weeks = [];
  for (let i = 1; i <= n; i++) {
    const start = addDays(monday(now), -7 * i);
    if (first && iso(addDays(start, 6)) >= first) weeks.push(weekOf(start));
  }
  const all = weeks.flat(), cats = byCat(all);
  for (const k in cats) cats[k] = Math.round(cats[k] / weeks.length);
  return { n: weeks.length, total: weeks.length ? Math.round(sum(all) / weeks.length) : 0, cats };
}

function advice(now = new Date()) {
  const week = weekOf(now), total = sum(week), cats = byCat(week), h = history(now), b = db.budget;
  const out = [];
  const check = (label, spent, limit) => {
    if (!limit) return;
    const p = spent / limit;
    if (p > 1) out.push(['bad', `${label}超预算 ${yuan(spent - limit)}（${yuan(spent)} / ${yuan(limit)}）`]);
    else if (p > 0.8) out.push(['warn', `${label}已用 ${Math.round(p * 100)}% 预算，剩余 ${yuan(limit - spent)}`]);
  };
  check('本周总支出', total, b.total);
  for (const c of activeCats()) check(`「${c.name}」`, cats[c.id] || 0, b.cats[c.id]);
  if (h.n) {
    if (total > h.total * 1.2) out.push(['bad', `本周比过去${h.n}周均值（${yuan(h.total)}）高 ${Math.round((total / h.total - 1) * 100)}%`]);
    for (const [id, c] of Object.entries(cats)) {
      const avg = h.cats[id] || 0;
      if (avg && c > avg * 1.3 && c - avg > 5000) out.push(['warn', `「${catName(id)}」比均值多 ${yuan(c - avg)}，下周可优先控制`]);
    }
    const caps = [b.total, h.total].filter(Boolean);
    const cap = Math.min(...caps);
    if (caps.length) out.push(['', `下周建议总支出控制在 ${yuan(cap)} 以内（日均 ${yuan(Math.round(cap / 7))}）`]);
    const top = Object.entries(h.cats).sort((a, c) => c[1] - a[1])[0];
    if (top) out.push(['', `近期最大支出是「${catName(top[0])}」（周均 ${yuan(top[1])}），压缩 10% 每周可省 ${yuan(Math.round(top[1] / 10))}`]);
  } else {
    out.push(['', b.total ? `下周建议总支出控制在 ${yuan(b.total)} 以内` : '记录满一周后会对比历史给出建议；也可先在“设置”里设周预算']);
  }
  return out;
}

function statsPage() {
  const now = new Date(), isWeek = state.period === 'week';
  const periods = [];
  for (let i = isWeek ? 7 : 5; i >= 0; i--) {
    const d = isWeek ? addDays(monday(now), -7 * i) : addMonths(now, -i);
    periods.push({ label: isWeek ? md(d) : `${d.getMonth() + 1}月`, list: isWeek ? weekOf(d) : monthOf(d) });
  }
  const max = Math.max(1, ...periods.map(p => sum(p.list)));
  // 本周每日
  const days = [...'一二三四五六日'].map((w, i) => { const d = addDays(monday(now), i); return { label: w, c: sum(between(d, d)) }; });
  const dmax = Math.max(1, ...days.map(d => d.c));
  const bars = (items, m) => `<div class="bars">${items.map(x =>
    `<div><b>${short(x.c)}</b><i style="height:${x.c / m * 130}px"></i><span>${x.label}</span></div>`).join('')}</div>`;
  return `<div class="card"><h2>建议与警示</h2>${advice(now).map(([k, t]) => `<div class="alert ${k}">${esc(t)}</div>`).join('')}</div>
    <div class="card"><h2>本周每日</h2>${bars(days, dmax)}</div>
    ${seg('period', [['week', '按周'], ['month', '按月']], state.period)}
    <div class="card"><h2>${isWeek ? '近 8 周' : '近 6 个月'}</h2>${bars(periods.map(p => ({ label: p.label, c: sum(p.list) })), max)}</div>
    <div class="card"><h2>${isWeek ? '本周' : '本月'}分类</h2>${catBars(periods[periods.length - 1].list)}</div>`;
}

function setPage() {
  const val = c => c ? c / 100 : '';
  return `<div class="card"><h2>每周预算（元）</h2>
      <div class="item"><span>总预算</span><input style="width:130px" inputmode="decimal" data-budget="" value="${val(db.budget.total)}"></div>
      ${activeCats().map(c => `<div class="item"><span>${esc(c.name)}</span><input style="width:130px" inputmode="decimal" data-budget="${c.id}" value="${val(db.budget.cats[c.id])}"></div>`).join('')}
    </div>
    <div class="card"><h2>类别</h2>
      ${activeCats().map(c => `<div class="item"><span>${esc(c.name)}</span><span><button data-rename="${c.id}">改名</button> <button data-remove="${c.id}">删除</button></span></div>`).join('')}
      <div class="item"><button data-newcat>＋ 新增类别</button></div></div>
    <div class="card"><h2>数据备份</h2><p class="mute">数据只存在本机，建议定期导出。</p>
      <div class="row"><button data-export>导出</button><button data-import>导入</button></div>
      <input type="file" id="file" accept=".json,application/json" hidden></div>`;
}

function render() {
  $('#view').innerHTML = { add: addPage, cal: calPage, stats: statsPage, set: setPage }[state.tab]();
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === state.tab));
}

// ---------- 操作 ----------
// 返回分；无效返回 NaN
const toCents = s => {
  const t = s.trim().replace(/[，,]/g, '.');
  return /^\d{1,8}(\.\d{0,2})?$|^\.\d{1,2}$/.test(t) ? Math.round(Number(t) * 100) : NaN;
};

const askName = old => {
  const name = (prompt('类别名称', old) || '').trim().slice(0, 8);
  return name && !activeCats().some(c => c.name === name) ? name : null;
};

async function exportData() {
  const file = new File([JSON.stringify(db)], `记账备份-${iso(new Date())}.json`, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch { /* 用户取消 */ }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
}

async function importData(file) {
  try {
    const d = JSON.parse(await file.text());
    const ok = Array.isArray(d.cats) && Array.isArray(d.entries) && d.budget && d.budget.cats &&
      d.cats.every(c => /^\w+$/.test(c.id) && typeof c.name === 'string') &&
      d.entries.every(e => Number.isInteger(e.id) && Number.isInteger(e.cents) && /^\d{4}-\d\d-\d\d$/.test(e.date));
    if (!ok) throw new Error('bad');
    if (!confirm(`导入将覆盖当前数据（备份含 ${d.entries.length} 条记录），继续？`)) return;
    db = d; save(); render();
  } catch { alert('导入失败：不是有效的备份文件'); }
}

document.addEventListener('click', ev => {
  const t = ev.target.closest('button');
  if (!t) return;
  const d = t.dataset;
  if (d.tab) state.tab = d.tab;
  else if (d.cat) {
    state.cat = d.cat;
    $('#entry-title').textContent = catName(d.cat);
    $('#amount').value = '';
    $('#date').value = iso(state.tab === 'cal' ? state.cursor : new Date());
    $('#sheet').showModal();
    $('#amount').focus(); // 须在点击事件内同步调用，iOS 才弹键盘
    return;
  }
  else if (t.id === 'cancel') { $('#sheet').close(); return; }
  else if (d.mode) state.calMode = d.mode;
  else if (d.period) state.period = d.period;
  else if (d.day) state.cursor = parse(d.day);
  else if (d.step) {
    const n = Number(d.step), c = state.cursor;
    state.cursor = state.calMode === 'month' ? addMonths(c, n) : addDays(c, n * (state.calMode === 'week' ? 7 : 1));
  }
  else if (d.del) {
    if (!confirm('删除这条记录？')) return;
    db.entries = db.entries.filter(e => e.id !== Number(d.del)); save();
  }
  else if (d.rename) {
    const name = askName(catName(d.rename));
    if (name) { db.cats.find(c => c.id === d.rename).name = name; save(); }
  }
  else if (d.remove) {
    if (!confirm(`删除类别「${catName(d.remove)}」？历史记录保留。`)) return;
    db.cats.find(c => c.id === d.remove).hidden = true;
    delete db.budget.cats[d.remove]; save();
  }
  else if ('newcat' in d) {
    const name = askName('');
    if (name) { db.cats.push({ id: 'c' + Date.now(), name }); save(); }
  }
  else if ('export' in d) { exportData(); return; }
  else if ('import' in d) { $('#file').click(); return; }
  else return;
  render();
});

document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'file' && t.files[0]) { importData(t.files[0]); return; }
  if (t.dataset.budget === undefined) return;
  const cents = t.value.trim() ? toCents(t.value) : 0;
  if (Number.isNaN(cents)) { alert('请输入有效金额'); render(); return; }
  if (t.dataset.budget) db.budget.cats[t.dataset.budget] = cents;
  else db.budget.total = cents;
  save();
});

$('#entry').addEventListener('submit', ev => {
  ev.preventDefault();
  const cents = toCents($('#amount').value);
  if (!(cents > 0)) { $('#amount').focus(); return; }
  db.entries.push({ id: Date.now(), cat: state.cat, cents, date: $('#date').value || iso(new Date()) });
  save();
  $('#sheet').close();
  render();
});

// 从后台切回时刷新（跨天后“今天”要更新）
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.tab !== 'set') render(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
render();
