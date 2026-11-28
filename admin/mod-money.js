/* Customers CRM + udhaar ledger + reminder drafts, payments, expenses, daybook, reports */
'use strict';
(() => {
const { h, rs, num, today, fd, fdt, toast, S, can, dialog, form, table, kpi, panel, pill, reg, get, waLink, confirmDlg } = GB;
const daysAgo = n => GBDB.istDate(new Date(Date.now() - n * 864e5));
const CUST_FIELDS = [{ k: 'name', label: 'Name', req: true, max: 100 }, { k: 'phone', label: 'Mobile', max: 15, re: /^([6-9][0-9]{9}|0[0-9 -]{6,14})$/, reMsg: '10-digit mobile' }, { k: 'email', label: 'Email', max: 120 },
  { k: 'kind', label: 'Type', type: 'select', opts: ['retail', 'wholesale', 'caterer', 'restaurant', 'trust', 'institution', 'retailer'] }, { k: 'gstin', label: 'GSTIN', max: 15, re: /^[0-9]{2}[A-Z0-9]{13}$/, reMsg: '15-character GSTIN' },
  { k: 'credit_limit', label: 'Udhaar limit ₹', type: 'number', min: 0 }, { k: 'address', label: 'Address', max: 240 }, { k: 'notes', label: 'Notes', type: 'textarea' }, { k: 'khata_visible', label: 'Show udhaar (khata) to this customer in the app (only if their account mobile matches)', type: 'check' }];
GB.custForm = async c => { const f = form(CUST_FIELDS, c || { kind: 'retail' }); return dialog(c ? 'Edit customer' : 'New customer', f, [['Cancel', 'ghost', null], ['Save', '', async () => { const o = f.read(); o.credit_limit = o.credit_limit || 0; o.gstin = (o.gstin || '').toUpperCase(); return c ? S.db.update('customers', c.id, o) : (await S.db.insert('customers', Object.assign(o, { source: 'counter' })))[0]; }]]); };
GB.payDlg = async (pre = {}) => {
  const f = form([{ k: 'amount', label: 'Amount ₹', type: 'number', req: true, min: 0.01 }, { k: 'mode', label: 'Mode', type: 'select', opts: ['cash', 'upi', 'bank', 'card', 'cheque'] }, { k: 'at', label: 'Date', type: 'date', val: today() }, { k: 'ref', label: 'Reference (UPI ref / cheque no)', max: 60 }, { k: 'note', label: 'Note', max: 200 }]);
  const r = await dialog((pre.direction === 'out' ? 'Payment to ' : 'Payment from ') + (pre.party_name || ''), f, [['Cancel', 'ghost', null], ['Save', '', async () => { const o = f.read(); await S.db.rpc('record_payment', { p: Object.assign({}, pre, o) }); toast('Payment saved'); }]]);
  if (r) location.hash = location.hash.split('?')[0] + '?r=' + Date.now();
};
function dueMap(ledger) { const d = {}; ledger.forEach(l => d[l.customer_id] = (d[l.customer_id] || 0) + Number(l.amount)); return d; }
function reminderText(c, due, oldest) {
  return `Namaste ${c.name} ji 🙏\n\nThis is a gentle reminder from GB Ganesh Bhandar, Siliguri. Your pending balance is ${rs(due)}${oldest ? ` (since ${fd(oldest)})` : ''}.\n\nYou can pay by UPI or cash at the shop. Please ignore if already paid. Thank you!\n\n– GB Ganesh Bhandar, Station Feeder Rd · ${S.shop.phone_display}`;
}

// ---------------- Customers ----------------
reg({ id: 'customers', title: 'Customers & udhaar', group: 'Customers', perm: 'crm', icon: '👥', async render(v, q) {
  const [custs, ledger, inv] = await Promise.all([get('customers'), get('ledger'), can('sales') ? get('invoices') : []]);
  const due = dueMap(ledger), stats = {}; inv.filter(i => i.status !== 'cancelled').forEach(i => { if (!i.customer_id) return; const s = stats[i.customer_id] = stats[i.customer_id] || { n: 0, t: 0, last: '' }; s.n++; s.t += Number(i.total); if (i.at > s.last) s.last = i.at; });
  const id = q.get('id');
  if (id) return detail(v, custs.find(c => c.id === id), ledger.filter(l => l.customer_id === id), inv.filter(i => i.customer_id === id));
  const owing = custs.filter(c => (due[c.id] || 0) > 0.009);
  v.append(h('div', { class: 'cards' }, kpi('Customers', custs.length), kpi('With udhaar', owing.length, '', owing.length ? 'warn' : ''), kpi('Total udhaar', rs(owing.reduce((s, c) => s + due[c.id], 0)), '', 'warn'),
    kpi('Overdue', ledger.filter(l => l.kind === 'credit_sale' && l.due_date && l.due_date < today() && (due[l.customer_id] || 0) > 0).map(l => l.customer_id).filter((x, i, a) => a.indexOf(x) === i).length, 'past due date', 'bad')),
    table([{ k: 'name', label: 'Customer' }, { k: 'phone', label: 'Mobile' }, { k: 'kind', label: 'Type' }, { k: 'source', label: 'Source' },
      { k: 'bills', label: 'Bills', num: true, v: c => (stats[c.id] || {}).n || 0 }, { k: 'spent', label: 'Total bought', num: true, money: true, v: c => (stats[c.id] || {}).t || 0 }, { k: 'last', label: 'Last bill', v: c => fd((stats[c.id] || {}).last) },
      { k: 'due', label: 'Udhaar due', num: true, v: c => GBDB.r2(due[c.id] || 0), render: c => (due[c.id] || 0) > 0.009 ? h('b', { class: 'pill warn' }, rs(due[c.id])) : '—' }],
      custs, { name: 'customers', sort: 'due', desc: true, onrow: c => location.hash = '#/customers?id=' + c.id,
        tools: [h('button', { class: 'btn sm', type: 'button', onclick: async () => { if (await GB.custForm()) location.hash = '#/customers?r=' + Date.now(); } }, '+ New customer'),
          h('button', { class: 'btn sm y', type: 'button', onclick: () => reminders(owing, due, ledger) }, `Due reminders (${owing.length})`)] }));
} });
async function reminders(owing, due, ledger) {
  const list = h('div', null, owing.length ? owing.map(c => { const oldest = ledger.filter(l => l.customer_id === c.id && l.kind === 'credit_sale').map(l => l.at).sort()[0], txt = reminderText(c, due[c.id], oldest);
    return h('div', { class: 'panel' }, h('h2', null, `${c.name} · ${rs(due[c.id])}`, h('span', { class: 'mut sm' }, c.phone || 'no phone')), h('textarea', { class: 'inp', rows: 5, readonly: true }, txt),
      h('div', { class: 'row', style: null }, h('button', { class: 'btn sm o', type: 'button', onclick: () => navigator.clipboard.writeText(txt).then(() => toast('Copied')) }, 'Copy'),
        c.phone ? h('a', { class: 'btn sm wa', href: waLink(c.phone, txt), target: '_blank', rel: 'noopener noreferrer', onclick: () => S.db.log('reminder_opened', 'customers', c.id, { due: due[c.id] }) }, 'Open in WhatsApp (you press send)') : null)); }) : h('p', null, 'Nobody owes money right now.'));
  await dialog('Udhaar reminders: drafts only', [h('p', { class: 'banner' }, 'These are drafts. Nothing is sent automatically. Copy the text, or open WhatsApp and press send yourself.'), list]);
}
async function detail(v, c, led, inv) {
  if (!c) { v.append(h('p', null, 'Customer not found')); return; }
  led = led.slice().sort((a, b) => (a.at + a.created_at).localeCompare(b.at + b.created_at)); let run = 0; led.forEach(l => { run += Number(l.amount); l._bal = GBDB.r2(run); });
  const oldest = led.filter(l => l.kind === 'credit_sale').map(l => l.at)[0];
  v.append(h('p', null, h('a', { href: '#/customers' }, '← All customers')),
    h('div', { class: 'cards' }, kpi(c.name, c.phone || '—', `${c.kind} · ${c.source}${c.gstin ? ' · ' + c.gstin : ''}`), kpi('Udhaar due', rs(run), c.credit_limit ? 'limit ' + rs(c.credit_limit) : '', run > 0 ? (c.credit_limit && run > c.credit_limit ? 'bad' : 'warn') : 'good'),
      kpi('Bills', inv.length, rs(inv.reduce((s, i) => s + Number(i.total), 0)) + ' total')),
    h('div', { class: 'tools' }, h('button', { class: 'btn sm', type: 'button', onclick: () => GB.payDlg({ direction: 'in', party_type: 'customer', party_id: c.id, party_name: c.name }) }, 'Receive payment'),
      can('accounts') ? h('button', { class: 'btn sm o', type: 'button', onclick: () => ledgerEntry(c) }, '+ Udhaar / opening / adjust') : null,
      h('button', { class: 'btn sm o', type: 'button', onclick: async () => { if (await GB.custForm(c)) location.hash = '#/customers?id=' + c.id + '&r=' + Date.now(); } }, 'Edit'),
      run > 0 ? h('button', { class: 'btn sm y', type: 'button', onclick: () => reminders([c], { [c.id]: run }, led) }, 'Draft reminder') : null),
    panel('Udhaar ledger', table([{ k: 'at', label: 'Date', v: l => fd(l.at) }, { k: 'kind', label: 'Entry' }, { k: 'ref', label: 'Ref' }, { k: 'note', label: 'Note' }, { k: 'due_date', label: 'Due by', v: l => fd(l.due_date) },
      { k: 'dr', label: 'Udhaar +', num: true, money: true, v: l => Number(l.amount) > 0 ? Number(l.amount) : null }, { k: 'cr', label: 'Paid −', num: true, money: true, v: l => Number(l.amount) < 0 ? -Number(l.amount) : null }, { k: '_bal', label: 'Balance', num: true, money: true }],
      led, { name: 'ledger-' + c.name.replace(/\W+/g, '-'), empty: 'No udhaar entries.' })),
    panel('Purchase history', table([{ k: 'inv_no', label: 'Bill' }, { k: 'at', label: 'Date', v: i => fdt(i.at) }, { k: 'items', label: 'Items', v: i => i.items.map(x => x.name).join(', ') }, { k: 'total', label: 'Total', num: true, money: true, v: i => Number(i.total) }, { k: 'status', label: 'Status' }],
      inv, { name: 'purchases-' + c.name.replace(/\W+/g, '-'), onrow: i => GB.pdf(i), empty: 'No bills yet.' })));
}
async function ledgerEntry(c) {
  const f = form([{ k: 'kind', label: 'Entry', type: 'select', opts: [['credit_sale', 'Udhaar given (+)'], ['opening', 'Opening balance (+)'], ['adjustment', 'Adjustment (+/−)']] }, { k: 'amount', label: 'Amount ₹ (negative to reduce)', type: 'number', req: true }, { k: 'at', label: 'Date', type: 'date', val: today() }, { k: 'due_date', label: 'Due by', type: 'date' }, { k: 'ref', label: 'Ref', max: 60 }, { k: 'note', label: 'Note', max: 200 }]);
  if (await dialog('Ledger entry · ' + c.name, f, [['Cancel', 'ghost', null], ['Save', '', async () => { const o = f.read(); if (!o.amount) throw new Error('Amount cannot be 0'); o.due_date = o.due_date || null; return S.db.insert('ledger', Object.assign(o, { customer_id: c.id })); }]])) location.hash = '#/customers?id=' + c.id + '&r=' + Date.now();
}

// ---------------- Payments ----------------
reg({ id: 'payments', title: 'Payments', group: 'Accounts', perm: 'payments', icon: '💰', async render(v) {
  const pays = await get('payments', { order: 'at', desc: true }); const sum = d => pays.filter(p => p.direction === d).reduce((s, p) => s + Number(p.amount), 0);
  v.append(h('div', { class: 'cards' }, kpi('Received', rs(sum('in')), 'all time', 'good'), kpi('Paid out', rs(sum('out')), 'suppliers & others'), kpi('Today received', rs(pays.filter(p => p.direction === 'in' && p.at === today()).reduce((s, p) => s + Number(p.amount), 0)))),
    table([{ k: 'at', label: 'Date', v: p => fd(p.at) }, { k: 'direction', label: 'In/Out', render: p => pill(p.direction === 'in' ? 'IN' : 'OUT', p.direction === 'in' ? 'ok' : 'warn') }, { k: 'party_name', label: 'Party' }, { k: 'party_type', label: 'Type' }, { k: 'mode', label: 'Mode' }, { k: 'ref', label: 'Ref' }, { k: 'note', label: 'Note' }, { k: 'amount', label: 'Amount', num: true, money: true, v: p => Number(p.amount) }],
      pays, { name: 'payments', tools: h('button', { class: 'btn sm', type: 'button', onclick: () => GB.payDlg({ direction: 'in', party_type: 'other' }) }, '+ Other receipt') }));
} });

// ---------------- Expenses ----------------
const EXP_CATS = ['Rent', 'Electricity', 'Salary / wages', 'Transport / delivery', 'Packaging', 'Repairs', 'Telephone / internet', 'Bank charges', 'Tea / snacks', 'Taxes / fees', 'Other'];
reg({ id: 'expenses', title: 'Expenses', group: 'Accounts', perm: 'accounts', icon: '🧮', async render(v) {
  const ex = await get('expenses', { order: 'at', desc: true }); const m = today().slice(0, 7);
  const edit = async e => { const f = form([{ k: 'at', label: 'Date', type: 'date', val: today(), req: true }, { k: 'category', label: 'Category', type: 'select', opts: EXP_CATS }, { k: 'amount', label: 'Amount ₹', type: 'number', req: true, min: 0.01 }, { k: 'mode', label: 'Paid by', type: 'select', opts: ['cash', 'upi', 'bank', 'card', 'cheque'] }, { k: 'note', label: 'Note', max: 200 }], e || {});
    if (await dialog(e ? 'Edit expense' : 'New expense', f, [['Cancel', 'ghost', null], ...(e ? [['Delete', 'red', async () => { if (!await confirmDlg('Delete expense?', 'This is recorded in the audit log.')) return false; await S.db.remove('expenses', e.id); }]] : []), ['Save', '', async () => { const o = f.read(); return e ? S.db.update('expenses', e.id, o) : S.db.insert('expenses', o); }]])) location.hash = '#/expenses?r=' + Date.now(); };
  const byCat = {}; ex.filter(e => e.at.startsWith(m)).forEach(e => byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount));
  v.append(h('div', { class: 'cards' }, kpi('This month', rs(Object.values(byCat).reduce((a, b) => a + b, 0))), ...Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, x]) => kpi(k, rs(x)))),
    table([{ k: 'at', label: 'Date', v: e => fd(e.at) }, { k: 'category', label: 'Category' }, { k: 'mode', label: 'Mode' }, { k: 'note', label: 'Note' }, { k: 'amount', label: 'Amount', num: true, money: true, v: e => Number(e.amount) }], ex,
      { name: 'expenses', onrow: edit, tools: h('button', { class: 'btn sm', type: 'button', onclick: () => edit() }, '+ New expense') }));
} });

// ---------------- Daybook ----------------
reg({ id: 'daybook', title: 'Daybook', group: 'Accounts', perm: 'accounts', icon: '📒', async render(v, q) {
  const d = q.get('d') || today();
  const [inv, pays, ex, pos, sup] = await Promise.all([get('invoices'), get('payments', { eq: { at: d } }), get('expenses', { eq: { at: d } }), get('purchase_orders'), get('suppliers')]);
  const si = inv.filter(i => GBDB.istDate(new Date(i.at)) === d && i.status !== 'cancelled'), rp = pos.filter(p => p.status === 'received' && p.received_at && GBDB.istDate(new Date(p.received_at)) === d);
  const rows = [...si.map(i => ({ t: fdt(i.at).split(', ').pop(), type: 'Sale', ref: i.inv_no, party: i.customer_name, amt: Number(i.total), cin: null, cout: null })),
    ...pays.map(p => ({ t: '', type: p.direction === 'in' ? 'Receipt' : 'Payment', ref: p.ref, party: p.party_name, amt: null, cin: p.direction === 'in' ? Number(p.amount) : null, cout: p.direction === 'out' ? Number(p.amount) : null, mode: p.mode })),
    ...ex.map(e => ({ t: '', type: 'Expense', ref: e.category, party: e.note, amt: null, cin: null, cout: Number(e.amount), mode: e.mode })),
    ...rp.map(p => ({ t: '', type: 'Purchase', ref: p.po_no, party: (sup.find(s => s.id === p.supplier_id) || {}).name, amt: Number(p.total), cin: null, cout: null }))];
  const S1 = k => rows.reduce((s, r) => s + (r[k] || 0), 0), cashIn = pays.filter(p => p.direction === 'in' && p.mode === 'cash').reduce((s, p) => s + Number(p.amount), 0), cashOut = pays.filter(p => p.direction === 'out' && p.mode === 'cash').reduce((s, p) => s + Number(p.amount), 0) + ex.filter(e => e.mode === 'cash').reduce((s, e) => s + Number(e.amount), 0);
  v.append(h('div', { class: 'tools' }, h('label', { class: 'b', for: 'dbd' }, 'Date'), h('input', { id: 'dbd', class: 'inp sm', type: 'date', value: d, onchange: e => location.hash = '#/daybook?d=' + e.target.value })),
    h('div', { class: 'cards' }, kpi('Sales', rs(si.reduce((s, i) => s + Number(i.total), 0)), si.length + ' bills', 'good'), kpi('Money in', rs(S1('cin'))), kpi('Money out', rs(S1('cout'))), kpi('Cash drawer change', rs(cashIn - cashOut), 'cash in − cash out', cashIn - cashOut >= 0 ? 'good' : 'bad')),
    table([{ k: 't', label: 'Time' }, { k: 'type', label: 'Type' }, { k: 'ref', label: 'Ref' }, { k: 'party', label: 'Party / note' }, { k: 'mode', label: 'Mode' }, { k: 'amt', label: 'Bill amount', num: true, money: true }, { k: 'cin', label: 'In', num: true, money: true }, { k: 'cout', label: 'Out', num: true, money: true }],
      rows, { name: 'daybook-' + d, foot: { amt: S1('amt'), cin: S1('cin'), cout: S1('cout') }, empty: 'No entries on this day.' }));
} });

// ---------------- Reports ----------------
reg({ id: 'reports', title: 'Reports', group: 'Accounts', perm: 'reports', icon: '📊', async render(v, q) {
  const from = q.get('from') || daysAgo(29), to = q.get('to') || today(), rep = q.get('r') || 'day';
  const [inv0, items, ex, custs] = await Promise.all([get('invoices'), get('items'), get('expenses'), get('customers')]);
  const gst = (await GB.settings('gst')) || { scheme: 'composition', composition_rate: 1 };
  const inv = inv0.filter(i => i.status !== 'cancelled' && GBDB.istDate(new Date(i.at)) >= from && GBDB.istDate(new Date(i.at)) <= to), exr = ex.filter(e => e.at >= from && e.at <= to);
  const itemById = new Map(items.map(i => [i.id, i])), lines = inv.flatMap(i => i.items.map(l => Object.assign({ inv: i }, l)));
  const sales = inv.reduce((s, i) => s + Number(i.total), 0), cost = inv.reduce((s, i) => s + Number(i.cost_total || 0), 0), exps = exr.reduce((s, e) => s + Number(e.amount), 0);
  const nav = h('div', { class: 'tools' }, h('input', { class: 'inp sm', type: 'date', value: from, id: 'rf', 'aria-label': 'From' }), h('input', { class: 'inp sm', type: 'date', value: to, id: 'rt', 'aria-label': 'To' }),
    h('select', { class: 'inp sm', id: 'rr', 'aria-label': 'Report' }, [['day', 'Sales by day'], ['cat', 'Sales by category'], ['item', 'Sales by item'], ['cust', 'Top customers'], ['profit', 'Profit & loss'], ['gst', 'GST summary'], ['stock', 'Stock valuation']].map(([k, l]) => h('option', { value: k, selected: k === rep }, l))),
    h('button', { class: 'btn sm', type: 'button', onclick: () => location.hash = `#/reports?from=${GB.$('#rf').value}&to=${GB.$('#rt').value}&r=${GB.$('#rr').value}` }, 'Show'));
  v.append(nav, h('div', { class: 'cards' }, kpi('Sales', rs(sales), inv.length + ' bills', 'good'), kpi('Cost of goods', rs(cost), 'from purchase prices'), kpi('Gross profit', rs(sales - cost), sales ? ((sales - cost) / sales * 100).toFixed(1) + '% margin' : ''), kpi('Expenses', rs(exps)), kpi('Net profit', rs(sales - cost - exps), '', sales - cost - exps >= 0 ? 'good' : 'bad')));
  const group = (keyFn, valFn = l => l.amount) => { const m = {}; lines.forEach(l => { const k = keyFn(l); m[k] = m[k] || { k, qty: 0, amt: 0, cost: 0, n: 0 }; m[k].qty += Number(l.qty); m[k].amt += Number(valFn(l)); m[k].cost += Number(l.cost || 0); m[k].n++; }); return Object.values(m); };
  const bars = rows => { const mx = Math.max(1, ...rows.map(r => r.amt)); return h('div', null, rows.slice(0, 15).map(r => { const i = h('i'); i.style.width = (r.amt / mx * 60) + '%'; return h('div', { class: 'hbar' }, h('b', { title: r.k }, r.k), i, h('span', null, rs(r.amt))); })); };
  const T = (rows, name, extra = []) => table([{ k: 'k', label: 'Name' }, { k: 'qty', label: 'Qty', num: true }, { k: 'amt', label: 'Sales', num: true, money: true }, { k: 'cost', label: 'Cost', num: true, money: true }, { k: 'gp', label: 'Gross profit', num: true, money: true, v: r => r.amt - r.cost }, ...extra], rows, { name, sort: 'amt', desc: true });
  if (rep === 'day') { const m = {}; inv.forEach(i => { const d = GBDB.istDate(new Date(i.at)); m[d] = m[d] || { k: d, n: 0, amt: 0, cost: 0, cash: 0, upi: 0, credit: 0 }; m[d].n++; m[d].amt += Number(i.total); m[d].cost += Number(i.cost_total || 0); m[d][i.payment_mode === 'credit' ? 'credit' : i.payment_mode === 'upi' ? 'upi' : 'cash'] += Number(i.total); });
    const rows = Object.values(m).sort((a, b) => a.k.localeCompare(b.k)), mx = Math.max(1, ...rows.map(r => r.amt));
    v.append(panel('Sales by day', h('div', { class: 'bars' }, rows.map(r => { const b = h('div', { title: `${r.k}: ${rs(r.amt)}` }, h('span', null, r.k.slice(8))); b.style.height = (r.amt / mx * 100) + '%'; return b; })), h('br')),
      table([{ k: 'k', label: 'Date' }, { k: 'n', label: 'Bills', num: true }, { k: 'cash', label: 'Cash/card', num: true, money: true }, { k: 'upi', label: 'UPI', num: true, money: true }, { k: 'credit', label: 'Udhaar bills', num: true, money: true }, { k: 'amt', label: 'Sales', num: true, money: true }, { k: 'gp', label: 'Gross profit', num: true, money: true, v: r => r.amt - r.cost }], rows, { name: 'sales-by-day', foot: { amt: sales } }));
  } else if (rep === 'cat') { const rows = group(l => (itemById.get(l.item_id) || {}).cat || 'other'); v.append(panel('Sales by category', bars(rows.sort((a, b) => b.amt - a.amt))), T(rows, 'sales-by-category'));
  } else if (rep === 'item') { const rows = group(l => l.name); v.append(panel('Top items', bars(rows.sort((a, b) => b.amt - a.amt))), T(rows, 'sales-by-item', [{ k: 'n', label: 'Bills', num: true }]));
  } else if (rep === 'cust') { const m = {}; inv.forEach(i => { const k = i.customer_name || 'Walk-in'; m[k] = m[k] || { k, n: 0, amt: 0, cost: 0, qty: 0 }; m[k].n++; m[k].amt += Number(i.total); m[k].cost += Number(i.cost_total || 0); });
    const rows = Object.values(m); v.append(panel('Top customers', bars(rows.sort((a, b) => b.amt - a.amt))), table([{ k: 'k', label: 'Customer' }, { k: 'n', label: 'Bills', num: true }, { k: 'amt', label: 'Sales', num: true, money: true }, { k: 'gp', label: 'Gross profit', num: true, money: true, v: r => r.amt - r.cost }], rows, { name: 'top-customers', sort: 'amt', desc: true }));
  } else if (rep === 'profit') { const ec = {}; exr.forEach(e => ec[e.category] = (ec[e.category] || 0) + Number(e.amount));
    const rows = [{ k: 'Sales', a: sales }, { k: 'Less: cost of goods sold', a: -cost }, { k: 'Gross profit', a: sales - cost }, ...Object.entries(ec).map(([k, a]) => ({ k: 'Less: ' + k, a: -a })), { k: 'Net profit', a: sales - cost - exps }];
    v.append(panel(`Profit & loss · ${fd(from)} to ${fd(to)}`, table([{ k: 'k', label: 'Line' }, { k: 'a', label: 'Amount', num: true, money: true }], rows, { name: 'profit-loss' }), h('p', { class: 'mut sm' }, 'Cost of goods uses each item’s purchase price at the time of sale. Items with no purchase price count as zero cost, so set purchase prices (or import them from Tally) for a true profit.')));
  } else if (rep === 'gst') {
    if (gst.scheme !== 'regular') { const r = Number(gst.composition_rate || 1);
      const qs = {}; inv0.filter(i => i.status !== 'cancelled').forEach(i => { const d = new Date(i.at), m = d.getMonth() + 1, fy = m >= 4 ? d.getFullYear() : d.getFullYear() - 1, qn = m >= 4 && m <= 6 ? 'Q1 Apr–Jun' : m <= 9 && m >= 7 ? 'Q2 Jul–Sep' : m >= 10 ? 'Q3 Oct–Dec' : 'Q4 Jan–Mar'; const k = `FY ${fy}-${String(fy + 1).slice(2)} ${qn}`; qs[k] = qs[k] || { k, amt: 0, n: 0 }; qs[k].amt += Number(i.total); qs[k].n++; });
      v.append(h('div', { class: 'banner info' }, `Composition scheme (from Settings): bills are “Bill of Supply” with no GST charged to customers. Tax is paid by the shop at ${r}% of turnover each quarter (CMP-08), annual return GSTR-4. Please confirm figures with your CA.`),
        panel('Period summary', table([{ k: 'k', label: 'Line' }, { k: 'a', label: 'Amount', num: true, money: true }], [{ k: 'Turnover (selected dates)', a: sales }, { k: `Composition tax @ ${r}% (CGST ${r / 2}% + SGST ${r / 2}%)`, a: sales * r / 100 }], { name: 'gst-composition' })),
        panel('Quarterly (CMP-08)', table([{ k: 'k', label: 'Quarter' }, { k: 'n', label: 'Bills', num: true }, { k: 'amt', label: 'Turnover', num: true, money: true }, { k: 'tax', label: `Tax @${r}%`, num: true, money: true, v: x => GBDB.r2(x.amt * r / 100) }], Object.values(qs), { name: 'gst-quarterly', sort: 'k' })));
    } else { const by = {}; lines.forEach(l => { const k = (l.hsn || '—') + ' @' + l.gst_rate + '%'; by[k] = by[k] || { k, hsn: l.hsn || '—', rate: l.gst_rate, taxable: 0, tax: 0, amt: 0, qty: 0 }; by[k].taxable += l.taxable; by[k].tax += l.tax; by[k].amt += l.amount; by[k].qty += Number(l.qty); });
      const rows = Object.values(by); v.append(panel('GST summary by HSN & rate (GSTR-1 Table 12 style)', table([{ k: 'hsn', label: 'HSN' }, { k: 'rate', label: 'Rate %', num: true }, { k: 'qty', label: 'Qty', num: true }, { k: 'taxable', label: 'Taxable', num: true, money: true }, { k: 'cgst', label: 'CGST', num: true, money: true, v: r => GBDB.r2(r.tax / 2) }, { k: 'sgst', label: 'SGST', num: true, money: true, v: r => GBDB.r2(r.tax / 2) }, { k: 'amt', label: 'Total', num: true, money: true }],
        rows, { name: 'gst-hsn', foot: { taxable: rows.reduce((s, r) => s + r.taxable, 0), amt: rows.reduce((s, r) => s + r.amt, 0) } }), h('p', { class: 'mut sm' }, 'Prices are treated as GST-inclusive. Intra-state (West Bengal) split into CGST + SGST. Confirm with your CA before filing.'))); }
  } else { location.hash = '#/inventory?t=valuation'; }
} });
})();
