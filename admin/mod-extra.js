/* Back office: Kits manager, festive banners & daily deals, night summary, UTR matching, delivery-boy view, branches.
   Everything is written with textContent via GB.h (no innerHTML). Server rules (RLS + RPC checks) decide what is allowed. */
'use strict';
(() => {
const { h, rs, num, today, fdt, fd, toast, S, can, dialog, confirmDlg, form, table, panel, pill, reg, get, clean, kpi } = GB;
const ist = d => GBDB.istDate(new Date(d));
const sum = (a, f) => a.reduce((s, x) => s + Number(f(x) || 0), 0);

// ---------------- Kits manager ----------------
const kitStats = (k, bySku) => {
  let total = 0, can_ = Infinity, issues = [];
  (k.items || []).forEach(c => { const it = bySku.get(c.id); if (!it) { issues.push('missing ' + c.id); return; } total += Number(it.price) * Number(c.qty);
    if (it.active === false || it.online === false) issues.push(it.name + ' hidden'); if (Number(it.price) <= 0) issues.push(it.name + ' needs price');
    if (it.track_stock) { const n = Math.floor(Number(it.stock_qty) / Number(c.qty)); if (n <= 0) issues.push(it.name + ' out of stock'); can_ = Math.min(can_, Math.max(n, 0)); } });
  return { total, price: Math.round(total * (100 - Number(k.discount_pct || 0))) / 100, can: can_ === Infinity ? null : can_, issues };
};
async function kitEditor(k, items) {
  const bySku = new Map(items.map(i => [i.sku, i])), isNew = !k;
  const comp = (k ? (k.items || []) : []).map(c => ({ id: c.id, qty: Number(c.qty) }));
  const festivals = Array.from(new Set(((await get('banners').catch(() => [])).map(b => b.kit_festival)).filter(Boolean)));
  const f = form([].concat(isNew ? [{ k: 'id', label: 'Kit ID (small letters, numbers, dash)', req: true, max: 40, re: /^[a-z0-9-]{2,40}$/, reMsg: '2–40 small letters, numbers or dash' }] : [],
    [{ k: 'title', label: 'Kit name', req: true, max: 60 }, { k: 'title_hi', label: 'Name in Hindi', max: 60 }, { k: 'emoji', label: 'Emoji', max: 8 }, { k: 'kind', label: 'Type', type: 'select', opts: [['daily', 'Daily needs'], ['festival', 'Festival']] },
      { k: 'festival', label: 'Festival name (must match the banner’s “festival kit” name)', max: 40, ph: festivals[0] || 'Diwali' }, { k: 'discount_pct', label: 'Kit discount % (0–20)', type: 'number', min: 0 }, { k: 'sort', label: 'Order (small first)', type: 'number' },
      { k: 'active', label: 'Show on website', type: 'check', val: true }, { k: 'descr', label: 'Short description', max: 200, wide: true }, { k: 'descr_hi', label: 'Description in Hindi', max: 200, wide: true }]),
    k ? k : { kind: 'daily', emoji: '🎁', discount_pct: 5, active: true, sort: 100 });
  const list = h('div'), res = h('div', { class: 'sm' }), sumEl = h('p', { class: 'b' });
  const q = h('input', { class: 'inp', type: 'search', maxlength: 40, placeholder: 'Search items to add (name or code), at least 2 letters', 'aria-label': 'Search items to add' });
  const draw = () => {
    list.textContent = '';
    const st = kitStats({ items: comp, discount_pct: Number((document.querySelector('#f_discount_pct') || {}).value || 0) }, bySku);
    list.append(table([{ k: 'n', label: 'Item', v: c => (bySku.get(c.id) || {}).name || c.id + ' (not found)' }, { k: 's', label: 'Size', v: c => (bySku.get(c.id) || {}).size || '' }, { k: 'p', label: 'Rate', num: true, money: true, v: c => Number((bySku.get(c.id) || {}).price || 0) },
      { k: 'q', label: 'Qty', num: true, render: c => h('input', { class: 'inp sm', type: 'number', min: 1, max: 99, value: c.qty, 'aria-label': 'Quantity', style: null, onchange: e => { c.qty = Math.max(1, Math.min(99, Math.round(Number(e.target.value) || 1))); draw(); } }) },
      { k: 't', label: 'Line', num: true, money: true, v: c => Number((bySku.get(c.id) || {}).price || 0) * c.qty }, { k: 'x', label: '', noexport: true, render: c => h('button', { type: 'button', class: 'btn sm red', onclick: () => { comp.splice(comp.indexOf(c), 1); draw(); } }, 'Remove') }], comp, { name: 'kit-items', empty: 'No items yet. Search above and add items.', limit: 60 }));
    sumEl.textContent = `Items total ${rs(st.total)} · kit price after discount ${rs(st.price)} · ${st.can == null ? 'stock not tracked' : 'can make ' + st.can + ' kits from stock'}${st.issues.length ? ' · ⚠ ' + st.issues.slice(0, 3).join('; ') : ''}`;
  };
  q.addEventListener('input', () => { const t = q.value.toLowerCase().trim(); res.textContent = ''; if (t.length < 2) return;
    items.filter(i => i.active !== false && Number(i.price) > 0 && (i.name + ' ' + i.sku + ' ' + (i.size || '')).toLowerCase().includes(t)).slice(0, 12).forEach(i => res.append(h('div', null, h('button', { type: 'button', class: 'btn sm o', onclick: () => { const c = comp.find(x => x.id === i.sku); if (c) c.qty = Math.min(99, c.qty + 1); else comp.push({ id: i.sku, qty: 1 }); draw(); } }, '+ ' + i.name + (i.size ? ' · ' + i.size : '') + ' · ' + rs(i.price))))); });
  draw();
  const ok = await dialog(isNew ? 'New kit' : 'Edit kit · ' + k.title, [f, h('h3', null, 'What is inside'), q, res, list, sumEl,
    h('p', { class: 'mut sm' }, 'The kit price is the sum of its items (live prices) minus the kit discount. The shop checks the kit again when an order is placed.')],
    [['Cancel', 'ghost', null], ...(isNew ? [] : [['Delete', 'red', async () => { if (!await confirmDlg('Delete kit?', k.title)) return false; await S.db.remove('kits', k.id); }]]),
      ['Save', '', async () => { const o = f.read(); if (!comp.length) throw new Error('Add at least one item'); if (comp.length > 40) throw new Error('A kit can have at most 40 different items');
        if (comp.some(c => !bySku.has(c.id))) throw new Error('Remove the items marked “not found”'); if (o.discount_pct != null && (o.discount_pct < 0 || o.discount_pct > 20)) throw new Error('Kit discount must be 0 to 20%');
        if (o.kind === 'festival' && !o.festival) throw new Error('Type the festival name for a festival kit'); o.items = comp.map(c => ({ id: c.id, qty: c.qty })); o.discount_pct = o.discount_pct || 0; o.sort = o.sort || 0; o.updated_at = new Date().toISOString();
        if (!isNew) o.id = k.id; await S.db.upsert('kits', [o], 'id'); toast('Kit saved'); }]]);
  if (ok) location.hash = '#/kits?r=' + Date.now();
}
reg({ id: 'kits', title: 'Kits', group: 'Stock', perm: 'inventory', icon: '🎁', async render(v) {
  const [kits, items] = await Promise.all([get('kits', { order: 'sort' }), get('items')]); const bySku = new Map(items.map(i => [i.sku, i]));
  const rows = kits.map(k => Object.assign({}, k, { st: kitStats(k, bySku) }));
  v.append(panel(['Kits: ready baskets made from your own items', h('button', { class: 'btn sm', type: 'button', onclick: () => kitEditor(null, items) }, '+ New kit')],
    h('p', { class: 'sm mut' }, 'Each kit is a list of real items. The website shows the kit price (sum of the items minus the kit discount). “Can make” counts stock only for items with “track stock” on.'),
    table([{ k: 'title', label: 'Kit', v: k => k.emoji + ' ' + k.title }, { k: 'kind', label: 'Type', v: k => k.kind === 'festival' ? 'Festival: ' + k.festival : 'Daily' }, { k: 'n', label: 'Items', num: true, v: k => (k.items || []).length },
      { k: 'sum', label: 'Items total', num: true, money: true, v: k => k.st.total }, { k: 'discount_pct', label: 'Disc %', num: true }, { k: 'price', label: 'Kit price', num: true, money: true, v: k => k.st.price },
      { k: 'can', label: 'Can make', num: true, v: k => k.st.can == null ? '—' : k.st.can }, { k: 'status', label: 'Status', render: k => k.st.issues.length ? pill('⚠ ' + k.st.issues[0], 'warn') : pill(k.active ? 'live' : 'hidden', k.active ? 'ok' : '') }], rows, { name: 'kits', onrow: k => kitEditor(k, items), empty: 'No kits yet.' })));
} });

// ---------------- Festive banners & daily deals ----------------
const THEMES = ['diwali', 'holi', 'durga', 'ganesh', 'krishna', 'rakhi', 'eid', 'xmas', 'chhath', 'sankranti', 'wedding', 'puja', 'karva', 'plain'];
async function bannerEditor(b, preset) {
  const kits = await get('kits').catch(() => []); const fests = Array.from(new Set(kits.filter(k => k.kind === 'festival').map(k => k.festival).filter(Boolean)));
  const isNew = !b || !b.id, base = b || preset || { kind: 'festival', theme: 'plain', emoji: '🎉', active: true, sort: 100 };
  const f = form([{ k: 'kind', label: 'Type', type: 'select', opts: [['festival', 'Festival banner (with countdown)'], ['deal', 'Daily deal (top of home page)']] }, { k: 'title', label: 'Title', req: true, max: 60 }, { k: 'title_hi', label: 'Title in Hindi', max: 60 },
    { k: 'emoji', label: 'Emoji', max: 8 }, { k: 'theme', label: 'Look (colours + animation)', type: 'select', opts: THEMES }, { k: 'body', label: 'Line of text', max: 160, wide: true }, { k: 'body_hi', label: 'Text in Hindi', max: 160, wide: true },
    { k: 'event_date', label: 'Festival date (countdown to this day)', type: 'date' }, { k: 'show_from', label: 'Show from', type: 'date' }, { k: 'show_to', label: 'Show until', type: 'date' },
    { k: 'kit_festival', label: 'Festival kit name', type: 'select', opts: [['', '— none —']].concat(fests.map(x => [x, x])) }, { k: 'link', label: 'Opens page (e.g. #/kits or #/kit/diwali)', max: 80, re: /^(#\/[A-Za-z0-9/_?=&-]{1,80})?$/, reMsg: 'Must start with #/ (letters, numbers, / ? = & - _)' },
    { k: 'sort', label: 'Order (small first)', type: 'number' }, { k: 'active', label: 'On', type: 'check' }], base);
  const ok = await dialog(isNew ? 'New banner' : 'Edit banner', [f, h('p', { class: 'mut sm' }, 'The festival banner appears on the home page between “Show from” and “Show until”. A deal stays until its end date (or until you turn it off).')],
    [['Cancel', 'ghost', null], ...(isNew ? [] : [['Delete', 'red', async () => { if (!await confirmDlg('Delete banner?', b.title)) return false; await S.db.remove('banners', b.id); }]]),
      ['Save', '', async () => { const o = f.read(); ['event_date', 'show_from', 'show_to'].forEach(k => { if (!o[k]) o[k] = null; }); o.sort = o.sort || 0; if (o.show_from && o.show_to && o.show_from > o.show_to) throw new Error('“Show until” is before “Show from”');
        if (isNew) await S.db.insert('banners', o); else await S.db.update('banners', b.id, o); toast('Saved'); }]]);
  if (ok) location.hash = '#/banners?r=' + Date.now();
}
reg({ id: 'banners', title: 'Festive banners & deals', group: 'Stock', perm: 'inventory', icon: '🪔', async render(v) {
  const rows = await get('banners', { order: 'event_date' }); const t0 = today();
  const live = b => b.active && (!b.show_from || b.show_from <= t0) && (!b.show_to || b.show_to >= t0);
  v.append(panel(['Banners on the website home page', h('span', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: () => bannerEditor(null) }, '+ Festival banner'), h('button', { class: 'btn sm o', type: 'button', onclick: () => bannerEditor(null, { kind: 'deal', theme: 'plain', emoji: '🏷️', active: true, sort: 0, link: '#/offers' }) }, '+ Daily deal'))],
    h('p', { class: 'sm mut' }, 'Schedule festival banners with a countdown and a daily deals strip. Festival dates (Eid, Janmashtami and others) depend on the moon and region: check them each year.'),
    table([{ k: 'kind', label: 'Type', v: b => b.kind === 'deal' ? 'Deal' : 'Festival' }, { k: 'title', label: 'Title', v: b => b.emoji + ' ' + b.title }, { k: 'theme', label: 'Look' }, { k: 'event_date', label: 'Festival date', v: b => b.event_date ? fd(b.event_date) : '' },
      { k: 'win', label: 'Shown', v: b => (b.show_from ? fd(b.show_from) : 'now') + ' → ' + (b.show_to ? fd(b.show_to) : 'no end') }, { k: 'kit_festival', label: 'Kit' }, { k: 'st', label: 'Status', render: b => pill(live(b) ? 'showing now' : (b.active ? 'scheduled / ended' : 'off'), live(b) ? 'ok' : '') }], rows, { name: 'banners', onrow: b => bannerEditor(b), empty: 'No banners yet.' })));
} });

// ---------------- Night summary ----------------
reg({ id: 'night', title: 'Night summary', group: 'Overview', perm: 'reports', icon: '🌙', async render(v, qs) {
  const d = (qs && qs.get('d')) || today();
  const [inv, orders, pays, exps, ledger, items] = await Promise.all([get('invoices', { gte: { at: d + 'T00:00:00+05:30' }, lte: { at: d + 'T23:59:59+05:30' } }), get('orders', { order: 'created_at', desc: true, limit: 1000 }), get('payments', { eq: { at: d } }), get('expenses', { eq: { at: d } }), get('ledger'), get('items')]);
  const live = inv.filter(i => i.status !== 'cancelled' && ist(i.at) === d), by = m => live.filter(i => i.payment_mode === m);
  const placed = orders.filter(o => ist(o.created_at) === d && o.status !== 'cancelled'), deliv = orders.filter(o => o.status === 'delivered' && ist(o.updated_at || o.created_at) === d), cancelled = orders.filter(o => o.status === 'cancelled' && ist(o.updated_at || o.created_at) === d);
  const cod = deliv.filter(o => o.payment === 'cod'), upi = deliv.filter(o => o.payment !== 'cod'), upiOpen = orders.filter(o => o.payment !== 'cod' && !o.payment_verified && o.status !== 'cancelled');
  const given = sum(ledger.filter(l => l.kind === 'credit_sale' && l.at === d), l => l.amount), got = -sum(ledger.filter(l => l.kind === 'payment' && l.at === d), l => l.amount);
  const dues = {}; ledger.forEach(l => dues[l.customer_id] = (dues[l.customer_id] || 0) + Number(l.amount)); const out = sum(Object.values(dues).filter(x => x > 0), x => x);
  const pin = pays.filter(p => p.direction === 'in'), cashExp = sum(exps.filter(e => e.mode === 'cash'), e => e.amount);
  const cashIn = sum(by('cash'), i => i.total) + sum(cod, o => o.total) + sum(pin.filter(p => p.mode === 'cash'), p => p.amount), cashNet = cashIn - cashExp;
  const upiIn = sum(by('upi'), i => i.total) + sum(upi.filter(o => o.payment_verified), o => o.total) + sum(pin.filter(p => p.mode === 'upi'), p => p.amount);
  const low = items.filter(i => i.active !== false && i.track_stock && Number(i.stock_qty) <= Number(i.reorder_level)).sort((a, b) => Number(a.stock_qty) - Number(b.stock_qty));
  const rated = orders.filter(o => o.rating && o.rated_at && ist(o.rated_at) === d), avg = rated.length ? sum(rated, o => o.rating) / rated.length : null;
  const lines = [`Ganesh Bhandar · Night summary · ${fd(d)}`, `Counter bills: ${live.length} · ${rs(sum(live, i => i.total))}`, `Online: ${placed.length} placed (${rs(sum(placed, o => o.total))}), ${deliv.length} delivered, ${cancelled.length} cancelled`,
    `Cash in: ${rs(cashIn)} · cash expenses ${rs(cashExp)} · cash in hand (est.) ${rs(cashNet)}`, `UPI in: ${rs(upiIn)} · UPI orders not yet verified: ${upiOpen.length}`, `Udhaar given ${rs(given)} · collected ${rs(got)} · total outstanding ${rs(out)}`, `Low stock items: ${low.length}${low.length ? ' (' + low.slice(0, 5).map(i => i.name).join(', ') + ')' : ''}`];
  v.append(h('div', { class: 'tools noprint' }, h('label', { class: 'sm' }, 'Date ', h('input', { class: 'inp sm', type: 'date', value: d, max: today(), onchange: e => { if (e.target.value) location.hash = '#/night?d=' + e.target.value; } })),
    h('button', { class: 'btn sm o', type: 'button', onclick: () => navigator.clipboard.writeText(lines.join('\n')).then(() => toast('Summary copied'), () => toast('Could not copy')) }, 'Copy summary'), h('button', { class: 'btn sm o', type: 'button', onclick: () => window.print() }, 'Print')),
    h('div', { class: 'cards' }, kpi('Counter sales', rs(sum(live, i => i.total)), `${live.length} bills`, 'good'), kpi('Online placed', placed.length, rs(sum(placed, o => o.total))), kpi('Online delivered', deliv.length, rs(sum(deliv, o => o.total))),
      kpi('Cash in hand (est.)', rs(cashNet), `cash in ${rs(cashIn)} − expenses ${rs(cashExp)}`, cashNet >= 0 ? 'good' : 'bad'), kpi('UPI received', rs(upiIn), upiOpen.length ? `${upiOpen.length} UPI orders unverified` : 'all verified', upiOpen.length ? 'warn' : 'good'),
      kpi('Udhaar given today', rs(given), `collected ${rs(got)}`, given > got ? 'warn' : ''), kpi('Udhaar outstanding', rs(out), `${Object.values(dues).filter(x => x > 0).length} customers`, out ? 'warn' : ''), kpi('Low stock', low.length, 'at or below reorder level', low.length ? 'bad' : ''),
      kpi('Delivery rating today', avg == null ? '—' : avg.toFixed(1) + ' ★', `${rated.length} ratings`)),
    h('div', { class: 'grid2' }, panel('Money by type (bills)', table([{ k: 'm', label: 'Mode' }, { k: 'n', label: 'Bills', num: true }, { k: 't', label: 'Amount', num: true, money: true }], ['cash', 'upi', 'credit', 'card', 'mixed'].map(m => ({ m: ({ cash: 'Cash', upi: 'UPI', credit: 'Udhaar', card: 'Card', mixed: 'Mixed' })[m], n: by(m).length, t: sum(by(m), i => i.total) })).filter(r => r.n), { name: 'night-modes', empty: 'No bills this day.' })),
      panel(['Low stock', h('a', { href: '#/inventory?f=low', class: 'sm' }, 'Open')], low.length ? table([{ k: 'name', label: 'Item' }, { k: 'stock_qty', label: 'Stock', num: true }, { k: 'reorder_level', label: 'Reorder at', num: true }], low, { name: 'night-low', limit: 10 }) : h('p', { class: 'mut' }, 'Nothing is low.'))),
    upiOpen.length ? panel(['UPI orders waiting for payment check', h('a', { href: '#/utr', class: 'sm' }, 'Match with bank statement')], h('p', { class: 'sm' }, upiOpen.slice(0, 10).map(o => `${o.order_no} ${rs(o.total)}${o.payment_ref ? ' (UTR ' + o.payment_ref + ')' : ' (no UTR)'}`).join(' · '))) : null);
} });

// ---------------- UTR matching (no payment gateway: you paste your bank / UPI statement) ----------------
const AMT = /(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{1,2}|\d{1,7})(?![\d])/gi;
function amountsIn(line, refs) { let s = line; refs.forEach(r => { s = s.split(r).join(' '); }); s = s.replace(/\b\d{1,2}[-/ .](?:\d{1,2}|[A-Za-z]{3})[-/ .]\d{2,4}\b/g, ' '); const out = []; let m; AMT.lastIndex = 0; while ((m = AMT.exec(s))) { const n = Number(m[1].replace(/,/g, '')); if (n > 0 && n < 1e7) out.push(n); } return out; }
reg({ id: 'utr', title: 'Payment check (UTR)', group: 'Sales', perm: 'orders', icon: '🔎', async render(v) {
  const orders = await get('orders', { order: 'created_at', desc: true, limit: 600 });
  const upi = orders.filter(o => o.payment !== 'cod' && o.status !== 'cancelled');
  const open = upi.filter(o => !o.payment_verified), done = upi.filter(o => o.payment_verified);
  const ta = h('textarea', { class: 'inp', id: 'utr_txt', rows: 8, maxlength: 200000, placeholder: 'Paste your bank or UPI app statement here (copy the credit lines). Each line should have the UTR / reference number and the amount.', 'aria-label': 'Bank statement text' });
  const file = h('input', { type: 'file', accept: '.csv,.txt', 'aria-label': 'Upload statement', onchange: async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 2e6) return toast('File too big (max 2 MB)'); ta.value = (await f.text()).slice(0, 200000); run(); } });
  const out = h('div'); let matches = [];
  const run = () => {
    out.textContent = ''; const text = ta.value, lines = text.split(/\r?\n/).filter(l => l.trim());
    const refCount = {}; upi.forEach(o => { const r = String(o.payment_ref || '').toUpperCase(); if (r) refCount[r] = (refCount[r] || 0) + 1; });
    const rows = open.map(o => { const ref = String(o.payment_ref || '').toUpperCase(); if (!ref) return { o, st: 'noutr', note: 'No UTR entered by the customer', amts: [] };
      if (refCount[ref] > 1) return { o, st: 'dup', note: 'Same UTR is typed on ' + refCount[ref] + ' orders. Check by hand.', amts: [] };
      const li = lines.find(l => l.toUpperCase().includes(ref)); if (!li) return { o, st: 'miss', note: text ? 'Not found in the statement' : '', amts: [] };
      const amts = amountsIn(li, [ref]); const okAmt = amts.some(a => Math.abs(a - Number(o.total)) < 0.51); return { o, st: okAmt ? 'match' : 'amt', note: okAmt ? 'UTR and amount match' : 'UTR found, but amount ' + (amts.length ? 'differs: ' + amts.slice(0, 3).map(rs).join(', ') : 'not seen'), amts, line: li }; });
    matches = rows.filter(r => r.st === 'match');
    const used = new Set(open.map(o => String(o.payment_ref || '').toUpperCase()).filter(Boolean).concat(done.map(o => String(o.payment_ref || '').toUpperCase()).filter(Boolean)));
    const extra = []; lines.forEach(l => { (l.match(/\b\d{12}\b/g) || []).forEach(r => { if (!used.has(r)) extra.push({ ref: r, amts: amountsIn(l, [r]).slice(0, 2), line: l.trim().slice(0, 120) }); }); });
    out.append(h('div', { class: 'cards' }, kpi('Waiting for check', open.length, 'UPI orders not verified yet', open.length ? 'warn' : 'good'), kpi('Matched', matches.length, 'UTR + amount agree', matches.length ? 'good' : ''), kpi('Needs a look', rows.filter(r => r.st === 'amt' || r.st === 'dup').length, 'amount differs or UTR reused', 'warn'), kpi('Already verified', done.length, 'earlier')),
      panel(['Orders', matches.length ? h('button', { class: 'btn sm', type: 'button', onclick: async () => { if (!await confirmDlg('Mark matched orders as paid?', `${matches.length} order(s) where the UTR and the amount both match your statement.`)) return; let n = 0, bad = 0;
        for (const r of matches) { try { await S.db.rpc('set_payment_verified', { p_order_no: r.o.order_no, p_ok: true, p_ref: r.o.payment_ref || '' }); n++; } catch (e) { bad++; } } toast(`${n} marked paid${bad ? ', ' + bad + ' failed' : ''}`); location.hash = '#/utr?r=' + Date.now(); } }, `Mark ${matches.length} matched as paid`) : null],
        table([{ k: 'o', label: 'Order', v: r => r.o.order_no }, { k: 'c', label: 'Customer', v: r => r.o.name }, { k: 'tot', label: 'Total', num: true, money: true, v: r => Number(r.o.total) }, { k: 'ref', label: 'UTR typed', v: r => r.o.payment_ref || '—' },
          { k: 'st', label: 'Result', render: r => pill(r.st === 'match' ? '✓ match' : r.st === 'amt' ? '⚠ check amount' : r.st === 'dup' ? '⚠ duplicate UTR' : r.st === 'miss' ? 'not in statement' : 'no UTR', r.st === 'match' ? 'ok' : (r.st === 'amt' || r.st === 'dup') ? 'warn' : ''), v: r => r.note }, { k: 'n', label: 'Note', v: r => r.note },
          { k: 'a', label: '', noexport: true, render: r => h('button', { type: 'button', class: 'btn sm o', onclick: async () => { if (!await confirmDlg('Mark as paid?', `${r.o.order_no} · ${rs(r.o.total)} · ${r.o.name}`)) return; try { await S.db.rpc('set_payment_verified', { p_order_no: r.o.order_no, p_ok: true, p_ref: r.o.payment_ref || '' }); toast('Marked paid'); location.hash = '#/utr?r=' + Date.now(); } catch (e) { toast(e.message); } } }, 'Mark paid') }],
          rows, { name: 'utr-check', empty: 'Every UPI order is already verified.' })),
      extra.length ? panel('Money in the statement with no order', h('p', { class: 'sm mut' }, 'These 12-digit references are not typed on any order. They may be walk-in UPI payments or customers who forgot to enter the UTR.'),
        table([{ k: 'ref', label: 'Reference' }, { k: 'amt', label: 'Amount', v: r => r.amts.map(rs).join(' / ') }, { k: 'line', label: 'Statement line' }], extra, { name: 'unmatched-credits', limit: 100 })) : null);
  };
  v.append(panel('Check UPI payments against your statement', h('p', { class: 'sm' }, 'Customers type the UTR when they pay by UPI. Paste your bank/UPI statement here (or upload a CSV/text file). The page matches UTR and amount on your device; nothing is sent anywhere. You then mark the matched orders as paid.'),
    ta, h('div', { class: 'row' }, file, h('button', { class: 'btn', type: 'button', onclick: run }, 'Match now'))), out);
  run();
} });

// ---------------- Delivery-boy view (role “delivery”) ----------------
const pinOf = n => { const m = String(n || '').match(/q=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/); return m ? m[1] + ',' + m[2] : ''; };
reg({ id: 'delivery', title: 'My deliveries', group: 'Sales', perm: 'delivery', icon: '🛵', async render(v) {
  const draw = async () => {
    const list = (await S.db.rpc('my_deliveries', {})) || [];
    v.textContent = '';
    const todo = list.filter(o => o.status !== 'delivered'), done = list.filter(o => o.status === 'delivered');
    const cash = sum(todo.filter(o => o.payment === 'cod'), o => o.total);
    v.append(h('div', { class: 'cards' }, kpi('To deliver', todo.length, 'assigned to you', todo.length ? 'warn' : 'good'), kpi('Cash to collect', rs(cash), 'cash on delivery orders'), kpi('Delivered (24h)', done.length, '')),
      h('p', { class: 'sm mut' }, 'This page refreshes every 30 seconds. Tap Navigate to open the map, Call to phone the customer.'));
    const card = o => { const a = o.address || {}, addr = `${a.line1 || ''}${a.landmark ? ', ' + a.landmark : ''}, ${a.area || ''} ${a.pincode || ''}`, pin = pinOf(o.notes);
      const dest = pin || encodeURIComponent(`${a.line1 || ''}, ${a.area || ''}, Siliguri ${a.pincode || ''}`);
      const pay = o.payment === 'cod' ? `Collect ${rs(o.total)} cash` : (o.payment_verified ? 'Paid by UPI: nothing to collect' : `UPI: ask customer to pay ${rs(o.total)} (check phone)`);
      return h('article', { class: 'panel' }, h('div', { class: 'row sb' }, h('b', null, o.order_no), pill(o.status === 'delivered' ? 'delivered' : o.status === 'out_for_delivery' ? 'on the way' : 'packed', o.status === 'delivered' ? 'ok' : 'warn')),
        h('p', null, h('b', null, o.name), ' · ', o.slot || ''), h('p', null, addr), o.notes ? h('p', { class: 'banner' }, 'Note: ' + o.notes) : null, h('p', { class: 'b' }, pay),
        h('ul', { class: 'sm' }, (o.items || []).map(i => h('li', null, `${i.name}${i.size ? ' (' + i.size + ')' : ''} × ${i.qty}`))),
        h('div', { class: 'row' }, h('a', { class: 'btn o', href: 'tel:+91' + String(o.phone).replace(/\D/g, '').slice(-10) }, '📞 Call'), h('a', { class: 'btn o', target: '_blank', rel: 'noopener noreferrer', href: 'https://www.google.com/maps/dir/?api=1&destination=' + dest }, '🧭 Navigate'),
          o.status === 'packed' ? h('button', { class: 'btn', type: 'button', onclick: async e => { e.target.disabled = true; try { await S.db.rpc('delivery_set_status', { p_order_no: o.order_no, p_status: 'out_for_delivery' }); toast('Marked on the way'); draw(); } catch (x) { e.target.disabled = false; toast(x.message); } } }, '🛵 Start delivery') : null,
          o.status !== 'delivered' ? h('button', { class: 'btn y', type: 'button', onclick: async e => { if (!await confirmDlg('Mark delivered?', `${o.order_no} · ${pay}`)) return; try { await S.db.rpc('delivery_set_status', { p_order_no: o.order_no, p_status: 'delivered' }); toast('Delivered. Thank you!'); draw(); } catch (x) { toast(x.message); } } }, '✅ Delivered') : null)); };
    v.append(todo.length ? h('div', { class: 'cards' }, todo.map(card)) : h('div', { class: 'empty' }, 'No orders assigned to you right now.'), done.length ? panel('Delivered in the last 24 hours', h('div', null, done.map(o => h('p', { class: 'sm' }, `${o.order_no} · ${o.name} · ${rs(o.total)}`)))) : null);
  };
  await draw();
  const t = setInterval(() => { if (location.hash.startsWith('#/delivery')) draw().catch(() => { }); else clearInterval(t); }, 30000);
} });

// ---------------- Branches ----------------
async function branchEditor(b) {
  const f = form([{ k: 'name', label: 'Branch name', req: true, max: 60 }, { k: 'address', label: 'Address', max: 200, wide: true }, { k: 'phone', label: 'Phone', max: 20 }, { k: 'is_default', label: 'Main branch (used for new online orders)', type: 'check' }, { k: 'active', label: 'Active', type: 'check', val: true }], b || { active: true });
  if (await dialog(b ? 'Edit branch' : 'New branch', [f, h('p', { class: 'mut sm' }, 'Each online order is stamped with the branch. Stock is still kept for the whole shop; per-branch stock is not part of this version.')], [['Cancel', 'ghost', null], ['Save', '', async () => { const o = f.read();
    if (o.is_default) { for (const x of await get('branches')) if (x.is_default && (!b || x.id !== b.id)) await S.db.update('branches', x.id, { is_default: false }); }
    if (b) await S.db.update('branches', b.id, o); else await S.db.insert('branches', o); toast('Saved'); }]])) location.hash = '#/branches?r=' + Date.now();
}
reg({ id: 'branches', title: 'Branches', group: 'Admin', perm: 'staff', icon: '🏬', async render(v) {
  const rows = await get('branches');
  v.append(panel(['Shop branches', h('button', { class: 'btn sm', type: 'button', onclick: () => branchEditor(null) }, '+ Branch')], h('p', { class: 'sm mut' }, 'Add a second shop or godown here. Orders are tagged with the main branch today; per-branch stock and reports can be added later without changing your data.'),
    table([{ k: 'name', label: 'Branch' }, { k: 'address', label: 'Address' }, { k: 'phone', label: 'Phone' }, { k: 'is_default', label: 'Main', v: b => b.is_default ? 'yes' : '' }, { k: 'active', label: 'Active', v: b => b.active ? 'yes' : 'no' }], rows, { name: 'branches', onrow: branchEditor })));
} });
})();
