/* Ganesh Bhandar back office: data layer.
   Two backends with the same API:
   - Cloud: the shop's own Supabase project (RLS + RPCs in supabase/schema.sql enforce every rule server-side).
   - Local: this device only (browser storage), for trying the back office before the cloud is connected. */
'use strict';
window.GBDB = (() => {
  const KEYS = { coupons: 'code', settings: 'key', staff: 'user_id' };
  const keyOf = t => KEYS[t] || 'id';
  const PERMS = {
    owner: ['inventory', 'purchases', 'pos', 'sales', 'crm', 'payments', 'accounts', 'reports', 'orders', 'import', 'audit', 'staff'],
    manager: ['inventory', 'purchases', 'pos', 'sales', 'crm', 'payments', 'accounts', 'reports', 'orders', 'import', 'audit'],
    cashier: ['pos', 'sales', 'crm', 'payments', 'orders'],
    stock: ['inventory', 'purchases', 'orders'],
    delivery: ['delivery']
  };
  const uuid = () => crypto.randomUUID();
  const r2 = n => Math.round(Number(n || 0) * 100) / 100;
  const istDate = (d = new Date()) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);

  // ---------------- Cloud (Supabase) ----------------
  function cloud(sb) {
    const fail = e => { if (e) throw new Error(e.message || String(e)); };
    return {
      mode: 'cloud', sb, PERMS,
      async list(t, o = {}) {
        let all = [], from = 0; const page = 1000, max = o.limit || 20000;
        for (;;) {
          let q = sb.from(t).select(o.select || '*');
          if (o.eq) for (const k in o.eq) q = q.eq(k, o.eq[k]);
          if (o.gte) for (const k in o.gte) q = q.gte(k, o.gte[k]);
          if (o.lte) for (const k in o.lte) q = q.lte(k, o.lte[k]);
          if (o.order) q = q.order(o.order, { ascending: !o.desc });
          const { data, error } = await q.range(from, Math.min(from + page, max) - 1); fail(error);
          all = all.concat(data); if (data.length < page || all.length >= max) break; from += page;
        }
        return all;
      },
      async insert(t, rows) { const { data, error } = await sb.from(t).insert(rows).select(); fail(error); return data; },
      async update(t, id, patch) { const { data, error } = await sb.from(t).update(patch).eq(keyOf(t), id).select(); fail(error); if (!data.length) throw new Error('Not allowed or not found'); return data[0]; },
      async upsert(t, rows, key) { const { data, error } = await sb.from(t).upsert(rows, { onConflict: key || keyOf(t) }).select(); fail(error); return data; },
      async remove(t, id) { const { error } = await sb.from(t).delete().eq(keyOf(t), id); fail(error); },
      async rpc(n, a) { const { data, error } = await sb.rpc(n, a); fail(error); return data; },
      async role() { const { data, error } = await sb.rpc('my_role'); fail(error); return data; },
      async log() { /* audit rows are written by database triggers */ }
    };
  }

  // ---------------- Local (this device) ----------------
  function local() {
    const P = 'gbadm_';
    const rd = t => { try { return JSON.parse(localStorage.getItem(P + t) || '[]'); } catch (e) { return []; } };
    const wr = (t, a) => { try { localStorage.setItem(P + t, JSON.stringify(a)); } catch (e) { throw new Error('This device is out of storage space. Connect the cloud backend or export a backup.'); } };
    const now = () => new Date().toISOString();
    function audit(action, entity, id, details) {
      const a = rd('audit_log'); a.unshift({ id: a.length ? a[0].id + 1 : 1, at: now(), actor: 'local-owner', action, entity, entity_id: String(id || ''), details: details || {} });
      wr('audit_log', a.slice(0, 5000));
    }
    const DEF = { items: { unit: 'pcs', size: '', mrp: 0, price: 0, purchase_price: 0, gst_rate: 0, hsn: '', stock_qty: 0, reorder_level: 0, track_stock: false, online: true, tag: '', img: '', moq: '', note: '', sort: 0, active: true, name_hi: '', cat: 'other', barcode: null },
      customers: { phone: '', email: '', address: '', gstin: '', credit_limit: 0, kind: 'retail', source: 'counter', notes: '' },
      suppliers: { phone: '', email: '', gstin: '', address: '', opening_balance: 0, notes: '', source: 'manual' },
      purchase_orders: { status: 'draft', items: [], total: 0, paid: 0, notes: '', source: 'manual' }, ledger: { ref: '', note: '' }, expenses: { mode: 'cash', note: '' }, payments: { mode: 'cash', ref: '', note: '', party_name: '' } };
    const DATE_T = ['ledger', 'purchase_orders', 'payments', 'expenses', 'batches'];
    function prep(t, r) {
      const k = keyOf(t), o = Object.assign({}, DEF[t] || {}, r);
      if (!o[k]) o[k] = uuid();
      if (DATE_T.includes(t) && !o.at && t !== 'batches') o.at = istDate();
      if (!o.created_at) o.created_at = now();
      if (t === 'items') { if (!o.sku) throw new Error('SKU is required'); o.updated_at = now(); }
      return o;
    }
    function uniq(t, a) {
      if (t === 'items') { const s = new Set(); for (const r of a) { if (s.has(r.sku)) throw new Error('Duplicate SKU: ' + r.sku); s.add(r.sku); } const b = new Set(); for (const r of a) if (r.barcode) { if (b.has(r.barcode)) throw new Error('Duplicate barcode: ' + r.barcode); b.add(r.barcode); } }
      if (t === 'purchase_orders') { const s = new Set(); for (const r of a) { if (s.has(r.po_no)) throw new Error('Duplicate PO no: ' + r.po_no); s.add(r.po_no); } }
      if (t === 'invoices') { const s = new Set(); for (const r of a) { if (s.has(r.inv_no)) throw new Error('Duplicate bill no: ' + r.inv_no); s.add(r.inv_no); } }
    }
    const api = {
      mode: 'local', PERMS,
      async list(t, o = {}) {
        let a = rd(t);
        if (o.eq) a = a.filter(r => Object.keys(o.eq).every(k => r[k] === o.eq[k]));
        if (o.gte) a = a.filter(r => Object.keys(o.gte).every(k => String(r[k]) >= String(o.gte[k])));
        if (o.lte) a = a.filter(r => Object.keys(o.lte).every(k => String(r[k]) <= String(o.lte[k])));
        if (o.order) a.sort((x, y) => (x[o.order] > y[o.order] ? 1 : x[o.order] < y[o.order] ? -1 : 0) * (o.desc ? -1 : 1));
        return o.limit ? a.slice(0, o.limit) : a;
      },
      async insert(t, rows) {
        rows = [].concat(rows).map(r => prep(t, r)); const a = rd(t).concat(rows); uniq(t, a); wr(t, a);
        rows.forEach(r => audit('insert', t, r[keyOf(t)], r)); return rows;
      },
      async update(t, id, patch) {
        const a = rd(t), k = keyOf(t), i = a.findIndex(r => r[k] === id); if (i < 0) throw new Error('Not found');
        const before = a[i]; a[i] = Object.assign({}, before, patch, t === 'items' ? { updated_at: now() } : {}); uniq(t, a); wr(t, a);
        audit('update', t, id, { before, after: a[i] });
        if (t === 'items' && (patch.price != null || patch.purchase_price != null || patch.mrp != null)
            && (before.price !== a[i].price || before.purchase_price !== a[i].purchase_price || before.mrp !== a[i].mrp)) {
          const ph = rd('price_history'); ph.unshift({ id: uuid(), at: now(), item_id: a[i].id, sku: a[i].sku, name: a[i].name, old_mrp: before.mrp, new_mrp: a[i].mrp, old_price: before.price, new_price: a[i].price, old_cost: before.purchase_price, new_cost: a[i].purchase_price }); wr('price_history', ph.slice(0, 5000));
        }
        return a[i];
      },
      async upsert(t, rows, key) {
        key = key || keyOf(t); const a = rd(t), out = [];
        for (const r of [].concat(rows)) {
          const i = a.findIndex(x => x[key] === r[key]);
          if (i >= 0) { const before = a[i]; a[i] = Object.assign({}, before, r); out.push(a[i]); audit('update', t, a[i][keyOf(t)], { before, after: a[i] }); }
          else { const n = prep(t, r); a.push(n); out.push(n); audit('insert', t, n[keyOf(t)], n); }
        }
        uniq(t, a); wr(t, a); return out;
      },
      async remove(t, id) { const a = rd(t), k = keyOf(t), r = a.find(x => x[k] === id); wr(t, a.filter(x => x[k] !== id)); audit('delete', t, id, r); },
      async role() { return 'owner'; },
      async log(action, entity, id, details) { audit(action, entity, id, details); },
      async rpc(n, a) {
        if (n === 'create_invoice') return createInvoice(a.p);
        if (n === 'receive_po') return receivePO(a.p_po);
        if (n === 'record_payment') return recordPayment(a.p);
        if (n === 'set_order_status') { const o = rd('orders'), x = o.find(r => r.order_no === a.p_order_no); if (!x) throw new Error('Order not found'); const from = x.status; x.status = a.p_status; x.status_log = (x.status_log || []).concat({ s: a.p_status, at: now() }); wr('orders', o); audit('set_status', 'orders', a.p_order_no, { from, to: a.p_status }); return null; }
        if (n === 'staff_list') return [{ user_id: 'local-owner', name: 'This device', role: 'owner', active: true, email: '(local mode)' }];
        if (n === 'add_staff') throw new Error('Staff accounts need the cloud backend. Connect Supabase first (see SETUP.md).');
        throw new Error('Unknown action ' + n);
      },
      exportAll() { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(P)) o[k.slice(P.length)] = rd(k.slice(P.length)); } return o; },
      importAll(o) { for (const k in o) if (/^[a-z_]+$/.test(k) && Array.isArray(o[k])) wr(k, o[k]); audit('restore_backup', 'all', '', { tables: Object.keys(o) }); },
      wipe() { Object.keys(localStorage).filter(k => k.startsWith(P)).forEach(k => localStorage.removeItem(k)); }
    };
    function settingsGet(k, d) { const s = rd('settings').find(x => x.key === k); return s ? s.value : d; }
    function fy(d) { const y = d.getFullYear() % 100, m = d.getMonth() + 1; return m >= 4 ? `${y}${y + 1}` : `${y - 1}${y}`; }
    function createInvoice(p) {
      if (!Array.isArray(p.items) || !p.items.length) throw new Error('Add at least one item.');
      const items = rd('items'), g = settingsGet('gst', { scheme: 'composition', composition_rate: 1 });
      let sub = 0, tax = 0, cost = 0; const lines = [];
      for (const it of p.items) {
        const q = Number(it.qty), r = Number(it.rate); if (!(q > 0) || !(r >= 0)) throw new Error('Bad quantity or rate');
        const itm = it.item_id ? items.find(x => x.id === it.item_id) : null;
        const amt = r2(q * r), gr = g.scheme === 'regular' && itm ? Number(itm.gst_rate) : 0;
        const taxable = r2(amt * 100 / (100 + gr));
        lines.push({ item_id: itm ? itm.id : null, sku: itm ? itm.sku : null, name: itm ? itm.name : String(it.name || '').slice(0, 120), hsn: itm ? itm.hsn : '', qty: q, unit: itm ? itm.unit : (it.unit || ''), rate: r, gst_rate: gr, amount: amt, taxable, tax: r2(amt - taxable), cost: r2(q * (itm ? Number(itm.purchase_price) : 0)) });
        sub += amt; tax += amt - taxable; cost += q * (itm ? Number(itm.purchase_price) : 0);
        if (itm) itm.stock_qty = r2(Number(itm.stock_qty) - q);
      }
      const disc = Number(p.discount || 0); if (disc < 0 || disc > sub) throw new Error('Bad discount');
      const tot = r2(sub - disc), mode = p.payment_mode || 'cash';
      const paid = mode === 'credit' ? Number(p.paid || 0) : (p.paid == null ? tot : Number(p.paid));
      if (paid < 0 || paid > tot + 0.001) throw new Error('Paid amount must be between 0 and the bill total.');
      const cust = p.customer_id ? rd('customers').find(c => c.id === p.customer_id) : null;
      if (paid < tot && !cust) throw new Error('Pick a customer for udhaar (credit) bills.');
      const d = p.at ? new Date(p.at) : new Date();
      const invs = rd('invoices'); const seq = (Number(localStorage.getItem('gbadm__seq') || 0) + 1); localStorage.setItem('gbadm__seq', seq);
      const inv = { id: uuid(), inv_no: p.inv_no || `GB/${fy(new Date(d.getTime() + 330 * 60000))}/${String(seq).padStart(5, '0')}`, at: d.toISOString(), customer_id: cust ? cust.id : null,
        customer_name: cust ? cust.name : (p.customer_name || 'Walk-in'), customer_phone: cust ? cust.phone : (p.customer_phone || ''), customer_gstin: cust ? cust.gstin : '', channel: p.channel || 'pos',
        items: lines, subtotal: r2(sub), discount: r2(disc), tax_total: r2(tax), total: tot, cost_total: r2(cost), payment_mode: mode, paid: r2(paid),
        status: paid >= tot ? 'paid' : paid > 0 ? 'partial' : 'unpaid', order_id: p.order_id || null, notes: String(p.notes || '').slice(0, 200) };
      if (invs.some(x => x.inv_no === inv.inv_no)) throw new Error('Duplicate bill no: ' + inv.inv_no);
      wr('items', items); invs.push(inv); wr('invoices', invs); audit('insert', 'invoices', inv.inv_no, { total: tot });
      const day = istDate(d);
      if (paid < tot) { const l = rd('ledger'); const due = new Date(d.getTime() + (p.due_days || 15) * 864e5); l.push({ id: uuid(), customer_id: cust.id, at: day, kind: 'credit_sale', amount: r2(tot - paid), ref: inv.inv_no, note: 'Udhaar on bill ' + inv.inv_no, due_date: istDate(due), created_at: now() }); wr('ledger', l); audit('insert', 'ledger', inv.inv_no, { amount: tot - paid }); }
      if (paid > 0) { const pm = rd('payments'); pm.push({ id: uuid(), at: day, direction: 'in', party_type: 'customer', party_id: cust ? cust.id : null, party_name: cust ? cust.name : 'Walk-in', amount: r2(paid), mode: ['credit', 'mixed'].includes(mode) ? 'cash' : mode, ref: inv.inv_no, note: 'Bill ' + inv.inv_no, created_at: now() }); wr('payments', pm); }
      return inv;
    }
    function receivePO(id) {
      const pos = rd('purchase_orders'), po = pos.find(x => x.id === id); if (!po) throw new Error('PO not found'); if (po.status === 'received') throw new Error('Already received');
      const items = rd('items'), b = rd('batches');
      for (const it of po.items) { const itm = items.find(x => x.id === it.item_id); if (!itm) continue;
        itm.stock_qty = r2(Number(itm.stock_qty) + Number(it.qty)); itm.purchase_price = Number(it.rate); itm.track_stock = true;
        b.push({ id: uuid(), item_id: itm.id, batch_no: it.batch_no || '', expiry: it.expiry || null, qty: Number(it.qty), purchase_price: Number(it.rate), po_id: po.id, received_at: now() }); }
      po.status = 'received'; po.received_at = now(); wr('items', items); wr('batches', b); wr('purchase_orders', pos); audit('receive_po', 'purchase_orders', po.po_no, {});
    }
    function recordPayment(p) {
      const amt = Number(p.amount); if (!(amt > 0)) throw new Error('Enter an amount');
      let cust = null;
      if (p.party_type === 'customer' && p.party_id) { cust = rd('customers').find(c => c.id === p.party_id); const l = rd('ledger'); l.push({ id: uuid(), customer_id: p.party_id, at: p.at || istDate(), kind: 'payment', amount: -amt, ref: p.ref || '', note: p.note || '', created_at: now() }); wr('ledger', l); }
      const pm = rd('payments'); const row = { id: uuid(), at: p.at || istDate(), direction: p.direction || 'in', party_type: p.party_type || 'customer', party_id: p.party_id || null, party_name: cust ? cust.name : (p.party_name || ''), amount: amt, mode: p.mode || 'cash', ref: p.ref || '', note: p.note || '', created_at: now() };
      pm.push(row); wr('payments', pm); audit('insert', 'payments', row.id, row);
    }
    return api;
  }
  return { cloud, local, PERMS, istDate, r2 };
})();
