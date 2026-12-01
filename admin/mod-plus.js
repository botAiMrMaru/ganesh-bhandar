/* Extra back-office tools: charts, expiry, reorder, dead stock, margins,
   bulk prices, price history, labels, daily closing, monthly P&L, supplier
   dues, stock CSV, app PIN, live order sync, shortcuts, richer search.
   Does not replace existing Dashboard, Reports, Night summary, Customers,
   Tally import, Audit log, or the orders board. */
'use strict';
(() => {
const { h, rs, num, today, fdt, fd, toast, S, can, dialog, form, table, kpi, panel, pill, reg, get, loadLib, $ } = GB;
const daysAgo = n => GBDB.istDate(new Date(Date.now() - n * 864e5));
const r2 = n => GBDB.r2(n);
const soldMap = (inv, orders, items, days) => {
  const from = daysAgo(days - 1), bysku = new Map((items || []).map(i => [i.sku, i])), sold = {};
  (inv || []).filter(b => b.status !== 'cancelled' && GBDB.istDate(new Date(b.at)) >= from).forEach(b => (b.items || []).forEach(l => {
    if (l.item_id) sold[l.item_id] = (sold[l.item_id] || 0) + Number(l.qty || 0);
  }));
  (orders || []).filter(o => o.status !== 'cancelled' && GBDB.istDate(new Date(o.created_at)) >= from).forEach(o => (o.items || []).forEach(l => {
    const it = bysku.get(l.id); if (it) sold[it.id] = (sold[it.id] || 0) + Number(l.qty || 0);
  }));
  return sold;
};
const bars = (rows, key, val) => {
  const mx = Math.max(1, ...rows.map(r => Number(val(r))));
  return h('div', { class: 'chart-bars', role: 'img' }, rows.map(r => {
    const b = h('div', { title: `${key(r)}: ${rs(val(r))}` }, h('span', null, key(r)));
    b.style.height = (Number(val(r)) / mx * 100) + '%';
    return b;
  }));
};
const csvEscape = s => { const t = String(s == null ? '' : s); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const downloadText = (name, text, mime) => {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: mime || 'text/csv;charset=utf-8' })), download: name });
  document.body.append(a); a.click(); a.remove();
};
const exportCsv = (name, cols, rows) => {
  const head = cols.map(c => csvEscape(c.label || c.k)).join(',');
  const body = rows.map(r => cols.map(c => csvEscape(c.v ? c.v(r) : r[c.k])).join(',')).join('\n');
  downloadText(name + '.csv', '\uFEFF' + head + '\n' + body);
};
const periodButtons = (cur, go) => h('div', { class: 'seg', role: 'group' },
  [['day', 'Day'], ['week', 'Week'], ['month', 'Month']].map(([k, l]) =>
    h('button', { type: 'button', class: 'btn sm ' + (cur === k ? '' : 'ghost'), 'aria-pressed': cur === k, onclick: () => go(k) }, l)));

// ---------------- Sales chart (day / week / month) ----------------
reg({ id: 'chart', title: 'Sales chart', group: 'Overview', perm: 'reports', icon: '📈', async render(v, q) {
  const mode = q.get('p') || 'day';
  const [inv0, ex] = await Promise.all([get('invoices', { gte: { at: daysAgo(400) } }), can('accounts') ? get('expenses', { gte: { at: daysAgo(400) } }) : []]);
  const live = inv0.filter(i => i.status !== 'cancelled');
  const bucket = at => {
    const d = GBDB.istDate(new Date(at));
    if (mode === 'month') return d.slice(0, 7);
    if (mode === 'week') { const dt = new Date(d + 'T00:00:00+05:30'); const day = (dt.getDay() + 6) % 7; dt.setDate(dt.getDate() - day); return GBDB.istDate(dt); }
    return d;
  };
  const n = mode === 'month' ? 12 : mode === 'week' ? 12 : 30;
  const keys = [];
  if (mode === 'day') for (let i = n - 1; i >= 0; i--) keys.push(daysAgo(i));
  else if (mode === 'week') { for (let i = n - 1; i >= 0; i--) { const dt = new Date(); const day = (dt.getDay() + 6) % 7; dt.setDate(dt.getDate() - day - i * 7); keys.push(GBDB.istDate(dt)); } }
  else { const now = today().slice(0, 7); let [y, m] = now.split('-').map(Number); for (let i = 0; i < n; i++) { const mm = m - i, yy = y + Math.floor((mm - 1) / 12); const mo = ((mm - 1) % 12 + 12) % 12 + 1; keys.unshift(yy + '-' + String(mo).padStart(2, '0')); } }
  const sales = {}, cost = {}, bills = {}, cash = {}, upi = {}, cred = {};
  keys.forEach(k => { sales[k] = cost[k] = bills[k] = cash[k] = upi[k] = cred[k] = 0; });
  live.forEach(i => { const k = bucket(i.at); if (!(k in sales)) return; sales[k] += Number(i.total); cost[k] += Number(i.cost_total || 0); bills[k]++; const m = i.payment_mode; if (m === 'upi') upi[k] += Number(i.total); else if (m === 'credit') cred[k] += Number(i.total); else cash[k] += Number(i.total); });
  const rows = keys.map(k => ({ k, n: bills[k], amt: r2(sales[k]), cost: r2(cost[k]), gp: r2(sales[k] - cost[k]), cash: r2(cash[k]), upi: r2(upi[k]), credit: r2(cred[k]) }));
  const tot = rows.reduce((s, r) => s + r.amt, 0), label = k => mode === 'day' ? k.slice(8) : mode === 'week' ? 'w ' + k.slice(5) : k.slice(2);
  v.append(
    h('div', { class: 'tools' }, periodButtons(mode, p => location.hash = '#/chart?p=' + p), h('span', { class: 'sp' }),
      h('button', { class: 'btn sm o', type: 'button', onclick: () => exportCsv('sales-chart-' + mode, [{ k: 'k', label: 'Period' }, { k: 'n', label: 'Bills' }, { k: 'amt', label: 'Sales' }, { k: 'cost', label: 'Cost' }, { k: 'gp', label: 'Gross profit' }, { k: 'cash', label: 'Cash' }, { k: 'upi', label: 'UPI' }, { k: 'credit', label: 'Udhaar' }], rows) }, 'Download CSV')),
    h('div', { class: 'cards' }, kpi('Sales', rs(tot), `${rows.length} ${mode}s`, 'good'), kpi('Bills', rows.reduce((s, r) => s + r.n, 0)), kpi('Cash', rs(rows.reduce((s, r) => s + r.cash, 0))), kpi('UPI', rs(rows.reduce((s, r) => s + r.upi, 0)))),
    panel('Sales by ' + mode, bars(rows, r => label(r.k), r => r.amt), h('p', { class: 'sm mut' }, 'Tap a column in the table for the exact figure. This is in addition to Reports and the dashboard.' )),
    table([{ k: 'k', label: 'Period' }, { k: 'n', label: 'Bills', num: true }, { k: 'amt', label: 'Sales', num: true, money: true }, { k: 'cash', label: 'Cash', num: true, money: true }, { k: 'upi', label: 'UPI', num: true, money: true }, { k: 'credit', label: 'Udhaar', num: true, money: true }, { k: 'gp', label: 'Gross profit', num: true, money: true }],
      rows, { name: 'sales-chart-' + mode, foot: { amt: tot, cash: rows.reduce((s, r) => s + r.cash, 0), upi: rows.reduce((s, r) => s + r.upi, 0), credit: rows.reduce((s, r) => s + r.credit, 0), gp: rows.reduce((s, r) => s + r.gp, 0) } })
  );
} });

// ---------------- Expiry tracker ----------------
reg({ id: 'expiry', title: 'Expiry dates', group: 'Stock', perm: 'inventory', icon: '⌛', async render(v, q) {
  const f = q.get('f') || '30';
  const [batches, items] = await Promise.all([get('batches'), get('items')]);
  const by = new Map(items.map(i => [i.id, i])), todayD = today();
  const rows = batches.filter(b => b.expiry && Number(b.qty) > 0).map(b => {
    const it = by.get(b.item_id) || {}; const days = Math.round((new Date(b.expiry + 'T00:00:00+05:30') - new Date(todayD + 'T00:00:00+05:30')) / 864e5);
    return { batch: b, it, days, expiry: b.expiry, qty: Number(b.qty), name: it.name || '—', sku: it.sku || '', cat: it.cat || '' };
  }).sort((a, b) => a.days - b.days);
  const match = r => f === 'all' ? true : f === 'expired' ? r.days < 0 : r.days <= Number(f);
  const view = rows.filter(match), expired = rows.filter(r => r.days < 0), d7 = rows.filter(r => r.days >= 0 && r.days <= 7), d30 = rows.filter(r => r.days > 7 && r.days <= 30);
  const filt = (k, l) => h('button', { type: 'button', class: 'btn sm ' + (f === k ? '' : 'ghost'), onclick: () => location.hash = '#/expiry?f=' + k }, l);
  v.append(
    h('div', { class: 'cards' }, kpi('Expired', expired.length, 'already past date', expired.length ? 'bad' : ''), kpi('Next 7 days', d7.length, '', d7.length ? 'warn' : ''), kpi('8–30 days', d30.length, '', d30.length ? 'warn' : ''), kpi('All dated batches', rows.length, 'with stock left')),
    h('div', { class: 'tools' }, filt('expired', 'Expired'), filt('7', '7 days'), filt('30', '30 days'), filt('60', '60 days'), filt('all', 'All'), h('span', { class: 'sp' }),
      h('button', { class: 'btn sm o', type: 'button', onclick: () => exportCsv('expiry-' + f, [{ k: 'name', label: 'Item' }, { k: 'sku', label: 'SKU' }, { k: 'expiry', label: 'Expiry' }, { k: 'days', label: 'Days left' }, { k: 'qty', label: 'Qty' }], view) }, 'Download CSV')),
    table([{ k: 'name', label: 'Item' }, { k: 'sku', label: 'SKU' }, { k: 'batch_no', label: 'Batch', v: r => r.batch.batch_no || '—' }, { k: 'expiry', label: 'Expiry', v: r => fd(r.expiry) },
      { k: 'days', label: 'Days left', num: true, render: r => pill(r.days < 0 ? 'Expired' : (r.days + ' d'), r.days < 0 ? 'bad' : r.days <= 7 ? 'warn' : r.days <= 30 ? 'info' : 'ok') },
      { k: 'qty', label: 'Qty', num: true }], view, { name: 'expiry-' + f, empty: 'No batches match this filter. Add expiry dates when you receive a purchase order.' })
  );
} });

// ---------------- Reorder list from sales speed ----------------
reg({ id: 'reorder', title: 'Reorder list', group: 'Stock', perm: 'inventory', icon: '🛒', async render(v) {
  const [items, inv, orders] = await Promise.all([get('items'), can('sales') ? get('invoices', { gte: { at: daysAgo(30) } }) : [], can('orders') ? get('orders', { order: 'created_at', desc: true, limit: 500 }) : []]);
  const sold = soldMap(inv, orders, items, 30);
  const rows = items.filter(i => i.active !== false && i.track_stock).map(i => {
    const st = Number(i.stock_qty) || 0, s30 = sold[i.id] || 0, rl = Number(i.reorder_level) || 0, rate = s30 / 30;
    const left = rate > 0 ? st / rate : null;
    const need = Math.ceil(Math.max(rl * 2 - st, rate * 21 - st, 0));
    return Object.assign({}, i, { sold30: s30, rate: r2(rate), daysLeft: left == null ? null : Math.round(left), need, est: r2(need * Number(i.purchase_price || 0)), flag: st <= rl || (left != null && left < 10) });
  }).filter(i => i.flag && i.need > 0).sort((a, b) => (a.daysLeft == null ? 999 : a.daysLeft) - (b.daysLeft == null ? 999 : b.daysLeft));
  const tot = rows.reduce((s, r) => s + r.est, 0);
  const text = rows.map(r => `${r.name} – ${num(r.need)} ${r.unit || ''}`).join('\n');
  v.append(
    h('p', { class: 'sm mut' }, 'Suggested from the last 30 days of sales speed, plus anything already at or below its reorder level. Aim is about three weeks of cover.'),
    h('div', { class: 'cards' }, kpi('Items to order', rows.length, '', rows.length ? 'warn' : 'good'), kpi('Estimated cost', rs(tot), 'at purchase price')),
    h('div', { class: 'tools' },
      h('button', { class: 'btn sm o', type: 'button', onclick: () => navigator.clipboard.writeText(text).then(() => toast('List copied')) }, 'Copy list'),
      h('button', { class: 'btn sm o', type: 'button', onclick: () => exportCsv('reorder-list', [{ k: 'sku', label: 'SKU' }, { k: 'name', label: 'Item' }, { k: 'stock_qty', label: 'Stock' }, { k: 'sold30', label: 'Sold 30d' }, { k: 'daysLeft', label: 'Days left' }, { k: 'need', label: 'Order qty' }, { k: 'est', label: 'Est. cost' }], rows) }, 'Download CSV'),
      h('button', { class: 'btn sm', type: 'button', onclick: () => GB.buySuggest && GB.buySuggest(items, inv, orders) }, 'Open as purchase list')),
    table([{ k: 'name', label: 'Item' }, { k: 'sku', label: 'SKU' }, { k: 'stock_qty', label: 'Stock', num: true, v: r => Number(r.stock_qty) }, { k: 'sold30', label: 'Sold 30d', num: true }, { k: 'rate', label: 'Per day', num: true },
      { k: 'daysLeft', label: 'Days left', num: true, render: r => r.daysLeft == null ? '—' : pill(r.daysLeft, r.daysLeft < 7 ? 'bad' : r.daysLeft < 14 ? 'warn' : '') },
      { k: 'need', label: 'Order', num: true }, { k: 'est', label: 'Est. cost', num: true, money: true }], rows, { name: 'reorder-list', foot: { est: tot }, empty: 'Nothing needs ordering right now.' })
  );
} });

// ---------------- Slow / dead stock ----------------
reg({ id: 'deadstock', title: 'Slow & dead stock', group: 'Stock', perm: 'inventory', icon: '🐢', async render(v, q) {
  const days = Number(q.get('d') || 60);
  const [items, inv, orders] = await Promise.all([get('items'), can('sales') ? get('invoices', { gte: { at: daysAgo(Math.max(days, 180)) } }) : [], can('orders') ? get('orders', { order: 'created_at', desc: true, limit: 2000 }) : []]);
  const sold = soldMap(inv, orders, items, days);
  const rows = items.filter(i => i.active !== false && Number(i.stock_qty) > 0).map(i => {
    const st = Number(i.stock_qty) || 0, s = sold[i.id] || 0, cost = st * Number(i.purchase_price || 0), retail = st * Number(i.price || 0);
    return { name: i.name, sku: i.sku, cat: i.cat, stock: st, sold: s, cost: r2(cost), retail: r2(retail), days, status: s === 0 ? 'dead' : s < Math.max(1, st * 0.1) ? 'slow' : 'ok' };
  }).filter(r => r.status !== 'ok').sort((a, b) => b.cost - a.cost);
  const dead = rows.filter(r => r.status === 'dead'), slow = rows.filter(r => r.status === 'slow');
  const filt = d => h('button', { type: 'button', class: 'btn sm ' + (days === d ? '' : 'ghost'), onclick: () => location.hash = '#/deadstock?d=' + d }, d + ' days');
  v.append(
    h('p', { class: 'sm mut' }, 'Dead = not sold at all in this period, but still in stock. Slow = sold very little compared with what is sitting on the shelf.'),
    h('div', { class: 'tools' }, filt(30), filt(60), filt(90), filt(180), h('span', { class: 'sp' }),
      h('button', { class: 'btn sm o', type: 'button', onclick: () => exportCsv('slow-dead-stock-' + days, [{ k: 'status', label: 'Status' }, { k: 'name', label: 'Item' }, { k: 'sku', label: 'SKU' }, { k: 'stock', label: 'Stock' }, { k: 'sold', label: 'Sold' }, { k: 'cost', label: 'Stock cost' }, { k: 'retail', label: 'Stock at selling price' }], rows) }, 'Download CSV')),
    h('div', { class: 'cards' }, kpi('Dead items', dead.length, 'no sales', dead.length ? 'bad' : ''), kpi('Slow items', slow.length, 'very few sales', slow.length ? 'warn' : ''), kpi('Money tied up', rs(rows.reduce((s, r) => s + r.cost, 0)), 'at purchase price', 'warn')),
    table([{ k: 'status', label: 'Status', render: r => pill(r.status === 'dead' ? 'Dead' : 'Slow', r.status === 'dead' ? 'bad' : 'warn') }, { k: 'name', label: 'Item' }, { k: 'sku', label: 'SKU' }, { k: 'cat', label: 'Category' },
      { k: 'stock', label: 'Stock', num: true }, { k: 'sold', label: 'Sold in period', num: true }, { k: 'cost', label: 'Stock cost', num: true, money: true }, { k: 'retail', label: 'At selling price', num: true, money: true }],
      rows, { name: 'dead-stock-' + days, foot: { cost: rows.reduce((s, r) => s + r.cost, 0), retail: rows.reduce((s, r) => s + r.retail, 0) }, empty: 'No slow or dead stock in this period.' })
  );
} });

// ---------------- Item-wise profit margins ----------------
reg({ id: 'margins', title: 'Item margins', group: 'Accounts', perm: 'reports', icon: '💹', async render(v, q) {
  const from = q.get('from') || daysAgo(29), to = q.get('to') || today();
  const inv = (await get('invoices')).filter(i => i.status !== 'cancelled' && GBDB.istDate(new Date(i.at)) >= from && GBDB.istDate(new Date(i.at)) <= to);
  const m = {};
  inv.forEach(i => (i.items || []).forEach(l => {
    const k = l.item_id || l.name; const row = m[k] = m[k] || { k, name: l.name, qty: 0, amt: 0, cost: 0 };
    row.qty += Number(l.qty || 0); row.amt += Number(l.amount != null ? l.amount : Number(l.qty || 0) * Number(l.rate || l.price || 0)); row.cost += Number(l.cost || 0);
  }));
  const rows = Object.values(m).map(r => { r.gp = r2(r.amt - r.cost); r.margin = r.amt ? r2((r.amt - r.cost) / r.amt * 100) : 0; r.amt = r2(r.amt); r.cost = r2(r.cost); return r; }).sort((a, b) => b.gp - a.gp);
  v.append(
    h('div', { class: 'tools' }, h('input', { class: 'inp sm', type: 'date', value: from, id: 'mf', 'aria-label': 'From' }), h('input', { class: 'inp sm', type: 'date', value: to, id: 'mt', 'aria-label': 'To' }),
      h('button', { class: 'btn sm', type: 'button', onclick: () => location.hash = `#/margins?from=${$('#mf').value}&to=${$('#mt').value}` }, 'Show'),
      h('button', { class: 'btn sm o', type: 'button', onclick: () => exportCsv('item-margins', [{ k: 'name', label: 'Item' }, { k: 'qty', label: 'Qty' }, { k: 'amt', label: 'Sales' }, { k: 'cost', label: 'Cost' }, { k: 'gp', label: 'Gross profit' }, { k: 'margin', label: 'Margin %' }], rows) }, 'Download CSV')),
    h('div', { class: 'cards' }, kpi('Sales', rs(rows.reduce((s, r) => s + r.amt, 0))), kpi('Gross profit', rs(rows.reduce((s, r) => s + r.gp, 0))), kpi('Items sold', rows.length)),
    table([{ k: 'name', label: 'Item' }, { k: 'qty', label: 'Qty', num: true }, { k: 'amt', label: 'Sales', num: true, money: true }, { k: 'cost', label: 'Cost', num: true, money: true },
      { k: 'gp', label: 'Gross profit', num: true, money: true }, { k: 'margin', label: 'Margin %', num: true, render: r => pill((r.margin || 0).toFixed(1) + '%', r.margin < 5 ? 'bad' : r.margin < 15 ? 'warn' : 'ok') }],
      rows, { name: 'item-margins', sort: 'gp', desc: true, foot: { amt: rows.reduce((s, r) => s + r.amt, 0), cost: rows.reduce((s, r) => s + r.cost, 0), gp: rows.reduce((s, r) => s + r.gp, 0) }, empty: 'No sales in this period.' }),
    h('p', { class: 'sm mut' }, 'Margin uses the cost saved on each bill. Items with no purchase price show 100% margin — set purchase prices for a true picture.')
  );
} });

// ---------------- Daily closing (cash vs UPI) ----------------
reg({ id: 'closing', title: 'Daily closing', group: 'Accounts', perm: 'accounts', icon: '🔒', async render(v, q) {
  const d = q.get('d') || today();
  const [inv, orders, pays, exps] = await Promise.all([
    get('invoices', { gte: { at: d + 'T00:00:00+05:30' }, lte: { at: d + 'T23:59:59+05:30' } }),
    can('orders') ? get('orders', { order: 'created_at', desc: true, limit: 1000 }) : [],
    get('payments', { eq: { at: d } }), get('expenses', { eq: { at: d } })]);
  const live = inv.filter(i => i.status !== 'cancelled' && GBDB.istDate(new Date(i.at)) === d);
  const by = m => live.filter(i => i.payment_mode === m);
  const sum = (a, fn) => a.reduce((s, x) => s + Number(fn ? fn(x) : x), 0);
  const deliv = orders.filter(o => o.status === 'delivered' && GBDB.istDate(new Date(o.updated_at || o.created_at)) === d);
  const cod = deliv.filter(o => o.payment === 'cod'), upiDel = deliv.filter(o => o.payment !== 'cod' && o.payment_verified);
  const pin = pays.filter(p => p.direction === 'in'), pout = pays.filter(p => p.direction === 'out');
  const cashBills = sum(by('cash'), i => i.total), upiBills = sum(by('upi'), i => i.total), cardBills = sum(by('card'), i => i.total), creditBills = sum(by('credit'), i => i.total);
  const cashIn = cashBills + sum(cod, o => o.total) + sum(pin.filter(p => p.mode === 'cash'), p => p.amount);
  const upiIn = upiBills + sum(upiDel, o => o.total) + sum(pin.filter(p => p.mode === 'upi'), p => p.amount);
  const cashExp = sum(exps.filter(e => e.mode === 'cash'), e => e.amount), upiExp = sum(exps.filter(e => e.mode === 'upi'), e => e.amount);
  const cashPayOut = sum(pout.filter(p => p.mode === 'cash'), p => p.amount), upiPayOut = sum(pout.filter(p => p.mode === 'upi'), p => p.amount);
  const cashNet = cashIn - cashExp - cashPayOut, upiNet = upiIn - upiExp - upiPayOut;
  const lines = [
    { k: 'Counter cash bills', a: cashBills }, { k: 'Counter UPI bills', a: upiBills }, { k: 'Counter card bills', a: cardBills }, { k: 'Udhaar (credit) bills', a: creditBills },
    { k: 'Online COD collected', a: sum(cod, o => o.total) }, { k: 'Online UPI verified', a: sum(upiDel, o => o.total) },
    { k: 'Other cash in', a: sum(pin.filter(p => p.mode === 'cash'), p => p.amount) }, { k: 'Other UPI in', a: sum(pin.filter(p => p.mode === 'upi'), p => p.amount) },
    { k: 'Cash expenses', a: -cashExp }, { k: 'UPI expenses', a: -upiExp }, { k: 'Cash paid out', a: -cashPayOut }, { k: 'UPI paid out', a: -upiPayOut },
    { k: 'Expected cash in hand', a: cashNet }, { k: 'Expected UPI / bank', a: upiNet }
  ];
  const printView = () => {
    const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print');
    w.document.write(`<!doctype html><title>Daily closing · ${fd(d)}</title><style>body{font:14px/1.45 system-ui;padding:24px}h1{font-size:20px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:6px 8px;text-align:left}td.r,th.r{text-align:right}h1,p{margin:0 0 8px}.tot td{font-weight:800}</style><h1>Ganesh Bhandar · Daily closing</h1><p>${fd(d)}</p><table><thead><tr><th>Line</th><th class="r">Amount</th></tr></thead><tbody>${lines.map((l, i) => `<tr class="${i >= lines.length - 2 ? 'tot' : ''}"><td>${l.k}</td><td class="r">${rs(l.a)}</td></tr>`).join('')}</tbody></table>`);
    w.document.close(); w.focus(); w.print();
  };
  v.append(
    h('div', { class: 'tools noprint' }, h('input', { class: 'inp sm', type: 'date', value: d, id: 'cd', 'aria-label': 'Date', onchange: e => location.hash = '#/closing?d=' + e.target.value }),
      h('button', { class: 'btn sm', type: 'button', onclick: printView }, 'Print / PDF'),
      h('button', { class: 'btn sm o', type: 'button', onclick: () => exportCsv('closing-' + d, [{ k: 'k', label: 'Line' }, { k: 'a', label: 'Amount' }], lines) }, 'Download CSV'),
      h('a', { class: 'btn sm ghost', href: '#/night?d=' + d }, 'Night summary')),
    h('div', { class: 'cards' }, kpi('Cash in hand', rs(cashNet), 'bills + COD − cash out', 'good'), kpi('UPI / bank', rs(upiNet), 'bills + verified UPI − UPI out'), kpi('Udhaar given', rs(creditBills), 'credit bills today', creditBills ? 'warn' : ''), kpi('All bills', rs(sum(live, i => i.total)), live.length + ' bills')),
    panel('Cash vs UPI split · ' + fd(d), table([{ k: 'k', label: 'Line' }, { k: 'a', label: 'Amount', num: true, money: true }], lines, { name: 'daily-closing-' + d })),
    h('p', { class: 'sm mut noprint' }, 'This is a closing sheet you can print or save. Count the cash drawer and tick it against “Expected cash in hand”. Online UPI is counted only when marked verified.')
  );
} });

// ---------------- Monthly P&L ----------------
reg({ id: 'pnl', title: 'Monthly P&L', group: 'Accounts', perm: 'reports', icon: '📅', async render(v) {
  const [inv0, ex] = await Promise.all([get('invoices', { gte: { at: daysAgo(400) } }), get('expenses', { gte: { at: daysAgo(400) } })]);
  const live = inv0.filter(i => i.status !== 'cancelled');
  const keys = []; const now = today().slice(0, 7); let [y, m] = now.split('-').map(Number);
  for (let i = 0; i < 12; i++) { const mm = m - i, yy = y + Math.floor((mm - 1) / 12); const mo = ((mm - 1) % 12 + 12) % 12 + 1; keys.unshift(yy + '-' + String(mo).padStart(2, '0')); }
  const sales = {}, cost = {}, bills = {}, exp = {}; keys.forEach(k => { sales[k] = cost[k] = bills[k] = exp[k] = 0; });
  live.forEach(i => { const k = GBDB.istDate(new Date(i.at)).slice(0, 7); if (k in sales) { sales[k] += Number(i.total); cost[k] += Number(i.cost_total || 0); bills[k]++; } });
  ex.forEach(e => { const k = String(e.at || '').slice(0, 7); if (k in exp) exp[k] += Number(e.amount); });
  const rows = keys.map(k => ({ k, n: bills[k], sales: r2(sales[k]), cost: r2(cost[k]), gp: r2(sales[k] - cost[k]), exp: r2(exp[k]), net: r2(sales[k] - cost[k] - exp[k]) }));
  v.append(
    h('div', { class: 'tools' }, h('button', { class: 'btn sm o', type: 'button', onclick: () => exportCsv('monthly-pnl', [{ k: 'k', label: 'Month' }, { k: 'n', label: 'Bills' }, { k: 'sales', label: 'Sales' }, { k: 'cost', label: 'Cost of goods' }, { k: 'gp', label: 'Gross profit' }, { k: 'exp', label: 'Expenses' }, { k: 'net', label: 'Net profit' }], rows) }, 'Download CSV'),
      h('a', { class: 'btn sm ghost', href: '#/reports?r=profit' }, 'Open date-range P&L')),
    panel('Last 12 months', bars(rows, r => r.k.slice(2), r => r.net < 0 ? 0 : r.net), h('p', { class: 'sm mut' }, 'Bars show net profit (sales − cost − expenses).')),
    table([{ k: 'k', label: 'Month' }, { k: 'n', label: 'Bills', num: true }, { k: 'sales', label: 'Sales', num: true, money: true }, { k: 'cost', label: 'Cost of goods', num: true, money: true },
      { k: 'gp', label: 'Gross profit', num: true, money: true }, { k: 'exp', label: 'Expenses', num: true, money: true },
      { k: 'net', label: 'Net profit', num: true, money: true, render: r => h('b', { class: r.net >= 0 ? 'pill ok' : 'pill bad' }, rs(r.net)) }],
      rows, { name: 'monthly-pnl', foot: { sales: rows.reduce((s, r) => s + r.sales, 0), cost: rows.reduce((s, r) => s + r.cost, 0), gp: rows.reduce((s, r) => s + r.gp, 0), exp: rows.reduce((s, r) => s + r.exp, 0), net: rows.reduce((s, r) => s + r.net, 0) } })
  );
} });

// ---------------- Supplier payment dues ----------------
reg({ id: 'supdues', title: 'Supplier dues', group: 'Accounts', perm: 'purchases', icon: '🏦', async render(v) {
  const [sup, pos, pays] = await Promise.all([get('suppliers'), get('purchase_orders'), can('payments') ? get('payments') : []]);
  const rows = sup.map(s => {
    const mine = pos.filter(p => p.supplier_id === s.id && p.status !== 'cancelled');
    const open = mine.reduce((n, p) => n + Number(p.total || 0) - Number(p.paid || 0), 0);
    const paidPay = pays.filter(p => p.party_type === 'supplier' && (p.party_id === s.id || p.party_name === s.name) && p.direction === 'out').reduce((n, p) => n + Number(p.amount), 0);
    const due = r2(Number(s.opening_balance || 0) + open);
    return { s, name: s.name, phone: s.phone || '', pos: mine.length, open: r2(open), opening: r2(s.opening_balance || 0), paid: r2(paidPay), due };
  }).sort((a, b) => b.due - a.due);
  const owing = rows.filter(r => r.due > 0.009);
  async function pay(r) {
    const f = form([{ k: 'amount', label: 'Amount you paid', type: 'number', req: true }, { k: 'mode', label: 'Mode', type: 'select', opts: [['cash', 'Cash'], ['upi', 'UPI'], ['bank', 'Bank'], ['cheque', 'Cheque']] }, { k: 'ref', label: 'Reference / UTR', max: 60 }, { k: 'note', label: 'Note', max: 200 }], { mode: 'upi' });
    if (!await dialog('Record payment to ' + r.name, [h('p', null, 'Currently due ' + rs(r.due)), f, h('p', { class: 'sm mut' }, 'This is recorded as a supplier payment. It does not auto-send any message.')], [['Cancel', 'ghost', null], ['Save', '', async () => {
      const x = f.read(); const amt = Number(x.amount); if (!(amt > 0)) throw new Error('Enter a payment amount');
      await S.db.insert('payments', { direction: 'out', party_type: 'supplier', party_id: r.s.id, party_name: r.name, amount: r2(amt), mode: x.mode, ref: x.ref || '', note: x.note || '', at: today() });
      const unpaid = pos.filter(p => p.supplier_id === r.s.id && p.status !== 'cancelled' && Number(p.total) - Number(p.paid) > 0.009).sort((a, b) => String(a.at).localeCompare(String(b.at)));
      let left = amt;
      for (const p of unpaid) { if (left <= 0) break; const need = r2(Number(p.total) - Number(p.paid)); const add = Math.min(need, left); await S.db.update('purchase_orders', p.id, { paid: r2(Number(p.paid) + add) }); left = r2(left - add); }
      toast('Payment saved');
    }]])) return;
    location.hash = '#/supdues?r=' + Date.now();
  }
  v.append(
    h('div', { class: 'cards' }, kpi('Suppliers', rows.length), kpi('With dues', owing.length, '', owing.length ? 'warn' : ''), kpi('Total due', rs(owing.reduce((s, r) => s + r.due, 0)), 'opening + unpaid purchase orders', 'warn')),
    h('div', { class: 'tools' }, h('button', { class: 'btn sm o', type: 'button', onclick: () => exportCsv('supplier-dues', [{ k: 'name', label: 'Supplier' }, { k: 'phone', label: 'Phone' }, { k: 'opening', label: 'Opening' }, { k: 'open', label: 'Open POs' }, { k: 'due', label: 'Due' }], rows) }, 'Download CSV')),
    table([{ k: 'name', label: 'Supplier' }, { k: 'phone', label: 'Phone' }, { k: 'pos', label: 'POs', num: true }, { k: 'opening', label: 'Opening', num: true, money: true }, { k: 'open', label: 'Unpaid POs', num: true, money: true },
      { k: 'due', label: 'Due', num: true, money: true, render: r => r.due > 0.009 ? h('b', { class: 'pill warn' }, rs(r.due)) : '—' },
      { k: 'act', label: '', noexport: true, render: r => can('payments') && r.due > 0.009 ? h('button', { class: 'btn sm', type: 'button', onclick: e => { e.stopPropagation(); pay(r); } }, 'Record payment') : null }],
      rows, { name: 'supplier-dues', empty: 'No suppliers yet.' })
  );
} });

// ---------------- Bulk price update ----------------
reg({ id: 'bulkprice', title: 'Bulk prices', group: 'Stock', perm: 'inventory', icon: '🏷️', async render(v) {
  const items = (await get('items')).filter(i => i.active !== false).sort((a, b) => a.name.localeCompare(b.name));
  const cats = Array.from(new Set(items.map(i => i.cat).filter(Boolean))).sort();
  const catS = h('select', { class: 'inp sm', 'aria-label': 'Category' }, [h('option', { value: '' }, 'All categories')].concat(cats.map(c => h('option', { value: c }, c))));
  const q = h('input', { class: 'inp sm', type: 'search', placeholder: 'Filter by name or SKU', 'aria-label': 'Filter' });
  const kind = h('select', { class: 'inp sm', 'aria-label': 'Change' }, [['price', 'Selling price'], ['mrp', 'MRP'], ['purchase_price', 'Purchase price']].map(([k, l]) => h('option', { value: k }, l)));
  const how = h('select', { class: 'inp sm', 'aria-label': 'How' }, [['pct', 'Change by %'], ['add', 'Add / subtract ₹'], ['set', 'Set to ₹']].map(([k, l]) => h('option', { value: k }, l)));
  const amt = h('input', { class: 'inp sm', type: 'number', step: '0.01', placeholder: 'e.g. 5', 'aria-label': 'Amount' });
  const box = h('div');
  const visible = () => { const s = (q.value || '').toLowerCase(), c = catS.value; return items.filter(i => (!c || i.cat === c) && (!s || (i.name + ' ' + i.sku + ' ' + (i.barcode || '')).toLowerCase().includes(s))); };
  const preview = i => { const n = Number(amt.value), k = kind.value, cur = Number(i[k] || 0); if (!Number.isFinite(n) || amt.value === '') return cur;
    if (how.value === 'pct') return r2(Math.max(0, cur * (1 + n / 100))); if (how.value === 'add') return r2(Math.max(0, cur + n)); return r2(Math.max(0, n)); };
  function draw() {
    const rows = visible().slice(0, 400);
    box.replaceChildren(table([{ k: 'name', label: 'Item' }, { k: 'sku', label: 'SKU' }, { k: 'cat', label: 'Category' },
      { k: 'price', label: 'Price', num: true, money: true, v: i => Number(i.price) }, { k: 'mrp', label: 'MRP', num: true, money: true, v: i => Number(i.mrp) }, { k: 'purchase_price', label: 'Cost', num: true, money: true, v: i => Number(i.purchase_price) },
      { k: 'new', label: 'New value', num: true, money: true, v: i => preview(i), render: i => { const n = preview(i), cur = Number(i[kind.value] || 0); return n === cur ? rs(n) : h('b', { class: 'pill ' + (n > cur ? 'warn' : 'ok') }, rs(n)); } }],
      rows, { name: 'bulk-prices', empty: 'No items match.' }));
  }
  [catS, q, kind, how, amt].forEach(el => el.addEventListener('input', draw));
  v.append(
    h('p', { class: 'sm mut' }, 'Change many selling prices, MRPs or purchase prices at once. Price history is saved automatically. Check the preview, then apply.'),
    h('div', { class: 'tools' }, catS, q, kind, how, amt, h('button', { class: 'btn', type: 'button', onclick: async () => {
      const rows = visible(); if (!rows.length) return toast('No items to update');
      if (!await GB.confirmDlg('Apply price change?', `This will update ${rows.length} item(s). You can see the previous prices later in Price history.`)) return;
      let n = 0; for (const i of rows) { const next = preview(i); if (next === Number(i[kind.value] || 0)) continue; const patch = { [kind.value]: next }; try { await S.db.update('items', i.id, patch); i[kind.value] = next; n++; } catch (e) { toast(e.message); break; } }
      toast('Updated ' + n + ' item(s)'); draw();
    } }, 'Apply to listed items')),
    box
  );
  draw();
} });

// ---------------- Price change history ----------------
reg({ id: 'prices', title: 'Price history', group: 'Stock', perm: 'inventory', icon: '📜', async render(v) {
  let rows = [];
  try { rows = await get('price_history', { order: 'at', desc: true, limit: 2000 }); }
  catch (e) { toast('Price history starts after this update is applied. New price changes will appear here.'); }
  v.append(
    h('p', { class: 'sm mut' }, 'Every change to selling price, MRP or purchase price is listed here. Nothing is deleted.'),
    table([{ k: 'at', label: 'When', v: r => fdt(r.at) }, { k: 'name', label: 'Item' }, { k: 'sku', label: 'SKU' },
      { k: 'old_price', label: 'Old price', num: true, money: true, v: r => r.old_price }, { k: 'new_price', label: 'New price', num: true, money: true, v: r => r.new_price },
      { k: 'old_cost', label: 'Old cost', num: true, money: true, v: r => r.old_cost }, { k: 'new_cost', label: 'New cost', num: true, money: true, v: r => r.new_cost },
      { k: 'old_mrp', label: 'Old MRP', num: true, money: true, v: r => r.old_mrp }, { k: 'new_mrp', label: 'New MRP', num: true, money: true, v: r => r.new_mrp }],
      rows, { name: 'price-history', empty: 'No price changes recorded yet.' })
  );
} });

// ---------------- Printable barcode / price labels ----------------
function code128Svg(text) {
  const enc = String(text || '').slice(0, 22).replace(/[^\x20-\x7E]/g, '');
  if (!enc) return '';
  const codes = [1680, 2110, 2940, 1130, 1700, 2690, 1190, 1880, 2870, 230, 320, 530, 1400, 1850, 2840, 2180, 3050, 218, 305, 350, 1070, 1358, 1526, 1260, 1890, 2268, 1470, 2240, 2618, 434, 566, 623, 812, 1064, 1172, 884, 1190, 1298, 542, 1364, 630, 851, 1079, 1261, 1379, 1491, 1853, 1876, 2246, 2272, 2366, 2471, 2615, 2650, 390, 450, 750, 405, 630, 810, 360, 600, 720, 330, 546, 594, 210, 315, 462, 390, 455, 585, 408, 476, 560, 385, 455, 532, 490, 273, 325, 390, 205, 325, 390];
  // Use a compact Code 128-B encoder
  const B = { ' ': 0 }; for (let i = 33; i < 127; i++) B[String.fromCharCode(i)] = i - 32;
  const pats = '11011001100111101100110011101100011001110110001100111011011001001111011011001100101101100110011101101100011100110110011110011011001111001101101110011011011100110110010011101101100100111011011001110010011011100100110111100110011101100100111011001110010011101100111001001110110010011100110111100110011100110110011110010011011100110010011110011011001000111011011000100111011011001100010011101101100011100100110111100011001110110001001110011011110001001110011011000111001001101111000110011100110110001110010011011110001100100111011100011011011000100011101101100010001110110110001100010011101101100011100010011011100011000111001101100011100010011011100011000100111011100011011000100011100110110001000111001101100011000100111001101100011100010011001110110001000111001101100011100010011001110110001100010011100110111'.match(/.{1,11}/g);
  // Safer: built patterns for start B, data, checksum, stop using standard 11-bit patterns array
  const PAT = ['11011001100','11001101100','11001100110','10010011000','10010001100','10001001100','10011001000','10011000100','10001100100','11001001000','11001000100','11000100100','10110011100','10011011100','10011001110','10111001100','10011101100','10011100110','11001110010','11001011100','11001001110','11011100100','11001110100','11101101110','11101001100','11100101100','11100100110','11101100100','11100110100','11100110010','11011011000','11011000110','11000110110','10100011000','10001011000','10001000110','10110001000','10001101000','10001100010','11010001000','11000101000','11000100010','10110111000','10110001110','10001101110','10111011000','10111000110','10001110110','11101110110','11010001110','11000101110','11011101000','11011100010','11011101110','11101011000','11101000110','11100010110','11101101000','11101100010','11100011010','11101111010','11001000010','11110001010','10100110000','10100001100','10010110000','10010000110','10000101100','10000100110','10110010000','10110000100','10011010000','10011000010','10000110100','10000110010','11000010010','11001010000','11110111010','11000010100','10001111010','10100111100','10010111100','10010011110','10111100100','10011110100','10011110010','11110100100','11110010100','11110010010','11011011110','11011110110','11110110110','10101111000','10100011110','10001011110','10111101000','10111100010','11110101000','11110100010','10111011110','10111101110','11101011110','11110101110','11010000100','11010010000','11010011100','1100011101011'];
  const data = [];
  let sum = 104; // start B
  for (let i = 0; i < enc.length; i++) { const ch = enc[i]; const val = (ch === ' ') ? 0 : (ch.charCodeAt(0) - 32); if (val < 0 || val > 94) continue; data.push(val); sum += val * data.length; }
  const seq = [104].concat(data).concat([sum % 103, 106]);
  let bits = seq.map(v => PAT[v] || '').join('');
  let x = 0, xml = ''; const w = 2, hgt = 48;
  for (let i = 0; i < bits.length; i++) { if (bits[i] === '1') { const n = bits.slice(i).match(/^1+/)[0].length; xml += `<rect x="${x}" y="0" width="${n * w}" height="${hgt}"/>`; x += n * w; i += n - 1; } else x += w; }
  const width = x + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${hgt + 16}" viewBox="0 0 ${width} ${hgt + 16}" class="bc"><g fill="#111">${xml}</g><text x="${width / 2}" y="${hgt + 13}" text-anchor="middle" font-size="11" font-family="ui-monospace,monospace">${enc.replace(/[&<>]/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[s]))}</text></svg>`;
}
reg({ id: 'labels', title: 'Price labels', group: 'Stock', perm: 'inventory', icon: '🧾', async render(v) {
  const items = (await get('items')).filter(i => i.active !== false).sort((a, b) => a.name.localeCompare(b.name));
  const q = h('input', { class: 'inp sm', type: 'search', placeholder: 'Search items to add', 'aria-label': 'Search items' });
  const picked = [], sheet = h('div', { class: 'label-sheet', id: 'labelSheet' }), list = h('div');
  const add = i => { if (picked.find(x => x.id === i.id)) return; picked.push(i); draw(); };
  const scanBtn = h('button', { class: 'btn sm o', type: 'button', onclick: async () => { const code = await GB.scanBarcode(); if (!code) return; const i = items.find(x => x.barcode === code || x.sku === code); if (!i) return toast('No item for ' + code); add(i); } }, 'Scan barcode');
  function draw() {
    list.replaceChildren(picked.length ? picked.map((i, n) => h('div', { class: 'row' }, h('b', null, i.name), h('span', { class: 'sm mut' }, i.sku), h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { picked.splice(n, 1); draw(); } }, 'Remove'))) : h('p', { class: 'mut' }, 'Search or scan to add items. Then print.'));
    sheet.replaceChildren(...picked.map(i => {
      const code = i.barcode || i.sku;
      const el = h('div', { class: 'plabel' });
      el.innerHTML = `<div class="pl-shop">Ganesh Bhandar</div><div class="pl-name">${(i.name || '').replace(/[&<>]/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[s]))}${i.size ? ' · ' + i.size : ''}</div>${i.mrp && Number(i.mrp) > Number(i.price) ? `<div class="pl-mrp">MRP ${rs(i.mrp)}</div>` : ''}<div class="pl-price">${rs(i.price)}</div>${code128Svg(code)}`;
      return el;
    }));
  }
  const sugg = h('div', { class: 'qgrid' });
  q.addEventListener('input', () => {
    const s = (q.value || '').toLowerCase();
    sugg.replaceChildren(...(s.length < 1 ? [] : items.filter(i => (i.name + ' ' + i.sku + ' ' + (i.barcode || '')).toLowerCase().includes(s)).slice(0, 24).map(i => h('button', { type: 'button', class: 'qbtn', onclick: () => add(i) }, h('b', null, i.name), h('span', null, rs(i.price))))));
  });
  v.append(
    h('p', { class: 'sm mut noprint' }, 'Print name, price and barcode labels on A4. Use your phone camera to scan a barcode onto the sheet, or search by name.'),
    h('div', { class: 'tools noprint' }, q, scanBtn, h('button', { class: 'btn', type: 'button', onclick: () => { if (!picked.length) return toast('Add items first'); window.print(); } }, 'Print labels'),
      h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { picked.length = 0; draw(); } }, 'Clear')),
    sugg, list, sheet
  );
  draw();
} });

// ---------------- Stock update from CSV ----------------
reg({ id: 'stockcsv', title: 'Stock from CSV', group: 'Data', perm: 'inventory', icon: '📤', async render(v) {
  const area = h('div');
  v.append(
    h('p', { class: 'sm' }, 'Update stock quantities from a Tally Stock Summary or a simple CSV. Needed columns: ', h('b', null, 'SKU'), ' (or Barcode / Item name) and ', h('b', null, 'Qty'), ' (or stock / closing). Optional: Price, MRP, Cost. This is a short path; the full Tally import is still under Tally import.'),
    h('div', { class: 'tools' }, h('input', { type: 'file', accept: '.csv,.txt', 'aria-label': 'CSV file', onchange: e => e.target.files[0] && parse(e.target.files[0]) }),
      h('a', { class: 'btn sm ghost', href: '#/tally' }, 'Full Tally import')),
    area
  );
  async function parse(file) {
    if (file.size > 2e6) return toast('File too big (max 2 MB)');
    const text = await file.text();
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return toast('The file looks empty');
    const split = row => { if (row.includes('\t')) return row.split('\t'); const out = []; let cur = '', q = false; for (let i = 0; i < row.length; i++) { const c = row[i]; if (c === '"') { if (q && row[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (c === ',' && !q) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(s => s.trim()); };
    const head = split(lines[0]).map(s => s.toLowerCase());
    const idx = (...names) => { for (const n of names) { const i = head.findIndex(h => h === n || h.includes(n)); if (i >= 0) return i; } return -1; };
    const iSku = idx('sku', 'stock item', 'item name', 'name', 'particulars'), iBar = idx('barcode', 'ean'), iQty = idx('qty', 'quantity', 'closing', 'stock'), iPrice = idx('price', 'rate', 'selling'), iMrp = idx('mrp'), iCost = idx('cost', 'purchase');
    if (iSku < 0 && iBar < 0) return toast('Need a SKU, barcode or item name column');
    if (iQty < 0) return toast('Need a quantity / stock column');
    const items = await get('items');
    const bySku = new Map(items.map(i => [String(i.sku).toLowerCase(), i]));
    const byBar = new Map(items.filter(i => i.barcode).map(i => [String(i.barcode), i]));
    const byName = new Map(items.map(i => [String(i.name).toLowerCase(), i]));
    const rows = [];
    for (const line of lines.slice(1)) {
      const c = split(line); if (c.every(x => !x)) continue;
      const sku = iSku >= 0 ? c[iSku] : '', bar = iBar >= 0 ? c[iBar] : '', qty = Number(String(c[iQty] || '').replace(/,/g, ''));
      const it = (sku && bySku.get(sku.toLowerCase())) || (bar && byBar.get(bar)) || (sku && byName.get(sku.toLowerCase()));
      rows.push({ sku, bar, qty, price: iPrice >= 0 ? Number(c[iPrice]) : null, mrp: iMrp >= 0 ? Number(c[iMrp]) : null, cost: iCost >= 0 ? Number(c[iCost]) : null, it, name: it ? it.name : sku || bar, old: it ? Number(it.stock_qty) : null });
    }
    const ok = rows.filter(r => r.it && Number.isFinite(r.qty));
    area.replaceChildren(
      h('div', { class: 'cards' }, kpi('Rows', rows.length), kpi('Will update', ok.length, '', 'good'), kpi('No match', rows.length - ok.length, '', rows.length - ok.length ? 'warn' : '')),
      h('div', { class: 'tools' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
        if (!ok.length) return toast('Nothing to update');
        if (!await GB.confirmDlg('Update stock?', `This will set stock for ${ok.length} item(s) from the file.`)) return;
        let n = 0; for (const r of ok) { const patch = { stock_qty: r.qty, track_stock: true }; if (Number.isFinite(r.price) && r.price >= 0) patch.price = r2(r.price); if (Number.isFinite(r.mrp) && r.mrp >= 0) patch.mrp = r2(r.mrp); if (Number.isFinite(r.cost) && r.cost >= 0) patch.purchase_price = r2(r.cost);
          try { await S.db.update('items', r.it.id, patch); n++; } catch (e) { toast(e.message); break; } }
        toast('Updated ' + n + ' item(s)');
      } }, 'Apply stock update')),
      table([{ k: 'name', label: 'Item' }, { k: 'sku', label: 'SKU / name in file' }, { k: 'old', label: 'Current stock', num: true, render: r => r.it ? num(r.old) : pill('Not found', 'bad') }, { k: 'qty', label: 'New stock', num: true }], rows, { name: 'stock-csv-preview', limit: 400 })
    );
  }
} });

// ---------------- App PIN lock page ----------------
const PIN_KEY = 'gbadm_app_pin';
const pinHash = async (pin, salt) => { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200000 }, k, 256); return btoa(String.fromCharCode(...new Uint8Array(b))); };
const pinGet = () => { try { return JSON.parse(localStorage.getItem(PIN_KEY) || 'null'); } catch (e) { return null; } };
reg({ id: 'applock', title: 'App lock', group: 'Admin', perm: null, icon: '🔢', async render(v) {
  const cur = pinGet(), box = h('div');
  const pinInp = (id, label) => { const i = h('input', { class: 'inp', type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 8, id, autocomplete: 'off' }); return [h('label', { class: 'f', for: id }, label), i, i]; };
  function draw() {
    const now = pinGet();
    const mins = h('select', { class: 'inp sm', 'aria-label': 'Lock after' }, [['0', 'As soon as you leave'], ['1', 'After 1 minute'], ['2', 'After 2 minutes'], ['5', 'After 5 minutes']].map(([k, l]) => h('option', { value: k, selected: String((now && now.wait) || 0) === k }, l)));
    mins.onchange = () => { const p = pinGet(); if (!p) return; p.wait = Number(mins.value); localStorage.setItem(PIN_KEY, JSON.stringify(p)); toast('Lock timing saved'); };
    if (!now) {
      const a = pinInp('np1', 'New 4–8 digit PIN'), b = pinInp('np2', 'Type it again');
      box.replaceChildren(panel('Set a PIN for this device', h('p', { class: 'sm' }, 'The PIN stays on this phone or computer only. After you set it, the back office will ask for it when you come back. It does not replace your sign-in e-mail and password.'),
        a[0], a[1], b[0], b[1], h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
          const x = a[2].value, y = b[2].value; if (!/^\d{4,8}$/.test(x)) return toast('Use 4 to 8 digits'); if (x !== y) return toast('The two PINs do not match');
          const salt = crypto.getRandomValues(new Uint8Array(16)); localStorage.setItem(PIN_KEY, JSON.stringify({ salt: btoa(String.fromCharCode(...salt)), hash: await pinHash(x, salt), wait: 0 })); toast('PIN saved'); draw();
        } }, 'Save PIN'))));
    } else {
      const old = pinInp('op', 'Current PIN'), n1 = pinInp('cp1', 'New PIN'), n2 = pinInp('cp2', 'New PIN again');
      box.replaceChildren(panel('App lock is on', h('p', { class: 'sm' }, 'This device will ask for your PIN when you return to the app.'),
        h('label', { class: 'f' }, 'Lock when you leave'), mins,
        old[0], old[1], n1[0], n1[1], n2[0], n2[1],
        h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: async () => {
          const salt = Uint8Array.from(atob(now.salt), c => c.charCodeAt(0)); if (await pinHash(old[2].value, salt) !== now.hash) return toast('Current PIN is wrong');
          if (!/^\d{4,8}$/.test(n1[2].value) || n1[2].value !== n2[2].value) return toast('Type a new 4–8 digit PIN twice');
          const ns = crypto.getRandomValues(new Uint8Array(16)); localStorage.setItem(PIN_KEY, JSON.stringify({ salt: btoa(String.fromCharCode(...ns)), hash: await pinHash(n1[2].value, ns), wait: Number(mins.value) })); toast('PIN changed'); draw();
        } }, 'Change PIN'), h('button', { class: 'btn red', type: 'button', onclick: async () => {
          const salt = Uint8Array.from(atob(now.salt), c => c.charCodeAt(0)); if (await pinHash(old[2].value, salt) !== now.hash) return toast('Current PIN is wrong');
          if (!await GB.confirmDlg('Turn off the PIN lock?', 'Anyone with this signed-in device will be able to open the back office.')) return;
          localStorage.removeItem(PIN_KEY); toast('PIN lock is off'); draw();
        } }, 'Turn off'))));
    }
  }
  v.append(box); draw();
} });

// ---------------- Barcode scan (camera) for stock ----------------
GB.scanBarcode = function () {
  return new Promise(resolve => {
    const done = v => { try { dlg.close(); } catch (e) {} resolve(v || ''); };
    const manual = h('input', { class: 'inp', inputmode: 'numeric', placeholder: 'Or type the barcode / SKU', maxlength: 40, 'aria-label': 'Barcode' });
    const video = h('video', { class: 'scan-video', autoplay: true, playsinline: true, muted: true });
    const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true });
    let stream = null, timer = null, detector = (window.BarcodeDetector ? new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code'] }) : null);
    const stop = () => { if (timer) cancelAnimationFrame(timer); timer = null; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
    const loop = async () => { if (!detector || !video.srcObject) return; try { const codes = await detector.detect(video); if (codes && codes[0] && codes[0].rawValue) { stop(); done(codes[0].rawValue); return; } } catch (e) {} timer = requestAnimationFrame(loop); };
    file.onchange = async () => { const f = file.files && file.files[0]; if (!f) return; if (!detector) { toast('Type the barcode — this phone cannot read it from a photo.'); return; } const img = new Image(); img.onload = async () => { try { const codes = await detector.detect(img); done((codes && codes[0] && codes[0].rawValue) || ''); } catch (e) { done(''); } }; img.src = URL.createObjectURL(f); };
    const dlg = $('#dlg');
    dialog('Scan a barcode', [video, h('p', { class: 'sm mut' }, 'Point the camera at the barcode. You can also pick a photo or type the number.'),
      h('div', { class: 'row' }, h('button', { class: 'btn sm o', type: 'button', onclick: () => file.click() }, 'Pick a photo'), manual,
        h('button', { class: 'btn sm', type: 'button', onclick: () => { stop(); done(manual.value.trim()); } }, 'Use typed code'))],
      [['Cancel', 'ghost', () => { stop(); done(''); }]]).finally(stop);
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        video.srcObject = stream; await video.play(); if (detector) loop(); else toast('Type the barcode, or pick a photo, if the live camera reader is not available.');
      } catch (e) { toast('Camera not available. Type the barcode or pick a photo.'); }
    })();
  });
};
GB.scanStock = async function () {
  const code = await GB.scanBarcode(); if (!code) return;
  const items = await get('items'); const it = items.find(i => i.barcode === code || i.sku === code);
  if (!it) return toast('No item matches ' + code);
  const f = form([{ k: 'stock_qty', label: 'Stock quantity', type: 'number', req: true }, { k: 'price', label: 'Selling price', type: 'number' }, { k: 'note', label: 'Note', max: 120 }], { stock_qty: it.stock_qty, price: it.price, note: it.note });
  if (await dialog('Stock · ' + it.name, [h('p', { class: 'sm mut' }, `SKU ${it.sku}${it.barcode ? ' · barcode ' + it.barcode : ''}`), f], [['Cancel', 'ghost', null], ['Save', '', async () => { const x = f.read(); await S.db.update('items', it.id, { stock_qty: Number(x.stock_qty), price: Number(x.price), track_stock: true }); toast('Stock saved'); }]])) {
    if (location.hash.startsWith('#/inventory')) location.hash = '#/inventory?r=' + Date.now();
  }
};

// ---------------- Live order sync + offline cache (app-wide) ----------------
const ORD_CACHE = 'gbadm_orders_today';
GB.cacheTodayOrders = function (orders) {
  try { const td = today(); const slice = (orders || []).filter(o => GBDB.istDate(new Date(o.created_at)) === td || ['placed', 'confirmed', 'packed', 'out_for_delivery'].includes(o.status)); localStorage.setItem(ORD_CACHE, JSON.stringify({ at: Date.now(), orders: slice })); } catch (e) {}
};
GB.readCachedOrders = function () { try { const c = JSON.parse(localStorage.getItem(ORD_CACHE) || 'null'); return c && Array.isArray(c.orders) ? c : null; } catch (e) { return null; } };
function startLiveOrders() {
  if (!S.db || S.db.mode !== 'cloud' || !S.db.sb || startLiveOrders.started) return;
  startLiveOrders.started = true;
  let known = null;
  const onChange = async () => {
    try {
      const orders = await S.db.list('orders', { order: 'created_at', desc: true, limit: 200 });
      GB.cacheTodayOrders(orders);
      const placed = orders.filter(o => o.status === 'placed').map(o => o.order_no);
      if (known && placed.some(n => !known.has(n))) {
        if (localStorage.getItem('gb_ord_sound') === '1' && GB.beepLive) GB.beepLive();
        toast('🔔 New online order!'); document.title = '🔔 New order · Ganesh Bhandar';
        if (navigator.vibrate) try { navigator.vibrate([200, 100, 200]); } catch (e) {}
      }
      known = new Set(placed);
      GB.updateOrderBadge && GB.updateOrderBadge(orders);
      dispatchEvent(new CustomEvent('gb-orders-live', { detail: { orders } }));
    } catch (e) {}
  };
  try {
    S.db.sb.channel('admin-orders-live').on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => { onChange(); }).subscribe();
    onChange();
  } catch (e) {}
}
GB.updateOrderBadge = function (orders) {
  const n = (orders || []).filter(o => o.status === 'placed' || o.status === 'confirmed').length;
  const a = document.querySelector('#nav a[data-id="orders"]');
  if (!a) return;
  let b = a.querySelector('.obadge');
  if (!b) { b = document.createElement('span'); b.className = 'obadge'; a.append(b); }
  b.textContent = n ? String(n) : '';
};
GB.beepLive = function () { try { const Ctx = window.AudioContext || window.webkitAudioContext; GB._ac = GB._ac || new Ctx(); const t = GB._ac.currentTime; [0, 0.25, 0.5].forEach((d, i) => { const o = GB._ac.createOscillator(), g = GB._ac.createGain(); o.frequency.value = [880, 1175, 1568][i]; o.type = 'sine'; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.4, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.22); o.connect(g).connect(GB._ac.destination); o.start(t + d); o.stop(t + d + 0.25); }); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {} };

// ---------------- Keyboard shortcuts (PC) ----------------
function startShortcuts() {
  if (startShortcuts.started) return; startShortcuts.started = true;
  let g = false;
  const go = id => { location.hash = '#/' + id; };
  const typing = el => el && (el.matches('input, textarea, select, [contenteditable="true"]') || el.closest('dialog'));
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { const d = $('#dlg'); if (d && d.open) d.close(); const side = $('#side'); if (side) side.classList.remove('open'); g = false; return; }
    if (typing(e.target)) return;
    if (e.key === '/' || (e.key === 'k' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); const s = $('#gsearch'); if (s) s.focus(); return; }
    if (e.key === '?') { e.preventDefault(); help(); return; }
    if (e.key === 'g') { g = true; setTimeout(() => { g = false; }, 800); return; }
    if (!g) return;
    g = false;
    const map = { d: 'dash', o: 'orders', i: 'inventory', c: 'customers', b: 'bills', p: 'pos', r: 'reports', n: 'night', s: 'closing', e: 'expiry', l: 'labels', f: 'find' };
    if (map[e.key]) { e.preventDefault(); go(map[e.key]); }
  });
  function help() {
    dialog('Keyboard shortcuts', [h('p', { class: 'sm mut' }, 'These work on a PC when you are not typing in a box.'),
      h('ul', { class: 'plain khelp' },
        ['/ or Ctrl+K — search', 'g then d — Dashboard', 'g then o — Online orders', 'g then i — Inventory', 'g then c — Customers', 'g then b — Bills', 'g then p — POS counter', 'g then r — Reports', 'g then n — Night summary', 'g then s — Daily closing', 'g then e — Expiry dates', 'g then l — Price labels', 'Escape — close a dialog or the menu', '? — this list'].map(t => h('li', null, t)))], [['Close', 'ghost', null]]);
  }
}

// ---------------- Richer search with filters ----------------
function startSearchFilters() {
  const s = $('#gsearch'); if (!s || s.dataset.plus) return; s.dataset.plus = '1';
  s.placeholder = 'Search items, customers, bills, orders…';
  s.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); richSearch(s.value); } });
}
async function richSearch(q) {
  q = (q || '').trim(); if (!q) return;
  const needle = q.toLowerCase().slice(0, 40);
  const res = [];
  const add = (group, title, href, extra) => res.push({ group, title, href, extra });
  const tryT = async (perm, fn) => { if (!can(perm)) return; try { await fn(); } catch (e) {} };
  await Promise.all([
    tryT('inventory', async () => { (await S.db.list('items')).forEach(i => { if ((i.name + ' ' + (i.name_hi || '') + ' ' + i.sku + ' ' + (i.barcode || '') + ' ' + (i.cat || '')).toLowerCase().includes(needle)) add('Items', i.name, '#/inventory?f=' + encodeURIComponent(i.sku), (i.sku || '') + ' · ' + rs(i.price)); }); }),
    tryT('crm', async () => { (await S.db.list('customers')).forEach(c => { if ((c.name + ' ' + (c.phone || '') + ' ' + (c.email || '')).toLowerCase().includes(needle)) add('Customers', c.name, '#/customers?id=' + c.id, c.phone || ''); }); }),
    tryT('sales', async () => { (await S.db.list('invoices')).forEach(i => { if ((i.inv_no + ' ' + (i.customer_name || '') + ' ' + (i.customer_phone || '')).toLowerCase().includes(needle)) add('Bills', i.inv_no + ' · ' + (i.customer_name || ''), '#/bills', rs(i.total)); }); }),
    tryT('orders', async () => { (await S.db.list('orders', { order: 'created_at', desc: true, limit: 500 })).forEach(o => { if ((o.order_no + ' ' + (o.name || '') + ' ' + (o.phone || '') + ' ' + ((o.address || {}).area || '')).toLowerCase().includes(needle)) add('Orders', o.order_no + ' · ' + o.name, '#/orders', o.status); }); }),
    tryT('purchases', async () => { (await S.db.list('suppliers')).forEach(s => { if ((s.name + ' ' + (s.phone || '')).toLowerCase().includes(needle)) add('Suppliers', s.name, '#/supdues', s.phone || ''); }); })
  ]);
  const groups = ['Items', 'Customers', 'Bills', 'Orders', 'Suppliers'];
  const body = groups.map(g => { const rows = res.filter(r => r.group === g).slice(0, 10); if (!rows.length) return null;
    return h('div', { class: 'panel' }, h('h2', null, g + ' · ' + rows.length), h('ul', { class: 'plain' }, rows.map(r => h('li', null, h('a', { href: r.href, onclick: () => { const d = $('#dlg'); if (d) d.close(); } }, r.title), r.extra ? h('span', { class: 'sm mut' }, '  ' + r.extra) : null)))); });
  dialog('Search: ' + q, body.filter(Boolean).length ? body : [h('p', null, 'Nothing found in items, customers, bills, orders or suppliers.')], [['Close', 'ghost', null]]);
}
reg({ id: 'find', title: 'Search', group: 'Overview', perm: null, icon: '🔎', async render(v) {
  const inp = h('input', { class: 'inp', type: 'search', placeholder: 'Name, SKU, barcode, phone, bill or order number', maxlength: 40, 'aria-label': 'Search' });
  const go = h('button', { class: 'btn', type: 'button', onclick: () => richSearch(inp.value) }, 'Search');
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); richSearch(inp.value); } });
  v.append(panel('Search across the shop', h('p', { class: 'sm mut' }, 'Looks in items (including Hindi names), customers, bills, online orders and suppliers. You can also use the search box at the top, or press / on a PC.'), h('div', { class: 'row' }, inp, go)));
  setTimeout(() => inp.focus(), 50);
} });

// ---------------- PIN lock overlay ----------------
function startPinLock() {
  if (startPinLock.started) return; startPinLock.started = true;
  let hiddenAt = 0;
  const shouldLock = () => { const p = pinGet(); if (!p) return false; const wait = Number(p.wait || 0) * 60000; return !hiddenAt || (Date.now() - hiddenAt) >= wait; };
  const show = async () => {
    const p = pinGet(); if (!p || document.getElementById('pinlock')) return;
    const layer = h('div', { id: 'pinlock', class: 'pinlock', role: 'dialog', 'aria-label': 'Enter PIN' });
    const dots = h('div', { class: 'pin-dots' }); const msg = h('p', { class: 'sm', id: 'pinMsg' }, 'Enter your back office PIN');
    let buf = '', fails = 0, until = 0;
    const paint = () => { dots.replaceChildren(...[0, 1, 2, 3].map(i => h('span', { class: buf.length > i ? 'on' : '' }))); };
    const tryUnlock = async () => {
      if (Date.now() < until) { msg.textContent = 'Too many tries. Wait a minute.'; return; }
      const salt = Uint8Array.from(atob(p.salt), c => c.charCodeAt(0));
      if (await pinHash(buf, salt) === p.hash) { layer.remove(); buf = ''; return; }
      buf = ''; paint(); fails++; msg.textContent = 'Wrong PIN'; if (fails >= 5) { until = Date.now() + 60000; fails = 0; msg.textContent = 'Too many tries. Wait a minute.'; }
    };
    const pad = h('div', { class: 'pin-pad' }, ...'123456789'.split('').concat(['←', '0', 'OK']).map(k => h('button', { type: 'button', class: 'btn pin-key', onclick: async () => {
      if (k === '←') { buf = buf.slice(0, -1); paint(); return; }
      if (k === 'OK') return tryUnlock();
      if (buf.length >= 8) return; buf += k; paint(); if (buf.length >= (p.len || 4) && buf.length >= 4) { /* wait for OK or auto at 4+ if hash matches later */ }
    } }, k)));
    layer.append(h('div', { class: 'pin-card' }, h('h2', null, 'Ganesh Bhandar Back Office'), msg, dots, pad, h('p', { class: 'sm mut' }, 'The PIN stays on this device. It is not sent anywhere.')));
    document.body.append(layer); paint();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (shouldLock()) show();
  });
  addEventListener('pagehide', () => { hiddenAt = Date.now(); });
}

// ---------------- Hook when the signed-in app appears ----------------
function bootPlus() {
  if (document.getElementById('app') && !document.getElementById('app').hidden) {
    startLiveOrders(); startShortcuts(); startSearchFilters(); startPinLock();
    const navTools = document.getElementById('nav');
    if (navTools && !document.getElementById('scanStockBtn')) {
      // skip — pages are in the menu already
    }
  }
}
const appEl = document.getElementById('app');
if (appEl) {
  bootPlus();
  new MutationObserver(bootPlus).observe(appEl, { attributes: true, attributeFilter: ['hidden'] });
}
})();
