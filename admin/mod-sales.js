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
  const pending = orders.filter(o => ['placed', 'packed', 'out_for_delivery'].includes(o.status));
  const byDay = {}; for (let i = 13; i >= 0; i--) byDay[daysAgo(i)] = 0; live.forEach(i => { const d = GBDB.istDate(new Date(i.at)); if (d in byDay) byDay[d] += Number(i.total); });
  const mx = Math.max(1, ...Object.values(byDay));
  v.append(
    S.db.mode === 'local' ? h('div', { class: 'banner' }, h('b', null, 'Local mode: '), 'data is saved only in this browser on this device. Connect the shop’s own Supabase project (see SETUP.md) for staff logins, online orders and safe cloud storage. Download a backup from “Backup & export” regularly.') : null,
    h('div', { class: 'cards' }, kpi('Today’s sales', rs(sum(tSales)), `${tSales.length} bills`, 'good'), kpi('Last 30 days', rs(sum(live)), `${live.length} bills`), kpi('Profit (30d est.)', rs(profit), 'sales − cost − expenses', profit >= 0 ? 'good' : 'bad'),
      kpi('Udhaar due', rs(dueTotal), `${Object.values(dues).filter(x => x > 0).length} customers`, dueTotal ? 'warn' : ''), kpi('Online orders open', pending.length, 'placed / packed / on the way', pending.length ? 'warn' : ''),
      kpi('Low stock', low.length, 'at or below reorder level', low.length ? 'bad' : ''), kpi('Expiring ≤30 days', soon.length, 'batches', soon.length ? 'warn' : '')),
    panel('Sales, last 14 days', h('div', { class: 'bars', role: 'img', 'aria-label': 'Sales bar chart' }, Object.entries(byDay).map(([d, x]) => { const b = h('div', { title: `${fd(d)}: ${rs(x)}` }, h('span', null, d.slice(8))); b.style.height = (x / mx * 100) + '%'; return b; })), h('div', { style: null, class: 'sm mut' }, ' ')),
    h('div', { class: 'grid2' },
      panel(['Low stock', h('a', { href: '#/inventory?f=low', class: 'sm' }, 'Open')], low.length ? table([{ k: 'name', label: 'Item' }, { k: 'stock_qty', label: 'Stock', num: true }, { k: 'reorder_level', label: 'Reorder at', num: true }], low, { name: 'low-stock', limit: 8 }) : h('p', { class: 'mut' }, 'All good.')),
      panel(['Expiring soon', h('a', { href: '#/inventory?t=batches', class: 'sm' }, 'Open')], soon.length ? table([{ k: 'batch_no', label: 'Batch' }, { label: 'Item', k: 'item', v: b => (items.find(i => i.id === b.item_id) || {}).name }, { k: 'expiry', label: 'Expiry', v: b => fd(b.expiry) }], soon, { name: 'expiring', limit: 8 }) : h('p', { class: 'mut' }, 'No batches expiring in 30 days.'))));
} });

// ---------------- Online orders ----------------
const OST = { placed: ['Placed', 'warn'], packed: ['Packed', 'info'], out_for_delivery: ['Out for delivery', 'info'], delivered: ['Delivered', 'ok'], cancelled: ['Cancelled', 'bad'] };
reg({ id: 'orders', title: 'Online orders', group: 'Sales', perm: 'orders', icon: '🛵', async render(v) {
  const draw = async () => {
    const orders = await get('orders', { order: 'created_at', desc: true, limit: 1000 });
    v.textContent = '';
    if (S.db.mode === 'local') v.append(h('div', { class: 'banner info' }, 'Online orders from customer accounts arrive here once the cloud backend is connected. Until then, guest orders come to the shop WhatsApp (+91 96411 42426).'));
    const next = { placed: 'packed', packed: 'out_for_delivery', out_for_delivery: 'delivered' };
    v.append(table([
      { k: 'order_no', label: 'Order' }, { k: 'created_at', label: 'Time', v: o => fdt(o.created_at) }, { k: 'name', label: 'Customer' }, { k: 'phone', label: 'Phone' },
      { k: 'area', label: 'Area', v: o => (o.address || {}).area || '' }, { k: 'n', label: 'Items', num: true, v: o => (o.items || []).length }, { k: 'total', label: 'Total', num: true, money: true, v: o => Number(o.total) },
      { k: 'payment', label: 'Pay', v: o => o.payment === 'cod' ? 'COD' : 'UPI on delivery' }, { k: 'slot', label: 'Slot' },
      { k: 'status', label: 'Status', render: o => pill(OST[o.status][0], OST[o.status][1]) },
      { k: 'act', label: 'Action', noexport: true, render: o => h('span', { class: 'row' }, next[o.status] ? h('button', { class: 'btn sm', type: 'button', onclick: async e => { e.stopPropagation(); await S.db.rpc('set_order_status', { p_order_no: o.order_no, p_status: next[o.status] }); toast('Status updated'); draw(); } }, '→ ' + OST[next[o.status]][0]) : null,
        o.status === 'delivered' && can('pos') ? h('button', { class: 'btn sm o', type: 'button', onclick: e => { e.stopPropagation(); toBill(o); } }, 'Make bill') : null) }
    ], orders, { name: 'online-orders', onrow: showOrder, empty: 'No online orders yet.' }));
  };
  async function showOrder(o) {
    const a = o.address || {};
    await dialog('Order ' + o.order_no, [h('p', null, `${o.name} · ${o.phone}`), h('p', { class: 'mut' }, `${a.line1 || ''}${a.landmark ? ', ' + a.landmark : ''}, ${a.area || ''} ${a.pincode || ''}`), o.notes ? h('p', { class: 'banner' }, 'Note: ' + o.notes) : null,
      table([{ k: 'name', label: 'Item' }, { k: 'size', label: 'Size' }, { k: 'qty', label: 'Qty', num: true }, { k: 'price', label: 'Rate', num: true, money: true }], o.items || [], { name: 'order-' + o.order_no }),
      h('p', { class: 'b' }, `Items ${rs(o.item_total)} + delivery ${rs(o.delivery_fee)} − discount ${rs(o.discount)} = ${rs(o.total)}`)],
      [['Close', 'ghost', null], ...Object.keys(OST).filter(s => s !== o.status).map(s => [OST[s][0], s === 'cancelled' ? 'red' : 'o', async () => { await S.db.rpc('set_order_status', { p_order_no: o.order_no, p_status: s }); toast('Updated'); draw(); }])]);
  }
  async function toBill(o) {
    const items = await get('items'); const bysku = new Map(items.map(i => [i.sku, i]));
    const inv = await S.db.rpc('create_invoice', { p: { channel: 'online', payment_mode: o.payment === 'cod' ? 'cash' : 'upi', order_id: o.id, customer_name: o.name, customer_phone: o.phone,
      items: o.items.map(i => ({ item_id: (bysku.get(i.id) || {}).id || null, name: i.name, qty: i.qty, rate: Number(i.price) })), notes: 'Online order ' + o.order_no + (Number(o.delivery_fee) ? ` (delivery ${rs(o.delivery_fee)} collected separately)` : '') } });
    toast('Bill ' + inv.inv_no + ' created'); pdf(inv);
  }
  await draw();
  const timer = setInterval(() => { if (location.hash.startsWith('#/orders')) draw(); else clearInterval(timer); }, 30000);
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
  const { jsPDF } = await loadLib('pdf'); const s = S.shop, g = (await GB.settings('gst')) || { scheme: 'composition' };
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), R = n => 'Rs. ' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const comp = g.scheme !== 'regular'; let y = 14;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(s.name, 14, y); doc.setFontSize(11); doc.text(comp ? 'BILL OF SUPPLY' : 'TAX INVOICE', 196, y, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); y += 5; doc.text(doc.splitTextToSize(s.address, 120), 14, y); y += 8;
  doc.text(`Ph: ${s.landline} / ${s.phone_display}  ·  ${s.email}`, 14, y); y += 4; doc.text(`GSTIN: ${s.gstin}${comp ? '  (Composition taxable person)' : ''}  ·  State: West Bengal (19)`, 14, y);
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
  doc.text('Goods once sold will be exchanged only as per our return policy. Thank you for shopping at GB Ganesh Bhandar, Siliguri. Since 1988.', 14, y, { maxWidth: 180 });
  doc.text('For ' + s.name, 196, 285, { align: 'right' }); doc.text('Computer-generated bill.', 14, 285);
  doc.save(`${inv.inv_no.replace(/\//g, '-')}.pdf`); S.db.log('pdf', 'invoices', inv.inv_no, {});
}
GB.pdf = pdf;
})();
