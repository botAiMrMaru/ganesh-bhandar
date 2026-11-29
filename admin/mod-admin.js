/* Staff & roles, settings (GST, delivery, coupons), audit log, backup. Server-side: staff/settings/coupons/audit are protected by RLS + has_perm(). */
'use strict';
(() => {
const { h, rs, today, fdt, toast, S, can, dialog, confirmDlg, form, table, panel, pill, reg, get, download, clean } = GB;
const AREAS = ['inventory', 'purchases', 'pos', 'sales', 'crm', 'payments', 'accounts', 'reports', 'orders', 'import', 'audit', 'staff', 'delivery'];
const AREA_TXT = { inventory: 'Stock & items', purchases: 'Suppliers & POs', pos: 'POS billing', sales: 'Bills', crm: 'Customers & udhaar', payments: 'Payments', accounts: 'Expenses, daybook, settings', reports: 'Reports & profit', orders: 'Online orders', import: 'Tally import', audit: 'Audit log', staff: 'Staff & roles', delivery: 'Delivery view (own orders only)' };
const ROLE_TXT = { owner: 'Owner (everything)', manager: 'Manager (all except staff)', cashier: 'Cashier (POS, bills, customers, payments, orders)', stock: 'Stock keeper (items, purchases, orders)', delivery: 'Delivery boy (sees only the orders assigned to them; can mark out for delivery / delivered)' };

reg({ id: 'staff', title: 'Staff & roles', group: 'Admin', perm: 'staff', icon: '🔐', async render(v) {
  const list = await S.db.rpc('staff_list', {});
  const matrix = h('div', { class: 'tw' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Area'), Object.keys(GBDB.PERMS).map(r => h('th', null, r)))),
    h('tbody', null, AREAS.map(a => h('tr', null, h('td', null, AREA_TXT[a]), Object.keys(GBDB.PERMS).map(r => h('td', { class: 'num' }, GBDB.PERMS[r].includes(a) ? '✓' : '—')))))));
  const add = async () => {
    const f = form([{ k: 'email', label: 'Their sign-up e-mail', req: true, type: 'email', max: 120 }, { k: 'name', label: 'Name', req: true, max: 60 }, { k: 'role', label: 'Role', type: 'select', opts: Object.entries(ROLE_TXT), val: 'cashier' }]);
    if (await dialog('Add staff', [h('p', { class: 'mut sm' }, 'The person must first sign up (free) on the shop website with this e-mail. Then add them here.'), f], [['Cancel', 'ghost', null], ['Add', '', async () => { const o = f.read(); await S.db.rpc('add_staff', { p_email: o.email, p_role: o.role, p_name: o.name }); toast('Added'); }]])) location.hash = '#/staff?r=' + Date.now();
  };
  const edit = async s => {
    if (S.db.mode === 'local') return toast('Staff accounts need the cloud backend.');
    const f = form([{ k: 'name', label: 'Name', max: 60 }, { k: 'role', label: 'Role', type: 'select', opts: Object.entries(ROLE_TXT) }, { k: 'active', label: 'Active (can sign in to back office)', type: 'check' }], s);
    if (await dialog('Staff · ' + (s.email || s.name), f, [['Cancel', 'ghost', null], ['Save', '', async () => { const o = f.read(); await S.db.update('staff', s.user_id, { name: o.name, role: o.role, active: o.active }); toast('Saved'); }]])) location.hash = '#/staff?r=' + Date.now();
  };
  v.append(panel(['Staff', h('button', { class: 'btn sm', type: 'button', onclick: add }, '+ Add staff')],
    S.db.mode === 'local' ? h('p', { class: 'banner warn' }, 'Local mode: only this device can open the back office. Connect the cloud backend (SETUP.md) to give staff their own logins.') : null,
    table([{ k: 'name', label: 'Name' }, { k: 'email', label: 'E-mail' }, { k: 'role', label: 'Role', render: s => pill(s.role, s.role === 'owner' ? 'ok' : 'info') }, { k: 'active', label: 'Status', v: s => s.active ? 'active' : 'blocked' }], list, { name: 'staff', onrow: edit })),
    panel('What each role can do (checked on the server)', matrix, h('p', { class: 'mut sm' }, 'An owner cannot remove or demote their own owner role, so the shop is never locked out.')));
} });


async function bankPanel() {
  const b = Object.assign({ pay_to: 'GANESH BHANDAR', account_name: 'Ganesh Bhandar', bank_name: 'Axis Bank', account_no: '', ifsc: '' }, (await GB.settings('bank')) || {});
  const fb = form([{ k: 'pay_to', label: 'Pay to (shown with the QR)', max: 80 }, { k: 'account_name', label: 'Account holder', max: 80 }, { k: 'bank_name', label: 'Bank name', max: 60 }, { k: 'account_no', label: 'Account number (signed-in customers only)', max: 20 }, { k: 'ifsc', label: 'IFSC (signed-in customers only)', max: 15 }], b);
  return panel('Bank details (private)', fb, h('p', { class: 'sm mut' }, 'Shown only to customers who are signed in, at checkout. Not published on the public website. Do not put MID, TID or helpdesk numbers here.'), h('button', { class: 'btn', type: 'button', onclick: async () => { try { const o = fb.read(); o.ifsc = String(o.ifsc || '').toUpperCase(); await S.db.upsert('settings', [{ key: 'bank', value: o }]); GB.cache.settings = null; toast('Saved'); } catch (e) { toast(e.message); } } }, 'Save bank'));
}
reg({ id: 'settings', title: 'Settings & coupons', group: 'Admin', perm: 'accounts', icon: '⚙️', async render(v) {
  const gst = (await GB.settings('gst')) || { scheme: 'composition', composition_rate: 1 };
  const del = (await GB.settings('delivery')) || Object.assign({ fee: 25, free_above: 299, min_order: 99 }, (S.shop && S.shop.delivery) || {});
  const fg = form([{ k: 'scheme', label: 'GST scheme', type: 'select', opts: [['composition', 'Composition (Bill of Supply, no tax on bill)'], ['regular', 'Regular (Tax Invoice with CGST/SGST)']] }, { k: 'composition_rate', label: 'Composition rate % (on turnover)', type: 'number', min: 0, step: 0.25 }], gst);
  const fd2 = form([{ k: 'fee', label: 'Delivery fee ₹', type: 'number', min: 0 }, { k: 'free_above', label: 'Free delivery above ₹', type: 'number', min: 0 }, { k: 'min_order', label: 'Minimum order ₹', type: 'number', min: 0 }], del);
  const save = (key, f, keep) => async () => { try { const o = Object.assign({}, keep || {}, f.read()); await S.db.upsert('settings', [{ key, value: o }]); GB.cache.settings = null; toast('Saved'); } catch (e) { toast(e.message); } };
  const biz = Object.assign({ gstin: '' }, (await GB.settings('business')) || {});
  const fbz = form([{ k: 'gstin', label: 'GSTIN (leave empty if you have none; it is then not shown anywhere)', max: 15, ph: '19ABCDE1234F1Z5', re: /^([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/, reMsg: 'Enter the 15-character GSTIN or leave empty' }], biz);
  const saveBiz = async () => { try { const o = fbz.read(); o.gstin = String(o.gstin || '').toUpperCase().replace(/\s/g, ''); await S.db.upsert('settings', [{ key: 'business', value: o }]); GB.cache.settings = null; toast(o.gstin ? 'GSTIN saved (it will print on bills)' : 'No GSTIN: nothing is printed on bills or shown on the website'); } catch (e) { toast(e.message); } };
  const areaTxt = (Array.isArray(del.areas) ? del.areas : []).map(a => [a.name, a.fee, a.free_above, a.min_order, a.lat, a.lon, a.radius_km].join(' | ')).join('\n');
  const fa = form([{ k: 'areas', label: 'One area per line: Name | fee ₹ | free above ₹ | minimum order ₹ | latitude | longitude | radius km', type: 'textarea', max: 2500, wide: true }], { areas: areaTxt });
  const saveAreas = async () => { try {
    const list = String(fa.read().areas || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(c => c[0]).slice(0, 40).map(c => { const n = x => (x === '' || x == null || isNaN(Number(x)) ? null : Number(x)); const a = { name: clean(c[0], 40) };
      [['fee', 1], ['free_above', 2], ['min_order', 3], ['lat', 4], ['lon', 5], ['radius_km', 6]].forEach(([k, i]) => { const v = n(c[i]); if (v != null) { if (v < 0) throw new Error(a.name + ': numbers cannot be negative'); a[k] = v; } });
      if (a.lat != null && (a.lat < 5 || a.lat > 38 || a.lon == null)) throw new Error(a.name + ': check latitude and longitude'); return a; });
    const cur = (await GB.settings('delivery')) || {}; await S.db.upsert('settings', [{ key: 'delivery', value: Object.assign({}, cur, { areas: list }) }]); GB.cache.settings = null; toast(`Saved ${list.length} delivery areas`); } catch (e) { toast(e.message); } };
  const coupons = await get('coupons');
  const loy = Object.assign({ on: true, points_per_100: 1, rupee_per_point: 1, min_redeem: 50, max_redeem_pct: 10, referral_bonus: 50 }, (await GB.settings('loyalty')) || {});
  const fl = form([{ k: 'on', label: 'Ganesh Bhandar Points on', type: 'check' }, { k: 'points_per_100', label: 'Points per ₹100 (delivered orders)', type: 'number', min: 0 }, { k: 'rupee_per_point', label: '₹ value of 1 point', type: 'number', min: 0 },
    { k: 'min_redeem', label: 'Min points to use', type: 'number', min: 0 }, { k: 'max_redeem_pct', label: 'Max % of order paid by points', type: 'number', min: 0 }, { k: 'referral_bonus', label: 'Refer-a-neighbour bonus (points, both)', type: 'number', min: 0 }], loy);
  const saveLoy = async () => { try { const o = Object.assign({}, loy, fl.read()); if (o.max_redeem_pct > 50) throw new Error('Max 50%'); await S.db.upsert('settings', [{ key: 'loyalty', value: o }]); GB.cache.settings = null; toast('Saved'); } catch (e) { toast(e.message); } };
  const rid = (await GB.settings('riders')) || [];
  const fr = form([{ k: 'list', label: 'Delivery riders – one per line: Name, mobile', type: 'textarea', max: 1000, wide: true }], { list: (Array.isArray(rid) ? rid : []).map(r => r.name + (r.phone ? ', ' + r.phone : '')).join('\n') });
  const saveRid = async () => { try { const list = String(fr.read().list || '').split('\n').map(l => l.split(',')).map(([n, p]) => ({ name: String(n || '').trim().slice(0, 40), phone: String(p || '').replace(/\D/g, '').slice(-10) })).filter(r => r.name).slice(0, 30);
    await S.db.upsert('settings', [{ key: 'riders', value: list }]); GB.cache.settings = null; toast(`Saved ${list.length} riders`); } catch (e) { toast(e.message); } };
  const cform = async c => { const f = form([{ k: 'code', label: 'Code (A-Z, 0-9)', req: true, max: 15, re: /^[A-Z0-9]{3,15}$/, reMsg: '3-15 capital letters/numbers' }, { k: 'type', label: 'Type', type: 'select', opts: [['flat', '₹ off'], ['pct', '% off']] },
    { k: 'value', label: 'Value', type: 'number', req: true, min: 0.01 }, { k: 'min_total', label: 'Min cart ₹', type: 'number', min: 0 }, { k: 'max_off', label: 'Max discount ₹ (for %)', type: 'number', min: 0 }, { k: 'active', label: 'Active', type: 'check', val: true }], c || { active: true });
    if (await dialog(c ? 'Edit coupon' : 'New coupon', f, [['Cancel', 'ghost', null], ...(c ? [['Delete', 'red', async () => { if (!await confirmDlg('Delete coupon?', c.code)) return false; await S.db.remove('coupons', c.code); }]] : []), ['Save', '', async () => { const o = f.read(); o.code = String(o.code).toUpperCase(); if (o.type === 'pct' && o.value > 90) throw new Error('Max 90%'); await S.db.upsert('coupons', [o]); }]])) location.hash = '#/settings?r=' + Date.now(); };
  v.append(panel('GSTIN (optional)', fbz, h('p', { class: 'mut sm' }, 'No GSTIN is printed on bills or shown on the website unless you enter one here.'), h('button', { class: 'btn', type: 'button', onclick: saveBiz }, 'Save GSTIN')),
    panel('GST scheme', fg, h('p', { class: 'mut sm' }, 'Composition dealers must print “Bill of Supply” and cannot collect tax.'), h('button', { class: 'btn', type: 'button', onclick: save('gst', fg) }, 'Save GST scheme')),
    panel('Delivery (default for all areas)', fd2, h('button', { class: 'btn', type: 'button', onclick: save('delivery', fd2, del) }, 'Save delivery')),
    panel('Delivery areas: fee, free-delivery limit and map position', fa, h('p', { class: 'mut sm' }, 'Each area can have its own fee, free-above limit and minimum order. Latitude/longitude/radius place the area on the map so “Use my location” can find it (the starting values are approximate: check them and adjust). Leave a number empty to use the default above.'), h('button', { class: 'btn', type: 'button', onclick: saveAreas }, 'Save areas')),
    panel('Ganesh Bhandar Points & referrals', fl, h('p', { class: 'sm mut' }, 'Tiers: Silver (0), Gold (300 lifetime points, 1.25×), Platinum (1000, 1.5×). Points are given only when an order is delivered.'), h('button', { class: 'btn', type: 'button', onclick: saveLoy }, 'Save points')),
    panel('Delivery riders', fr, h('button', { class: 'btn', type: 'button', onclick: saveRid }, 'Save riders')),
    await bankPanel(),
    panel(['Coupons', h('button', { class: 'btn sm', type: 'button', onclick: () => cform() }, '+ Coupon')], table([{ k: 'code', label: 'Code' }, { k: 'type', label: 'Type' }, { k: 'value', label: 'Value', num: true }, { k: 'min_total', label: 'Min ₹', num: true }, { k: 'max_off', label: 'Max ₹', num: true }, { k: 'active', label: 'Active', v: c => c.active ? 'yes' : 'no' }], coupons, { name: 'coupons', onrow: cform, empty: 'No coupons in the database yet. The website uses the ones in shop.json until you add them here.' })),
    panel('Shop details', h('p', { class: 'sm' }, 'Name, address, phone, hours and FAQ are in the website file shop.json. The UPI QR is on the checkout page. Bank account number and IFSC are stored privately and shown only to signed-in customers at checkout.')));
} });

reg({ id: 'audit', title: 'Audit log', group: 'Admin', perm: 'audit', icon: '🛡️', async render(v) {
  const rows = await get('audit_log', { order: 'at', desc: true, limit: 2000 });
  const who = {}; if (can('staff')) try { (await S.db.rpc('staff_list', {})).forEach(s => who[s.user_id] = s.name || s.email); } catch (e) { }
  v.append(panel('Every change is recorded by the database (cannot be edited)', table([{ k: 'at', label: 'When', v: r => fdt(r.at) }, { k: 'actor', label: 'Who', v: r => who[r.actor] || (r.actor ? String(r.actor).slice(0, 8) : 'system') }, { k: 'action', label: 'Action' }, { k: 'entity', label: 'Table' }, { k: 'entity_id', label: 'Record' }, { k: 'd', label: 'Details', v: r => JSON.stringify(r.details || {}).slice(0, 140) }],
    rows, { name: 'audit-log', limit: 300, onrow: r => dialog('Change ' + r.action + ' · ' + r.entity, h('pre', { class: 'sm' }, JSON.stringify(r.details || {}, null, 1).slice(0, 6000))) })));
} });

reg({ id: 'backup', title: 'Backup & export', group: 'Data', perm: 'accounts', icon: '💾', async render(v) {
  const T = ['items', 'batches', 'customers', 'ledger', 'suppliers', 'purchase_orders', 'invoices', 'payments', 'expenses', 'coupons', 'settings', 'orders', 'import_log', 'kits', 'banners', 'branches', 'subscriptions'];
  const exp = async () => { const o = { app: 'ganesh-bhandar-backoffice', at: new Date().toISOString(), mode: S.db.mode, tables: {} }; for (const t of T) { try { o.tables[t] = await get(t); } catch (e) { o.tables[t] = { error: e.message }; } }
    download(new Blob([JSON.stringify(o)], { type: 'application/json' }), `gb-backup-${today()}.json`); toast('Backup downloaded. Keep it private.'); };
  const restore = h('input', { type: 'file', accept: '.json', hidden: true, onchange: async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 20e6) return toast('Too big');
    let o; try { o = JSON.parse(await f.text()); } catch (x) { return toast('Not a backup file'); } if (o.app !== 'ganesh-bhandar-backoffice' || !o.tables) return toast('Not a Ganesh Bhandar backup');
    if (!await confirmDlg('Restore backup?', 'This replaces the data on this device with the backup from ' + fdt(o.at) + '.')) return;
    const clean2 = {}; for (const t of T) if (Array.isArray(o.tables[t])) clean2[t] = o.tables[t]; S.db.importAll(clean2); toast('Restored'); location.hash = '#/dash'; } });
  const expX = async () => { const X = await GB.loadLib('xlsx'), wb = X.utils.book_new(), cell = x => (x == null ? '' : typeof x === 'object' ? JSON.stringify(x).slice(0, 32000) : typeof x === 'string' ? x.slice(0, 32000) : x);
    for (const t of T) { let rows = []; try { rows = await get(t); } catch (e) { continue; } if (!rows.length) continue; const keys = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
      X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([keys].concat(rows.map(r => keys.map(k => cell(r[k]))))), t.slice(0, 30)); }
    download(new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `gb-backup-${today()}.xlsx`); toast('Excel backup downloaded. Keep it private.'); };
  GB.backupJSON = exp; GB.backupXLSX = expX;
  v.append(panel('Backup', h('p', { class: 'sm' }, 'One tap: download all shop data (items, customers, bills, orders, kits, settings…) as one private file. Every table can also be exported to CSV/Excel from its own page.'), h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: exp }, 'Download backup (.json)'), h('button', { class: 'btn o', type: 'button', onclick: expX }, 'Download backup (.xlsx)'))),
    S.db.mode === 'local' ? panel('Restore (this device)', restore, h('button', { class: 'btn o', type: 'button', onclick: () => restore.click() }, 'Restore from backup…'),
      h('button', { class: 'btn red', type: 'button', onclick: async () => { if (await confirmDlg('Erase all local data?', 'Download a backup first. This cannot be undone.')) { S.db.wipe(); location.reload(); } } }, 'Erase local data')) : null);
} });
})();
