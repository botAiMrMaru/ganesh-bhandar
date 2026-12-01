/* Dashboard, online orders, POS counter billing, bills + GST invoice / Bill of Supply PDF */
'use strict';
(() => {
const { h, rs, num, today, fdt, fd, toast, S, can, dialog, form, table, kpi, panel, pill, reg, get, inWords, loadLib, $ } = GB;
const daysAgo = n => GBDB.istDate(new Date(Date.now() - n * 864e5));

// ---------------- Dashboard ----------------
reg({ id: 'dash', title: 'Dashboard', group: 'Overview', perm: null, icon: '🏠', async render(v) {
  const [inv, items, batches, ledger, orders, exps] = await Promise.all([
    can('sales') ? get('invoices', { gte: { at: daysAgo(30) } }) : [], can('inventory') || can('pos') ? get('items') : [], can('inventory') ? get('batches') : [],
    can('crm') ? get('ledger') : [], can('orders') ? get('orders', { order: 'created_at', desc: true, limit: 200 }) : [], can('accounts') ? get('expenses', { gte: { at: daysAgo(30) } }) : []]);
  const live = inv.filter(i => i.status !== 'cancelled'), td = today();
  const tSales = live.filter(i => GBDB.istDate(new Date(i.at)) === td), sum = a => a.reduce((s, i) => s + Number(i.total), 0);
  const profit = live.reduce((s, i) => s + Number(i.total) - Number(i.cost_total || 0), 0) - exps.reduce((s, e) => s + Number(e.amount), 0);
  const low = items.filter(i => i.track_stock && Number(i.stock_qty) <= Number(i.reorder_level));
  const soon = batches.filter(b => b.expiry && Number(b.qty) > 0 && b.expiry <= GBDB.istDate(new Date(Date.now() + 30 * 864e5)));
  const dues = {}; ledger.forEach(l => dues[l.customer_id] = (dues[l.customer_id] || 0) + Number(l.amount));
  const dueTotal = Object.values(dues).filter(x => x > 0).reduce((a, b) => a + b, 0);
  const pending = orders.filter(o => OPEN.includes(o.status));
  const byDay = {}; for (let i = 13; i >= 0; i--) byDay[daysAgo(i)] = 0; live.forEach(i => { const d = GBDB.istDate(new Date(i.at)); if (d in byDay) byDay[d] += Number(i.total); });
  const mx = Math.max(1, ...Object.values(byDay));
  function daySummary() {
    const on = orders.filter(o => GBDB.istDate(new Date(o.created_at)) === td && o.status !== 'cancelled'), del = orders.filter(o => o.status === 'delivered' && GBDB.istDate(new Date(o.updated_at || o.created_at)) === td);
    const pay = {}; tSales.forEach(i => pay[i.payment_mode] = (pay[i.payment_mode] || 0) + Number(i.total));
    const top = {}; tSales.forEach(i => (i.items || []).forEach(l => { top[l.name] = (top[l.name] || 0) + Number(l.qty || 0); })); on.forEach(o => (o.items || []).forEach(l => { top[l.name] = (top[l.name] || 0) + Number(l.qty || 0); }));
    const best = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const lines = [`Ganesh Bhandar – ${fd(td)}`, `Counter + bills: ${tSales.length} bills, ${rs(sum(tSales))}`, `Online orders: ${on.length} (${rs(on.reduce((s, o) => s + Number(o.total), 0))}), delivered ${del.length}`,
      ...Object.entries(pay).map(([k, x]) => `${({ cash: 'Cash', upi: 'UPI', credit: 'Udhaar', card: 'Card' })[k] || k}: ${rs(x)}`), best.length ? 'Top items: ' + best.map(([n, q]) => `${n} × ${num(q)}`).join(', ') : ''].filter(Boolean);
    return panel(['Today’s summary', h('button', { class: 'btn sm o', type: 'button', onclick: () => navigator.clipboard.writeText(lines.join('\n')).then(() => toast('Summary copied'), () => toast('Could not copy')) }, 'Copy')],
      h('div', { class: 'cards' }, kpi('Bills today', tSales.length, rs(sum(tSales)), 'good'), kpi('Online today', on.length, rs(on.reduce((s, o) => s + Number(o.total), 0))), kpi('Delivered today', del.length, 'online orders'),
        ...Object.entries(pay).map(([k, x]) => kpi(({ cash: 'Cash', upi: 'UPI', credit: 'Udhaar', card: 'Card', mixed: 'Mixed' })[k] || k, rs(x), 'from bills'))),
      best.length ? h('p', { class: 'sm' }, h('b', null, 'Top items today: '), best.map(([n, q]) => `${n} × ${num(q)}`).join(' · ')) : h('p', { class: 'sm mut' }, 'No sales yet today.'));
  }
  v.append(
    S.db.mode === 'local' ? h('div', { class: 'banner' }, h('b', null, 'Local mode: '), 'data is saved only in this browser on this device. Connect the shop’s own Supabase project (see SETUP.md) for staff logins, online orders and safe cloud storage. Download a backup from “Backup & export” regularly.') : null,
    h('div', { class: 'cards' }, kpi('Today’s sales', rs(sum(tSales)), `${tSales.length} bills`, 'good'), kpi('Last 30 days', rs(sum(live)), `${live.length} bills`), kpi('Profit (30d est.)', rs(profit), 'sales − cost − expenses', profit >= 0 ? 'good' : 'bad'),
      kpi('Udhaar due', rs(dueTotal), `${Object.values(dues).filter(x => x > 0).length} customers`, dueTotal ? 'warn' : ''), kpi('Online orders open', pending.length, 'new / confirmed / packed / on the way', pending.length ? 'warn' : ''),
      kpi('Low stock', low.length, 'at or below reorder level', low.length ? 'bad' : ''), kpi('Expiring ≤30 days', soon.length, 'batches', soon.length ? 'warn' : '')),
    panel('Sales, last 14 days', h('div', { class: 'bars', role: 'img', 'aria-label': 'Sales bar chart' }, Object.entries(byDay).map(([d, x]) => { const b = h('div', { title: `${fd(d)}: ${rs(x)}` }, h('span', null, d.slice(8))); b.style.height = (x / mx * 100) + '%'; return b; })), h('div', { style: null, class: 'sm mut' }, ' ')),
    daySummary(),
    h('div', { class: 'grid2' },
      panel(['Low stock', h('span', { class: 'row' }, can('inventory') ? h('button', { class: 'btn sm o', type: 'button', onclick: () => GB.buySuggest(items, live, orders) }, '🛒 Purchase list') : null, h('a', { href: '#/inventory?f=low', class: 'sm' }, 'Open'))], low.length ? table([{ k: 'name', label: 'Item' }, { k: 'stock_qty', label: 'Stock', num: true }, { k: 'reorder_level', label: 'Reorder at', num: true }], low, { name: 'low-stock', limit: 8 }) : h('p', { class: 'mut' }, 'All good.')),
      panel(['Expiring soon', h('a', { href: '#/inventory?t=batches', class: 'sm' }, 'Open')], soon.length ? table([{ k: 'batch_no', label: 'Batch' }, { label: 'Item', k: 'item', v: b => (items.find(i => i.id === b.item_id) || {}).name }, { k: 'expiry', label: 'Expiry', v: b => fd(b.expiry) }], soon, { name: 'expiring', limit: 8 }) : h('p', { class: 'mut' }, 'No batches expiring in 30 days.'))));
} });

// Low-stock purchase suggestions: (stock ≤ reorder level) or (stock below ~2 weeks of last-30-day sales)
GB.buySuggest = async (items, inv, orders) => {
  const sold = {}, bysku = new Map(items.map(i => [i.sku, i]));
  inv.forEach(b => (b.items || []).forEach(l => { if (l.item_id) sold[l.item_id] = (sold[l.item_id] || 0) + Number(l.qty || 0); }));
  orders.filter(o => o.status !== 'cancelled' && !o.stock_deducted).forEach(o => (o.items || []).forEach(l => { const it = bysku.get(l.id); if (it) sold[it.id] = (sold[it.id] || 0) + Number(l.qty || 0); }));
  const rows = items.filter(i => i.active !== false && i.track_stock).map(i => { const st = Number(i.stock_qty) || 0, s30 = sold[i.id] || 0, rl = Number(i.reorder_level) || 0, rate = s30 / 30;
    const left = rate > 0 ? st / rate : null, need = Math.ceil(Math.max(rl * 2 - st, rate * 21 - st, 0)); // target: 3 weeks of cover
    return Object.assign({}, i, { sold30: s30, rate: Math.round(rate * 100) / 100, daysLeft: left == null ? null : Math.round(left), need, est: need * Number(i.cost_price || i.purchase_price || 0), flag: st <= rl || (left != null && left < 10) }); }).filter(i => i.flag && i.need > 0).sort((a, b) => (a.daysLeft == null ? 999 : a.daysLeft) - (b.daysLeft == null ? 999 : b.daysLeft));
  const tot = rows.reduce((s, r) => s + r.est, 0);
  const text = rows.map(r => `${r.name} – ${num(r.need)} ${r.unit || ''}`).join('\n');
  await dialog('Purchase suggestions', [h('p', { class: 'sm mut' }, 'Smart restock: from the last 30 days of sales we work out how many sell per day and how many days your stock will last. Suggested to buy = enough for about 3 weeks, or twice the reorder level. Shown when stock is at the reorder level or will run out within 10 days. Only items with “track stock” on are checked.'),
    table([{ k: 'name', label: 'Item' }, { k: 'stock_qty', label: 'Stock', num: true }, { k: 'reorder_level', label: 'Reorder at', num: true }, { k: 'sold30', label: 'Sold 30d', num: true }, { k: 'rate', label: 'Per day', num: true }, { k: 'daysLeft', label: 'Days left', num: true }, { k: 'need', label: 'Buy', num: true }, { k: 'est', label: 'Est. cost', num: true, money: true }],
      rows, { name: 'purchase-suggestions', empty: 'Nothing to buy right now. (Turn on “track stock” for items to get suggestions.)' }), rows.length ? h('p', { class: 'b' }, 'Estimated cost: ' + rs(tot)) : null],
    [['Close', 'ghost', null], ...(rows.length ? [['Copy list', 'o', () => { navigator.clipboard.writeText(text).then(() => toast('List copied'), () => {}); return false; }]] : [])]);
};

// ---------------- Online orders: live board (kanban) + riders + sound alerts ----------------
const OST = { placed: ['New', 'warn'], confirmed: ['Confirmed', 'info'], packed: ['Packed', 'info'], out_for_delivery: ['Out for delivery', 'info'], delivered: ['Delivered', 'ok'], cancelled: ['Cancelled', 'bad'] };
const NEXT = { placed: 'confirmed', confirmed: 'packed', packed: 'out_for_delivery', out_for_delivery: 'delivered' };
const OPEN = ['placed', 'confirmed', 'packed', 'out_for_delivery'];
let audioCtx = null;
function beep() {
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); const t = audioCtx.currentTime;
    [0, 0.25, 0.5].forEach((d, i) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.frequency.value = [880, 1175, 1568][i]; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.4, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.22); o.connect(g).connect(audioCtx.destination); o.start(t + d); o.stop(t + d + 0.25); });
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
}
GB.riders = async () => { const r = await GB.settings('riders'); return Array.isArray(r) ? r.filter(x => x && x.name) : []; };
reg({ id: 'orders', title: 'Online orders', group: 'Sales', perm: 'orders', icon: '🛵', async render(v) {
  let mode = localStorage.getItem('gb_ord_view') || 'board', seen = null;
  const sound = () => localStorage.getItem('gb_ord_sound') === '1';
  const riders = await GB.riders();
  const draw = async () => {
    let orders, fromCache = false;
    try { orders = await get('orders', { order: 'created_at', desc: true, limit: 500 }); if (GB.cacheTodayOrders) GB.cacheTodayOrders(orders); }
    catch (err) { const c = GB.readCachedOrders && GB.readCachedOrders(); if (c && c.orders) { orders = c.orders; fromCache = true; } else throw err; }
    const placed = orders.filter(o => o.status === 'placed').map(o => o.order_no);
    if (seen && placed.some(n => !seen.has(n))) { if (sound()) beep(); toast('🔔 New online order!'); document.title = '🔔 New order · Ganesh Bhandar'; }
    seen = new Set(placed);
    v.textContent = '';
    if (fromCache) v.append(h('div', { class: 'banner warn' }, 'You appear to be offline. Showing the last saved orders from this device. New orders will appear when the connection is back.'));
    if (S.db.mode === 'local') v.append(h('div', { class: 'banner info' }, 'Connect the shop’s cloud backend to see every online order here, including guest (no-account) orders. WhatsApp is only a backup.'));
    const td = today(), todayDone = o => GBDB.istDate(new Date(o.updated_at || o.created_at)) === td;
    v.append(h('div', { class: 'tools' },
      h('div', { class: 'seg', role: 'group' }, [['board', 'Board'], ['riders', 'Riders'], ['table', 'Table']].map(([k, l]) => h('button', { type: 'button', class: 'btn sm ' + (mode === k ? '' : 'ghost'), 'aria-pressed': mode === k, onclick: () => { mode = k; localStorage.setItem('gb_ord_view', k); draw(); } }, l))),
      h('label', { class: 'sm' }, h('input', { type: 'checkbox', checked: sound(), onchange: e => { localStorage.setItem('gb_ord_sound', e.target.checked ? '1' : '0'); if (e.target.checked) { beep(); toast('Sound alerts on (keep this tab open)'); } } }), ' 🔔 Sound for new orders'),
      h('span', { class: 'sm mut' }, 'Live updates on, with a 15-second backup refresh')));
    const act = o => h('div', { class: 'row' },
      NEXT[o.status] ? h('button', { class: 'btn sm', type: 'button', onclick: async e => { e.stopPropagation(); try { await S.db.rpc('set_order_status', { p_order_no: o.order_no, p_status: NEXT[o.status] }); toast('Status updated'); } catch (x) { toast(x.message); } draw(); } }, '→ ' + OST[NEXT[o.status]][0]) : null,
      OPEN.includes(o.status) ? h('button', { class: 'btn sm o', type: 'button', onclick: e => { e.stopPropagation(); assign(o); } }, o.rider ? '🛵 ' + o.rider : 'Assign rider') : null,
      o.status === 'delivered' && can('pos') ? h('button', { class: 'btn sm o', type: 'button', onclick: e => { e.stopPropagation(); toBill(o); } }, 'Make bill') : null, o.payment !== 'cod' && !o.payment_verified ? h('button', { class: 'btn sm o', type: 'button', onclick: e => { e.stopPropagation(); verifyPay(o); } }, o.payment_ref ? 'Verify UPI' : 'Mark UPI paid') : null);
    if (mode === 'board') {
      const cols = [['placed', 'New'], ['confirmed', 'Confirmed'], ['packed', 'Packed'], ['out_for_delivery', 'On the way'], ['delivered', 'Delivered today']];
      v.append(h('div', { class: 'kanban' }, cols.map(([st, label]) => { const list = orders.filter(o => o.status === st && (st !== 'delivered' || todayDone(o)));
        return h('section', { class: 'kcol k-' + st }, h('h3', null, `${label} · ${list.length}`), list.length ? list.map(o => h('article', { class: 'kcard', tabindex: 0, onclick: () => showOrder(o), onkeydown: e => { if (e.key === 'Enter') showOrder(o); } },
          h('div', { class: 'row sb' }, h('b', null, o.order_no), h('span', { class: 'sm mut' }, fdt(o.created_at).split(', ').pop())),
          h('div', null, `${o.name} · ${(o.address || {}).area || ''}`, o.user_id ? null : h('span', { class: 'pill' }, ' Guest')), h('div', { class: 'sm mut' }, `${(o.items || []).length} items · ${o.payment === 'cod' ? 'COD' : 'UPI on delivery'} · ${o.slot || ''}${o.sub_id ? ' · monthly ration' : ''}`),
          h('div', { class: 'row sb' }, h('b', null, rs(o.total)), payMark(o), o.notes ? h('span', { class: 'pill warn' }, 'note') : null), act(o))) : h('p', { class: 'sm mut' }, '—')); })));
    } else if (mode === 'riders') {
      const open = orders.filter(o => ['confirmed', 'packed', 'out_for_delivery'].includes(o.status));
      const names = Array.from(new Set(riders.map(r => r.name).concat(open.map(o => o.rider).filter(Boolean))));
      v.append(h('div', { class: 'cards' }, names.map(n => { const mine = open.filter(o => o.rider === n), cash = mine.filter(o => o.payment === 'cod').reduce((s, o) => s + Number(o.total), 0);
        return GB.kpi('🛵 ' + n, `${mine.length} orders`, `cash to collect ${rs(cash)}`, mine.length ? 'warn' : ''); }), GB.kpi('Not assigned', open.filter(o => !o.rider).length, 'packed / on the way', open.some(o => !o.rider) ? 'bad' : '')),
        riders.length ? null : h('p', { class: 'banner info' }, 'Add your delivery boys in Settings → Delivery riders.'),
        table([{ k: 'rider', label: 'Rider', v: o => o.rider || '— not assigned —' }, { k: 'order_no', label: 'Order' }, { k: 'status', label: 'Status', render: o => pill(OST[o.status][0], OST[o.status][1]) }, { k: 'name', label: 'Customer' }, { k: 'phone', label: 'Phone' },
          { k: 'addr', label: 'Address', v: o => { const a = o.address || {}; return `${a.line1 || ''}${a.landmark ? ', ' + a.landmark : ''}, ${a.area || ''} ${a.pincode || ''}`; } }, { k: 'total', label: 'Collect', num: true, money: true, v: o => o.payment === 'cod' ? Number(o.total) : 0 },
          { k: 'act', label: '', noexport: true, render: act }], open.sort((a, b) => String(a.rider).localeCompare(String(b.rider))), { name: 'rider-run-sheet', onrow: showOrder, empty: 'No packed or out-for-delivery orders.' }));
    } else {
      v.append(table([
        { k: 'order_no', label: 'Order' }, { k: 'created_at', label: 'Time', v: o => fdt(o.created_at) }, { k: 'name', label: 'Customer' }, { k: 'phone', label: 'Phone' },
        { k: 'area', label: 'Area', v: o => (o.address || {}).area || '' }, { k: 'n', label: 'Items', num: true, v: o => (o.items || []).length }, { k: 'total', label: 'Total', num: true, money: true, v: o => Number(o.total) },
        { k: 'payment', label: 'Pay', v: o => o.payment === 'cod' ? 'COD' : 'UPI on delivery' }, { k: 'slot', label: 'Slot' }, { k: 'rider', label: 'Rider' }, { k: 'rating', label: 'Rating', v: o => o.rating ? '★'.repeat(o.rating) : '' },
        { k: 'status', label: 'Status', render: o => pill(OST[o.status][0], OST[o.status][1]) }, { k: 'act', label: 'Action', noexport: true, render: act }
      ], orders, { name: 'online-orders', onrow: showOrder, empty: 'No online orders yet.' }));
    }
  };

  const payMark = o => o.payment === 'cod' ? h('span', { class: 'pill' }, 'COD') : h('span', { class: 'pill ' + (o.payment_verified ? 'ok' : 'warn') }, o.payment_verified ? 'UPI verified' : (o.payment_ref ? 'UTR ' + o.payment_ref : 'UPI unpaid'));
  async function verifyPay(o) {
    const f = form([{ k: 'ref', label: 'UTR / UPI reference', max: 22, req: !o.payment_ref }], { ref: o.payment_ref || '' });
    if (await dialog('Verify payment · ' + o.order_no, [h('p', null, `${o.name} · ${rs(o.total)}`), f], [['Cancel', 'ghost', null], ['Mark verified', '', async () => { const x = f.read(); await S.db.rpc('set_payment_verified', { p_order_no: o.order_no, p_ok: true, p_ref: x.ref || o.payment_ref || '' }); toast('Payment marked verified'); }]])) draw();
  }

  async function assign(o) {
    let staff = []; if (S.db.mode === 'cloud') { try { staff = (await S.db.rpc('delivery_staff', {})) || []; } catch (e) { staff = []; } }
    const opts = [['', '— none —']].concat(staff.map(r => ['u:' + r.user_id, '📱 ' + r.name + ' (has delivery login)'])).concat(riders.map(r => [r.name, r.name + (r.phone ? ' · ' + r.phone : '')]));
    const f = form([{ k: 'rider', label: 'Delivery rider', type: 'select', opts: opts.some(x => x[0] === o.rider) || !o.rider ? opts : opts.concat([[o.rider, o.rider]]) }, { k: 'other', label: 'Or type a name', max: 80 }], { rider: o.rider_user ? 'u:' + o.rider_user : (o.rider || '') });
    if (await dialog('Assign ' + o.order_no, [f, staff.length ? h('p', { class: 'sm mut' }, 'Riders marked 📱 see this order on their own phone (Delivery page) and can mark it out for delivery / delivered.') : null], [['Cancel', 'ghost', null], ['Save', '', async () => { const x = f.read();
      if (!x.other && String(x.rider).startsWith('u:')) await S.db.rpc('assign_order_rider', { p_order_no: o.order_no, p_user: String(x.rider).slice(2) });
      else { if (S.db.mode === 'cloud') { try { await S.db.rpc('assign_order_rider', { p_order_no: o.order_no, p_user: null }); } catch (e) { } } await S.db.rpc('set_order_rider', { p_order_no: o.order_no, p_rider: x.other || x.rider || '' }); }
      toast('Rider saved'); }]])) draw();
  }
  async function showOrder(o) {
    const a = o.address || {};
    await dialog('Order ' + o.order_no + (o.user_id ? '' : ' · Guest'), [h('p', null, `${o.name} · `, h('a', { href: 'tel:+91' + o.phone }, o.phone), o.user_id ? null : h('span', { class: 'pill' }, ' Guest')), h('p', { class: 'mut' }, `${a.line1 || ''}${a.landmark ? ', ' + a.landmark : ''}, ${a.area || ''} ${a.pincode || ''}`), o.notes ? h('p', { class: 'banner' }, 'Note: ' + o.notes) : null,
      o.rider ? h('p', null, '🛵 ' + o.rider) : null, o.kit_discount > 0 ? h('p', { class: 'green' }, 'Kit discount ' + rs(o.kit_discount)) : null, o.rating ? h('p', null, h('b', null, 'Customer rating: ' + '★'.repeat(o.rating) + '☆'.repeat(5 - o.rating)), o.feedback ? ' “' + o.feedback + '”' : '') : null, payMark(o), o.payment_ref ? h('p', null, 'UTR / UPI ref: ', h('b', null, o.payment_ref)) : (o.payment !== 'cod' ? h('p', { class: 'mut' }, 'No UTR entered yet.') : null),
      table([{ k: 'name', label: 'Item' }, { k: 'size', label: 'Size' }, { k: 'qty', label: 'Qty', num: true }, { k: 'price', label: 'Rate', num: true, money: true }], o.items || [], { name: 'order-' + o.order_no }),
      h('p', { class: 'b' }, `Items ${rs(o.item_total)} + delivery ${rs(o.delivery_fee)} − discount ${rs(o.discount)}${o.points_used ? ` (incl. ${o.points_used} Ganesh Bhandar Points)` : ''} = ${rs(o.total)}`),
      h('p', { class: 'sm mut' }, o.stock_deducted ? 'Stock was reduced when this order was placed (returns to stock if cancelled).' : '')],
      [['Close', 'ghost', null], ...Object.keys(OST).filter(s => s !== o.status && o.status !== 'cancelled').map(s => [s === 'cancelled' ? 'Cancel order (stock + points return)' : OST[s][0], s === 'cancelled' ? 'red' : 'o', async () => { await S.db.rpc('set_order_status', { p_order_no: o.order_no, p_status: s }); toast('Updated'); draw(); }])]);
  }
  async function toBill(o) {
    const items = await get('items'); const bysku = new Map(items.map(i => [i.sku, i]));
    const inv = await S.db.rpc('create_invoice', { p: { channel: 'online', payment_mode: o.payment === 'cod' ? 'cash' : 'upi', order_id: o.id, customer_name: o.name, customer_phone: o.phone,
      items: o.items.map(i => ({ item_id: (bysku.get(i.id) || {}).id || null, name: i.name, qty: i.qty, rate: Number(i.price) })), notes: 'Online order ' + o.order_no + (Number(o.delivery_fee) ? ` (delivery ${rs(o.delivery_fee)} collected separately)` : '') } });
    toast('Bill ' + inv.inv_no + ' created'); pdf(inv);
  }
  await draw();
  const onLive = () => { if (location.hash.startsWith('#/orders')) draw().catch(() => {}); };
  addEventListener('gb-orders-live', onLive);
  const timer = setInterval(() => { if (location.hash.startsWith('#/orders')) draw().catch(() => {}); else { clearInterval(timer); removeEventListener('gb-orders-live', onLive); document.title = 'Ganesh Bhandar · Back office'; } }, 15000);
} });

// ---------------- Monthly ration subscriptions ----------------
reg({ id: 'subs', title: 'Monthly ration', group: 'Sales', perm: 'orders', icon: '🗓️', async render(v) {
  if (S.db.mode === 'local') { v.append(h('div', { class: 'banner info' }, 'Customers create monthly ration lists in the app once the cloud backend is connected.')); return; }
  const [subs, items] = await Promise.all([get('subscriptions', { order: 'next_date' }), get('items')]);
  const bysku = new Map(items.map(i => [i.sku, i])), td = today(), soon = GBDB.istDate(new Date(Date.now() + 2 * 864e5));
  const est = s => (s.items || []).reduce((t, i) => t + (bysku.get(i.id) ? Number(bysku.get(i.id).price) * i.qty : 0), 0);
  const due = subs.filter(s => s.active && s.next_date <= soon);
  v.append(h('div', { class: 'cards' }, GB.kpi('Active lists', subs.filter(s => s.active).length), GB.kpi('Due in 2 days', due.length, 'make the order, then call to confirm', due.length ? 'warn' : ''), GB.kpi('Monthly value', rs(subs.filter(s => s.active).reduce((t, s) => t + est(s), 0)), 'at today’s prices', 'good')),
    h('p', { class: 'sm mut' }, '“Create order” makes a normal online order (server prices, stock reduced) and moves the list to next month. Call the customer to confirm before packing.'),
    table([{ k: 'next_date', label: 'Next', v: s => fd(s.next_date), render: s => h('span', { class: s.active && s.next_date <= td ? 'bad b' : '' }, fd(s.next_date)) }, { k: 'title', label: 'List' }, { k: 'name', label: 'Customer' }, { k: 'phone', label: 'Phone' },
      { k: 'day_of_month', label: 'Day', num: true }, { k: 'slot', label: 'Slot' }, { k: 'n', label: 'Items', num: true, v: s => (s.items || []).length }, { k: 'est', label: 'Est. ₹', num: true, money: true, v: est },
      { k: 'active', label: 'Status', render: s => pill(s.active ? 'Active' : 'Paused', s.active ? 'ok' : '') }, { k: 'last_order_no', label: 'Last order' },
      { k: 'act', label: '', noexport: true, render: s => s.active ? h('button', { class: 'btn sm', type: 'button', onclick: async e => { e.stopPropagation(); if (!await GB.confirmDlg('Create this month’s order?', `${s.name} · ${s.title} · about ${rs(est(s))}`)) return; try { const o = await S.db.rpc('create_sub_order', { p_sub: s.id }); toast('Order ' + o.order_no + ' created'); location.hash = '#/orders'; } catch (x) { toast(x.message); } } }, 'Create order') : null }],
      subs, { name: 'monthly-ration', empty: 'No monthly ration lists yet. Customers make them in the app (Account → Monthly ration).' }));
} });

// ---------------- POS counter billing ----------------
reg({ id: 'pos', title: 'POS counter', group: 'Sales', perm: 'pos', icon: '🧾', async render(v) {
  const [items, custs] = await Promise.all([get('items'), can('crm') ? get('customers') : []]);
  const act = items.filter(i => i.active !== false).sort((a, b) => a.name.localeCompare(b.name));
  const byCode = new Map(); act.forEach(i => { byCode.set(String(i.sku).toLowerCase(), i); if (i.barcode) byCode.set(String(i.barcode).toLowerCase(), i); });
  let lines = [], mode = 'cash', cust = null, disc = 0, busy = false;
  const scan = h('input', { class: 'inp', placeholder: 'Scan barcode or type item name / SKU, then Enter', maxlength: 60, autocomplete: 'off', 'aria-label': 'Scan or search item' });
  const grid = h('div', { class: 'qgrid' }), bill = h('div', { class: 'panel bill' });
  function add(i, q = 1) { const l = lines.find(x => x.item_id === i.id); if (l) l.qty = GBDB.r2(l.qty + q); else lines.push({ item_id: i.id, name: i.name, unit: i.unit, qty: q, rate: Number(i.price), stock: Number(i.stock_qty), track: i.track_stock }); drawBill(); }
  function drawGrid(q) {
    q = (q || '').toLowerCase(); grid.textContent = '';
    act.filter(i => !q || i.name.toLowerCase().includes(q) || String(i.sku).toLowerCase().includes(q) || (i.name_hi || '').includes(q)).slice(0, 120).forEach(i => grid.append(h('button', { type: 'button', class: 'qbtn', onclick: () => add(i) },
      h('b', null, i.name), h('span', { class: 'mut' }, `${i.size || i.unit} · ${rs(i.price)}`), i.track_stock ? h('div', { class: Number(i.stock_qty) <= Number(i.reorder_level) ? 'lo' : 'mut' }, 'Stock ' + num(i.stock_qty)) : null)));
  }
  scan.addEventListener('input', () => drawGrid(scan.value));
  scan.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const k = scan.value.trim().toLowerCase(); if (!k) return;
    const m = k.match(/^(\d+(?:\.\d+)?)\s*[x*]\s*(.+)$/); const code = m ? m[2] : k, q = m ? Number(m[1]) : 1;
    const i = byCode.get(code) || act.find(x => x.name.toLowerCase() === code) || (act.filter(x => x.name.toLowerCase().includes(code)).length === 1 ? act.find(x => x.name.toLowerCase().includes(code)) : null);
    if (i) { add(i, q); scan.value = ''; drawGrid(''); } else toast('No single match. Tap the item below.'); });
  const camBtn = ('BarcodeDetector' in window) ? h('button', { class: 'btn o', type: 'button', onclick: camScan }, '📷 Scan') : null;
  async function camScan() {
    try { const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'code_128', 'qr_code'] }); const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const vid = h('video', { autoplay: true, playsinline: true, muted: true }); vid.style.width = '100%'; vid.srcObject = st; let on = true;
      const stop = () => { on = false; st.getTracks().forEach(t => t.stop()); };
      const loop = async () => { if (!on) return; try { const r = await det.detect(vid); if (r[0]) { const i = byCode.get(r[0].rawValue.toLowerCase()); if (i) { add(i); toast('Added ' + i.name); } else toast('Unknown code ' + r[0].rawValue); stop(); $('#dlg').close(); return; } } catch (e) {} requestAnimationFrame(loop); };
      vid.addEventListener('playing', loop); await dialog('Scan barcode', vid, [['Close', 'ghost', null]]); stop();
    } catch (e) { toast('Camera not available: ' + e.message); }
  }
  function drawBill() {
    const sub = lines.reduce((s, l) => s + l.qty * l.rate, 0), tot = Math.max(0, sub - disc);
    bill.textContent = '';
    const cs = h('select', { class: 'inp', 'aria-label': 'Customer', onchange: e => { cust = custs.find(c => c.id === e.target.value) || null; drawBill(); } }, h('option', { value: '' }, 'Walk-in customer'),
      custs.slice().sort((a, b) => a.name.localeCompare(b.name)).map(c => h('option', { value: c.id, selected: cust && cust.id === c.id }, `${c.name}${c.phone ? ' · ' + c.phone : ''}`)));
    const paidIn = h('input', { class: 'inp', type: 'number', min: 0, step: 'any', value: mode === 'credit' ? 0 : tot, 'aria-label': 'Amount paid now' });
    bill.append(h('h2', null, 'Bill', h('span', { class: 'mut sm' }, `${lines.length} lines`)), cs,
      can('crm') ? h('button', { class: 'btn sm o', type: 'button', style: null, onclick: async () => { const c = await GB.custForm(); if (c) { custs.push(c); cust = c; drawBill(); } } }, '+ New customer') : null,
      h('table', null, h('tbody', null, lines.map((l, i) => h('tr', null, h('td', null, l.name, l.track && l.qty > l.stock ? h('div', { class: 'err' }, 'Only ' + num(l.stock) + ' in stock') : null),
        h('td', null, h('input', { class: 'inp q', type: 'number', min: 0, step: 'any', value: l.qty, 'aria-label': 'Qty', onchange: e => { l.qty = Math.max(0, Number(e.target.value) || 0); if (!l.qty) lines.splice(i, 1); drawBill(); } })),
        h('td', null, h('input', { class: 'inp rt', type: 'number', min: 0, step: 'any', value: l.rate, 'aria-label': 'Rate', onchange: e => { l.rate = Math.max(0, Number(e.target.value) || 0); drawBill(); } })),
        h('td', { class: 'num' }, rs(l.qty * l.rate)), h('td', null, h('button', { class: 'btn sm ghost', type: 'button', 'aria-label': 'Remove', onclick: () => { lines.splice(i, 1); drawBill(); } }, '✕')))))),
      h('div', { class: 'row' }, h('label', { class: 'f', for: 'pdisc' }, 'Discount ₹'), h('input', { id: 'pdisc', class: 'inp sm', type: 'number', min: 0, step: 'any', value: disc, onchange: e => { disc = Math.min(sub, Math.max(0, Number(e.target.value) || 0)); drawBill(); } })),
      h('div', { class: 'tot' }, h('span', null, 'Total'), h('span', null, rs(tot))),
      h('div', { class: 'pays', role: 'radiogroup', 'aria-label': 'Payment mode' }, [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['credit', 'Udhaar']].map(([m, l]) => h('button', { type: 'button', 'aria-pressed': mode === m, onclick: () => { mode = m; drawBill(); } }, l))),
      h('label', { class: 'f' }, mode === 'credit' ? 'Paid now (rest goes to udhaar ledger)' : 'Amount received'), paidIn,
      mode === 'credit' && !cust ? h('p', { class: 'err' }, 'Pick a customer for udhaar.') : null,
      h('div', { class: 'row', style: null }, h('button', { class: 'btn', type: 'button', disabled: !lines.length, onclick: () => save(paidIn.value, true) }, 'Save & PDF'), h('button', { class: 'btn o', type: 'button', disabled: !lines.length, onclick: () => save(paidIn.value, false) }, 'Save'), h('button', { class: 'btn ghost', type: 'button', onclick: () => { lines = []; disc = 0; cust = null; mode = 'cash'; drawBill(); } }, 'Clear')));
  }
  async function save(paid, print) {
    const z = lines.find(l => !(l.rate > 0)); if (z) return toast('Set a selling rate for ' + z.name); if (busy) return; busy = true;
    try {
      const tot = lines.reduce((s, l) => s + l.qty * l.rate, 0) - disc;
      const p = Number(paid); const inv = await S.db.rpc('create_invoice', { p: { customer_id: cust ? cust.id : '', payment_mode: mode, paid: mode === 'credit' ? p : Math.min(p, tot), discount: disc, channel: 'pos', items: lines.map(l => ({ item_id: l.item_id, qty: l.qty, rate: l.rate })) } });
      toast(`Saved bill ${inv.inv_no} · ${rs(inv.total)}`); if (print) pdf(inv);
      lines.forEach(l => { const i = act.find(x => x.id === l.item_id); if (i) i.stock_qty = Number(i.stock_qty) - l.qty; });
      lines = []; disc = 0; cust = null; mode = 'cash'; drawBill(); drawGrid(''); scan.focus();
    } catch (e) { toast(e.message); } finally { busy = false; }
  }
  v.append(h('div', { class: 'pos' }, h('div', null, h('div', { class: 'row', style: null }, scan, camBtn), h('p', { class: 'mut sm', style: null }, 'Tip: type “3x atta” and Enter to add 3. USB barcode scanners work like a keyboard.'), grid), bill));
  drawGrid(''); drawBill(); scan.focus();
} });

// ---------------- Bills ----------------
reg({ id: 'bills', title: 'Bills / invoices', group: 'Sales', perm: 'sales', icon: '📄', async render(v) {
  const inv = await get('invoices', { order: 'at', desc: true });
  const live = inv.filter(i => i.status !== 'cancelled');
  v.append(table([{ k: 'inv_no', label: 'Bill no' }, { k: 'at', label: 'Date', v: i => fdt(i.at) }, { k: 'customer_name', label: 'Customer' }, { k: 'channel', label: 'Channel' },
    { k: 'payment_mode', label: 'Mode' }, { k: 'total', label: 'Total', num: true, money: true, v: i => Number(i.total) }, { k: 'paid', label: 'Paid', num: true, money: true, v: i => Number(i.paid) },
    { k: 'status', label: 'Status', render: i => pill(i.status, { paid: 'ok', partial: 'warn', unpaid: 'bad', cancelled: '' }[i.status]) },
    { k: 'pdf', label: '', noexport: true, render: i => h('button', { class: 'btn sm o', type: 'button', onclick: e => { e.stopPropagation(); pdf(i); } }, 'PDF') }],
    inv, { name: 'bills', foot: { total: live.reduce((s, i) => s + Number(i.total), 0), paid: live.reduce((s, i) => s + Number(i.paid), 0) }, onrow: i => showBill(i), empty: 'No bills yet. Make one in POS counter.' }));
  async function showBill(i) {
    await dialog('Bill ' + i.inv_no, [h('p', null, `${fdt(i.at)} · ${i.customer_name} ${i.customer_phone || ''}`),
      table([{ k: 'name', label: 'Item' }, { k: 'qty', label: 'Qty', num: true }, { k: 'rate', label: 'Rate', num: true, money: true }, { k: 'amount', label: 'Amount', num: true, money: true }, { k: 'cost', label: 'Cost', num: true, money: true }], i.items, { name: 'bill-' + i.inv_no }),
      h('p', { class: 'b' }, `Total ${rs(i.total)} · Paid ${rs(i.paid)} · Profit ${rs(Number(i.total) - Number(i.cost_total || 0))}`)],
      [['Close', 'ghost', null], ['PDF', '', () => pdf(i)], ...(can('accounts') && i.status !== 'cancelled' ? [['Cancel bill', 'red', async () => { if (!await GB.confirmDlg('Cancel bill?', 'Stock and udhaar are NOT reversed automatically; adjust them in Inventory and the customer ledger.')) return false; await S.db.update('invoices', i.id, { status: 'cancelled' }); toast('Cancelled'); location.hash = '#/bills?' + Date.now(); }]] : [])]);
  }
} });

// ---------------- PDF: Tax Invoice or Bill of Supply ----------------
async function pdf(inv) {
  const { jsPDF } = await loadLib('pdf'); const s = S.shop, g = (await GB.settings('gst')) || { scheme: 'composition' }, gstin = String(((await GB.settings('business')) || {}).gstin || '').trim();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), R = n => 'Rs. ' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const comp = g.scheme !== 'regular'; let y = 14;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(s.name, 14, y); doc.setFontSize(11); doc.text(!gstin ? 'BILL' : comp ? 'BILL OF SUPPLY' : 'TAX INVOICE', 196, y, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); y += 5; doc.text(doc.splitTextToSize(s.address, 120), 14, y); y += 8;
  doc.text(`Ph/WhatsApp: ${s.phone_display}${s.alt_phone_display ? ' / ' + s.alt_phone_display : ''}  ·  Landline ${s.landline}  ·  ${s.email}`, 14, y);
  if (gstin) { y += 4; doc.text(`GSTIN: ${gstin}${comp ? '  (Composition taxable person)' : ''}  ·  State: West Bengal (19)`, 14, y); }
  doc.setFontSize(9); doc.text(`Bill No: ${inv.inv_no}`, 196, 20, { align: 'right' }); doc.text(`Date: ${fdt(inv.at)}`, 196, 25, { align: 'right' }); doc.text(`Payment: ${inv.payment_mode.toUpperCase()}`, 196, 30, { align: 'right' });
  y += 5; doc.line(14, y, 196, y); y += 5; doc.setFont('helvetica', 'bold'); doc.text('Billed to:', 14, y); doc.setFont('helvetica', 'normal');
  doc.text(`${inv.customer_name}${inv.customer_phone ? '  ·  ' + inv.customer_phone : ''}${inv.customer_gstin ? '  ·  GSTIN ' + inv.customer_gstin : ''}`, 33, y); y += 6;
  const cols = comp ? [['#', 14], ['Item', 22], ['HSN', 112], ['Qty', 130], ['Rate', 160], ['Amount', 196]] : [['#', 14], ['Item', 22], ['HSN', 92], ['Qty', 110], ['Rate', 132], ['GST%', 146], ['Taxable', 172], ['Amount', 196]];
  const head = () => { doc.setFillColor(240, 240, 238); doc.rect(14, y - 4, 182, 6, 'F'); doc.setFont('helvetica', 'bold'); cols.forEach(([t, x], i) => doc.text(t, x, y, { align: i >= 3 ? 'right' : 'left' })); doc.setFont('helvetica', 'normal'); y += 6; };
  head();
  inv.items.forEach((l, n) => {
    const nm = doc.splitTextToSize(String(l.name), comp ? 86 : 66);
    if (y + nm.length * 4 > 270) { doc.addPage(); y = 16; head(); }
    const vals = comp ? [n + 1, null, l.hsn || '', `${l.qty} ${l.unit || ''}`, R(l.rate), R(l.amount)] : [n + 1, null, l.hsn || '', `${l.qty} ${l.unit || ''}`, R(l.rate), String(l.gst_rate), R(l.taxable), R(l.amount)];
    vals.forEach((t, i) => { if (i === 1) doc.text(nm, cols[1][1], y); else doc.text(String(t), cols[i][1], y, { align: i >= 3 ? 'right' : 'left' }); }); y += Math.max(5, nm.length * 4);
  });
  doc.line(14, y, 196, y); y += 5;
  const tl = (a, b, bold) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.text(a, 150, y, { align: 'right' }); doc.text(b, 196, y, { align: 'right' }); y += 5; };
  tl('Subtotal', R(inv.subtotal)); if (Number(inv.discount)) tl('Discount', '- ' + R(inv.discount));
  if (!comp) { const by = {}; inv.items.forEach(l => { by[l.gst_rate] = by[l.gst_rate] || [0, 0]; by[l.gst_rate][0] += l.taxable; by[l.gst_rate][1] += l.tax; });
    Object.entries(by).filter(([r]) => Number(r)).forEach(([r, [tx, t]]) => { tl(`CGST ${r / 2}% on ${R(tx)}`, R(t / 2)); tl(`SGST ${r / 2}%`, R(t / 2)); }); }
  tl('TOTAL', R(inv.total), true); tl('Paid', R(inv.paid)); if (Number(inv.total) - Number(inv.paid) > 0.009) tl('Balance (udhaar)', R(Number(inv.total) - Number(inv.paid)), true);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(inWords(Number(inv.total)), 14, y); y += 6;
  if (comp) { doc.text('Composition taxable person, not eligible to collect tax on supplies.', 14, y); y += 4; }
  doc.text('Goods once sold will be exchanged only as per our return policy. Thank you for shopping at Ganesh Bhandar, Siliguri. Since 1988.', 14, y, { maxWidth: 180 });
  doc.text('For ' + s.name, 196, 285, { align: 'right' }); doc.text('Computer-generated bill.', 14, 285);
  doc.save(`${inv.inv_no.replace(/\//g, '-')}.pdf`); S.db.log('pdf', 'invoices', inv.inv_no, {});
}
GB.pdf = pdf;
})();
