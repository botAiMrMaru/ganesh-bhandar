/* Inventory (items, batches/expiry, low stock), suppliers, purchase orders */
'use strict';
(() => {
const { h, rs, num, today, fd, fdt, toast, S, can, dialog, form, table, kpi, panel, pill, reg, get, confirmDlg, download } = GB;
const CATS = [['staples', 'Atta, Rice, Sugar & Salt'], ['dals', 'Dals, Pulses & Grains'], ['oil', 'Oil & Ghee'], ['spices', 'Masala, Spices & Herbs'], ['dryfruits', 'Dry Fruits & Seeds'], ['snacks', 'Snacks, Biscuits & Sweets'], ['beverages', 'Tea, Coffee & Drinks'], ['grocery', 'Packaged Food, Sauces & Pickles'], ['household', 'Cleaning & Household'], ['personal', 'Personal Care & Health'], ['pooja', 'Pooja Samagri'], ['dairy', 'Milk, Butter, Cheese & Dairy'], ['daily', 'Daily Needs & General'], ['other', 'Other']];
const UNITS = ['pcs', 'kg', 'g', 'L', 'ml', 'pkt', 'box', 'tin', 'jar', 'bag', 'dozen', 'bottle', 'carton'];
const margin = i => Number(i.price) > 0 && Number(i.purchase_price) > 0 ? Math.round((Number(i.price) - Number(i.purchase_price)) / Number(i.price) * 1000) / 10 : null;
const ITEM_FIELDS = [
  { k: 'name', label: 'Item name', req: true, max: 120 }, { k: 'name_hi', label: 'Hindi name', max: 120 },
  { k: 'sku', label: 'SKU / item code', req: true, max: 60, re: /^[A-Za-z0-9._/-]{1,60}$/, reMsg: 'Letters, numbers, . _ / - only' }, { k: 'barcode', label: 'Barcode (EAN/UPC)', max: 40, re: /^[0-9A-Za-z-]{4,40}$/, reMsg: '4–40 letters/digits' },
  { k: 'cat', label: 'Category', type: 'select', opts: CATS }, { k: 'unit', label: 'Unit', type: 'select', opts: UNITS },
  { k: 'size', label: 'Pack size (e.g. 1 kg)', max: 30 }, { k: 'hsn', label: 'HSN code', max: 8, re: /^[0-9]{0,8}$/, reMsg: 'Digits only' },
  { k: 'purchase_price', label: 'Purchase price ₹', type: 'number', min: 0 }, { k: 'price', label: 'Selling price ₹', type: 'number', min: 0, req: true },
  { k: 'mrp', label: 'MRP ₹', type: 'number', min: 0 }, { k: 'gst_rate', label: 'GST %', type: 'select', opts: [0, 0.25, 3, 5, 12, 18, 28] },
  { k: 'stock_qty', label: 'Stock in hand', type: 'number' }, { k: 'reorder_level', label: 'Reorder level', type: 'number', min: 0 },
  { k: 'track_stock', label: 'Track stock (block online sale at 0)', type: 'check' }, { k: 'online', label: 'Show on website', type: 'check', val: true },
  { k: 'tag', label: 'Tag (e.g. bestseller)', max: 24 }, { k: 'img', label: 'Photo path or link', max: 200 },
  { k: 'moq', label: 'Wholesale MOQ note', max: 40 }, { k: 'note', label: 'Pack note', max: 120 },
  { k: 'slabs_txt', label: 'Bulk prices: “pieces:price” pairs, e.g. 5:90, 10:80 (leave empty for none)', max: 80, wide: true, ph: '5:90, 10:80' }];
const slabsText = s => (Array.isArray(s) ? s : []).map(x => x.min + ':' + x.price).join(', ');
function parseSlabs(txt, price) {
  const out = String(txt || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^(\d{1,2})\s*[:=]\s*(\d+(?:\.\d+)?)$/); if (!m) throw new Error('Bulk prices: write like 5:90, 10:80'); return { min: Number(m[1]), price: Number(m[2]) }; }).sort((a, b) => a.min - b.min);
  if (out.length > 4) throw new Error('Bulk prices: at most 4 steps');
  out.forEach((s, i) => { if (s.min < 2 || s.min > 20) throw new Error('Bulk prices: pieces must be from 2 to 20'); if (s.price <= 0 || s.price >= price) throw new Error('Bulk price must be lower than the selling price'); if (i && s.price >= out[i - 1].price) throw new Error('Bulk prices must fall as the pieces rise'); });
  return out;
}

function shopImgSrc(src) {
  src = String(src || '');
  if (!src) return '../img/p/cat-other.svg';
  if (/^https?:\/\//i.test(src) || src.startsWith('data:')) return src;
  return src.startsWith('../') ? src : '../' + src.replace(/^\//, '');
}
async function itemForm(it) {
  const f = form(ITEM_FIELDS, it ? Object.assign({}, it, { slabs_txt: slabsText(it.slabs) }) : { unit: 'pcs', cat: 'other', online: true, gst_rate: 0 });
  const preview = h('img', { class: 'item-photo-preview', alt: 'Product photo', width: 160, height: 160, src: shopImgSrc(it && it.img) });
  const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', id: 'itemPhoto', class: 'sr' });
  const status = h('p', { class: 'mut sm' }, S.db && S.db.mode === 'cloud'
    ? 'Upload a photo you took in the shop (JPG, PNG or WebP, under 5 MB). It replaces the picture on the website after you press Save. Only shop staff with inventory access can upload.'
    : 'Photo upload is available when the back office is connected to the cloud. You can still paste a photo path in the field above.');
  file.addEventListener('change', async () => {
    const fl = file.files && file.files[0];
    if (!fl) return;
    if (!/^image\/(jpeg|png|webp)$/.test(fl.type)) return toast('Please choose a JPG, PNG or WebP photo');
    if (fl.size > 5 * 1024 * 1024) return toast('Please choose a photo under 5 MB');
    if (!S.db || S.db.mode !== 'cloud' || !S.db.sb) return toast('Photo upload needs the cloud back office');
    const sku = (document.getElementById('f_sku') && document.getElementById('f_sku').value) || (it && it.sku) || '';
    if (!sku) return toast('Fill in the SKU first, then add a photo');
    const ext = fl.type === 'image/png' ? 'png' : (fl.type === 'image/webp' ? 'webp' : 'jpg');
    const safe = String(sku).replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 60);
    const path = safe + '-' + Date.now() + '.' + ext;
    toast('Uploading photo…');
    const { error } = await S.db.sb.storage.from('product-photos').upload(path, fl, { upsert: true, contentType: fl.type, cacheControl: '3600' });
    if (error) return toast(error.message || 'Upload failed');
    const { data } = S.db.sb.storage.from('product-photos').getPublicUrl(path);
    const url = data && data.publicUrl;
    if (!url) return toast('Upload finished but no photo link was returned');
    if (url.length > 200) return toast('The photo link is too long. Try a shorter SKU.');
    const inp = document.getElementById('f_img'); if (inp) inp.value = url;
    preview.src = url;
    toast('Photo ready. Press Save to keep it on the website.');
  });
  const photoBox = h('div', { class: 'photo-upload' },
    h('h3', { class: 'sm' }, 'Product photo'),
    preview,
    h('div', { class: 'row' }, h('label', { class: 'btn sm o', for: 'itemPhoto' }, 'Upload or replace photo'), file),
    status);
  return dialog(it ? 'Edit item' : 'New item', [f, photoBox, h('p', { class: 'mut sm' }, 'Margin = (selling − purchase) ÷ selling. Selling price may not be above MRP on the website. A selling price of 0 is flagged “Needs price” and stays off the website until you set a price (if “Show on website” is on, it then appears automatically).')], [['Cancel', 'ghost', null], ['Save', '', async () => {
    const o = f.read(); if (o.mrp && o.price > o.mrp) throw new Error('Selling price is above MRP'); if (!o.mrp) o.mrp = o.price; if (!o.barcode) o.barcode = null; if (!o.price) { o.price = 0; o.note = 'needs price'; } else if (o.note === 'needs price') o.note = '';
    o.slabs = parseSlabs(o.slabs_txt, o.price || 0); delete o.slabs_txt;
    o.gst_rate = Number(o.gst_rate); ['purchase_price', 'stock_qty', 'reorder_level'].forEach(k => o[k] = o[k] || 0);
    return it ? S.db.update('items', it.id, o) : (await S.db.insert('items', o))[0]; }]]);
}
GB.itemForm = itemForm;

reg({ id: 'inventory', title: 'Inventory', group: 'Stock', perm: 'inventory', icon: '📦', async render(v, q) {
  const tab = q.get('t') || 'items', flt = q.get('f') || '';
  const [items, batches] = await Promise.all([get('items'), get('batches')]);
  const tabs = h('div', { class: 'steps' }, [['items', 'Stock items'], ['batches', 'Batches & expiry'], ['valuation', 'Stock valuation']].map(([k, l]) => h('a', { href: '#/inventory?t=' + k }, h('span', { class: tab === k ? 'on' : '' }, l))));
  v.append(tabs, h('div', { class: 'tools noprint' }, h('button', { class: 'btn sm', type: 'button', onclick: () => GB.scanStock && GB.scanStock() }, '📷 Scan barcode'), h('a', { class: 'btn sm o', href: '#/bulkprice' }, 'Bulk prices'), h('a', { class: 'btn sm o', href: '#/labels' }, 'Price labels'), h('a', { class: 'btn sm ghost', href: '#/expiry' }, 'Expiry dates'), h('a', { class: 'btn sm ghost', href: '#/stockcsv' }, 'Stock from CSV')));
  if (tab === 'items') {
    const low = items.filter(i => i.track_stock && Number(i.stock_qty) <= Number(i.reorder_level));
    const needs = items.filter(i => !Number(i.price) || Number(i.price) <= 0 || i.note === 'needs price');
    v.append(h('div', { class: 'cards' },
      kpi('Items', items.length),
      h('a', { href: '#/inventory?f=low', class: 'plain' }, kpi('Low stock', low.length, 'reorder now', low.length ? 'bad' : '')),
      h('a', { href: '#/inventory?f=needs', class: 'plain' }, kpi('Needs price', needs.length, 'hidden from the shop until priced', needs.length ? 'warn' : '')),
      kpi('Not tracked', items.filter(i => !i.track_stock).length, 'stock not counted yet', 'warn'),
      kpi('Avg margin', (() => { const m = items.map(margin).filter(x => x != null); return m.length ? (m.reduce((a, b) => a + b, 0) / m.length).toFixed(1) + '%' : '—'; })(), 'where purchase price known')));
    const rows = flt === 'low' ? low : flt === 'needs' ? needs : flt ? items.filter(i => i.sku === flt || i.barcode === flt) : items;
    v.append(table([{ k: 'sku', label: 'SKU' }, { k: 'barcode', label: 'Barcode' }, { k: 'name', label: 'Item' }, { k: 'cat', label: 'Category' }, { k: 'unit', label: 'Unit' },
      { k: 'stock_qty', label: 'Stock', num: true, v: i => Number(i.stock_qty), render: i => i.track_stock ? h('span', { class: Number(i.stock_qty) <= Number(i.reorder_level) ? 'pill bad' : '' }, num(i.stock_qty)) : pill('not tracked') },
      { k: 'reorder_level', label: 'Reorder', num: true, v: i => Number(i.reorder_level) }, { k: 'purchase_price', label: 'Purchase', num: true, money: true, v: i => Number(i.purchase_price) },
      { k: 'price', label: 'Sell', num: true, money: true, v: i => Number(i.price), render: i => (!Number(i.price) || i.note === 'needs price') ? pill('Needs price', 'warn') : rs(i.price) }, { k: 'mrp', label: 'MRP', num: true, money: true, v: i => Number(i.mrp) },
      { k: 'margin', label: 'Margin %', num: true, v: margin }, { k: 'gst_rate', label: 'GST %', num: true }, { k: 'online', label: 'Web', v: i => i.online ? 'Yes' : 'No' }],
      rows, { name: 'stock-items', onrow: async i => { if (await itemForm(i)) location.hash = '#/inventory?r=' + Date.now(); },
        tools: [h('a', { class: 'btn sm ' + (flt===''?'':'o'), href: '#/inventory' }, 'All'), h('a', { class: 'btn sm ' + (flt==='low'?'':'o'), href: '#/inventory?f=low' }, 'Low stock'), h('a', { class: 'btn sm ' + (flt==='needs'?'':'o'), href: '#/inventory?f=needs' }, 'Needs price'), h('button', { class: 'btn sm', type: 'button', onclick: async () => { if (await itemForm()) location.hash = '#/inventory?r=' + Date.now(); } }, '+ New item'),
          h('button', { class: 'btn sm o', type: 'button', onclick: () => adjust(items) }, 'Stock adjust'),
          h('button', { class: 'btn sm o', type: 'button', onclick: () => exportSite(items) }, 'Export products.json')] }));
  } else if (tab === 'batches') {
    const soon = GBDB.istDate(new Date(Date.now() + 30 * 864e5)), td = today(), nm = id => (items.find(i => i.id === id) || {}).name || '?';
    v.append(table([{ k: 'item', label: 'Item', v: b => nm(b.item_id) }, { k: 'batch_no', label: 'Batch' }, { k: 'qty', label: 'Qty', num: true, v: b => Number(b.qty) },
      { k: 'purchase_price', label: 'Cost', num: true, money: true, v: b => Number(b.purchase_price) }, { k: 'received_at', label: 'Received', v: b => fd(b.received_at) },
      { k: 'expiry', label: 'Expiry', v: b => b.expiry || '', render: b => b.expiry ? pill(fd(b.expiry) + (b.expiry < td ? ' · EXPIRED' : b.expiry <= soon ? ' · soon' : ''), b.expiry < td ? 'bad' : b.expiry <= soon ? 'warn' : 'ok') : '—' }],
      batches, { name: 'batches', sort: 'expiry', tools: h('button', { class: 'btn sm', type: 'button', onclick: async () => { if (await batchForm(items)) location.hash = '#/inventory?t=batches&r=' + Date.now(); } }, '+ Add batch'), empty: 'Batches are created when you receive a purchase order, or add one here.' }));
  } else {
    const tr = items.filter(i => i.track_stock);
    const cost = tr.reduce((s, i) => s + Math.max(0, Number(i.stock_qty)) * Number(i.purchase_price), 0), sell = tr.reduce((s, i) => s + Math.max(0, Number(i.stock_qty)) * Number(i.price), 0), mrp = tr.reduce((s, i) => s + Math.max(0, Number(i.stock_qty)) * Number(i.mrp), 0);
    v.append(h('div', { class: 'cards' }, kpi('At purchase cost', rs(cost), 'stock × purchase price', 'good'), kpi('At selling price', rs(sell)), kpi('At MRP', rs(mrp)), kpi('Potential gross profit', rs(sell - cost))),
      table([{ k: 'name', label: 'Item' }, { k: 'stock_qty', label: 'Qty', num: true, v: i => Number(i.stock_qty) }, { k: 'purchase_price', label: 'Cost', num: true, money: true, v: i => Number(i.purchase_price) },
        { k: 'val', label: 'Value @cost', num: true, money: true, v: i => Math.max(0, Number(i.stock_qty)) * Number(i.purchase_price) }, { k: 'sval', label: 'Value @sell', num: true, money: true, v: i => Math.max(0, Number(i.stock_qty)) * Number(i.price) }],
      tr, { name: 'stock-valuation', sort: 'val', desc: true, foot: { val: cost, sval: sell }, empty: 'Turn on “Track stock” for items (or import a Tally Stock Summary) to see valuation.' }));
  }
} });
async function adjust(items) {
  const f = form([{ k: 'item', label: 'Item', type: 'select', opts: items.slice().sort((a, b) => a.name.localeCompare(b.name)).map(i => [i.id, `${i.name} (now ${num(i.stock_qty)})`]) }, { k: 'mode', label: 'Type', type: 'select', opts: [['set', 'Set counted stock to'], ['add', 'Add (+)'], ['sub', 'Remove (−) damage / expiry']] }, { k: 'qty', label: 'Quantity', type: 'number', req: true, min: 0 }, { k: 'why', label: 'Reason', max: 80, req: true }]);
  const r = await dialog('Stock adjustment', f, [['Cancel', 'ghost', null], ['Save', '', async () => { const o = f.read(), it = items.find(i => i.id === o.item); const n = o.mode === 'set' ? o.qty : o.mode === 'add' ? Number(it.stock_qty) + o.qty : Number(it.stock_qty) - o.qty;
    await S.db.update('items', it.id, { stock_qty: n, track_stock: true }); await S.db.log('stock_adjust', 'items', it.sku, { from: it.stock_qty, to: n, reason: o.why }); toast('Stock updated'); }]]);
  if (r) location.hash = '#/inventory?r=' + Date.now();
}
async function batchForm(items) {
  const f = form([{ k: 'item_id', label: 'Item', type: 'select', opts: items.map(i => [i.id, i.name]) }, { k: 'batch_no', label: 'Batch no', max: 40 }, { k: 'expiry', label: 'Expiry date', type: 'date' }, { k: 'qty', label: 'Qty', type: 'number', req: true, min: 0 }, { k: 'purchase_price', label: 'Cost ₹', type: 'number', min: 0 }]);
  return dialog('Add batch', f, [['Cancel', 'ghost', null], ['Save', '', async () => { const o = f.read(); o.expiry = o.expiry || null; o.purchase_price = o.purchase_price || 0; return S.db.insert('batches', o); }]]);
}
function exportSite(items) {
  const cats = CATS.filter(c => c[0] !== 'other').map(([id, name]) => ({ id, name }));
  const products = items.filter(i => i.online && i.active !== false && Number(i.price) > 0).map(i => ({ id: i.sku, cat: i.cat, name: i.name, name_hi: i.name_hi, size: i.size, mrp: Number(i.mrp) || Number(i.price), price: Number(i.price), stock: !i.track_stock || Number(i.stock_qty) > 0, tag: i.tag, img: i.img || 'img/p/placeholder.svg', moq: i.moq, note: i.note }));
  download(new Blob([JSON.stringify({ _readme: 'Exported from Ganesh Bhandar Back Office. Merge the products array into site/products.json (keep categories, combos, pairs).', products }, null, 1)], { type: 'application/json' }), 'products-export.json');
  toast('Downloaded products-export.json (no purchase prices included)');
}

// ---------------- Suppliers ----------------
const SUP_FIELDS = [{ k: 'name', label: 'Supplier name', req: true, max: 100 }, { k: 'phone', label: 'Phone', max: 20 }, { k: 'email', label: 'Email', max: 120 }, { k: 'gstin', label: 'GSTIN', max: 15, re: /^[0-9]{2}[A-Z0-9]{13}$/, reMsg: '15-character GSTIN' }, { k: 'address', label: 'Address', max: 240 }, { k: 'opening_balance', label: 'Opening balance payable ₹', type: 'number' }, { k: 'notes', label: 'Notes', type: 'textarea' }];
reg({ id: 'suppliers', title: 'Suppliers', group: 'Stock', perm: 'purchases', icon: '🚚', async render(v) {
  const [sup, pos, pays] = await Promise.all([get('suppliers'), get('purchase_orders'), can('accounts') || can('payments') ? get('payments', { eq: { party_type: 'supplier' } }) : []]);
  const bal = s => Number(s.opening_balance || 0) + pos.filter(p => p.supplier_id === s.id && p.status === 'received').reduce((a, p) => a + Number(p.total), 0) - pays.filter(p => p.party_id === s.id).reduce((a, p) => a + Number(p.amount), 0);
  const edit = async s => { const f = form(SUP_FIELDS, s || {}); if (await dialog(s ? 'Edit supplier' : 'New supplier', f, [['Cancel', 'ghost', null], ['Save', '', async () => { const o = f.read(); o.opening_balance = o.opening_balance || 0; return s ? S.db.update('suppliers', s.id, o) : S.db.insert('suppliers', o); }]])) location.hash = '#/suppliers?r=' + Date.now(); };
  v.append(table([{ k: 'name', label: 'Supplier' }, { k: 'phone', label: 'Phone' }, { k: 'gstin', label: 'GSTIN' }, { k: 'pos', label: 'POs', num: true, v: s => pos.filter(p => p.supplier_id === s.id).length }, { k: 'bal', label: 'Payable', num: true, money: true, v: bal },
    { k: 'pay', label: '', noexport: true, render: s => (can('accounts') || can('payments')) ? h('button', { class: 'btn sm o', type: 'button', onclick: e => { e.stopPropagation(); GB.payDlg({ direction: 'out', party_type: 'supplier', party_id: s.id, party_name: s.name }); } }, 'Pay') : null }],
    sup, { name: 'suppliers', onrow: edit, tools: h('button', { class: 'btn sm', type: 'button', onclick: () => edit() }, '+ New supplier') }));
} });

// ---------------- Purchase orders ----------------
reg({ id: 'po', title: 'Purchase orders', group: 'Stock', perm: 'purchases', icon: '📥', async render(v) {
  const [pos, sup, items] = await Promise.all([get('purchase_orders', { order: 'at', desc: true }), get('suppliers'), get('items')]);
  const sn = id => (sup.find(s => s.id === id) || {}).name || '—';
  v.append(table([{ k: 'po_no', label: 'PO no' }, { k: 'at', label: 'Date', v: p => fd(p.at) }, { k: 'sup', label: 'Supplier', v: p => sn(p.supplier_id) }, { k: 'n', label: 'Lines', num: true, v: p => (p.items || []).length },
    { k: 'total', label: 'Total', num: true, money: true, v: p => Number(p.total) }, { k: 'status', label: 'Status', render: p => pill(p.status, { draft: '', ordered: 'info', received: 'ok', cancelled: 'bad' }[p.status]) },
    { k: 'act', label: '', noexport: true, render: p => p.status !== 'received' && p.status !== 'cancelled' ? h('button', { class: 'btn sm', type: 'button', onclick: async e => { e.stopPropagation(); if (!await confirmDlg('Receive goods?', `Adds stock for ${(p.items || []).length} lines and records batches.`)) return; await S.db.rpc('receive_po', { p_po: p.id }); toast('Stock received'); location.hash = '#/po?r=' + Date.now(); } }, 'Receive') : null }],
    pos, { name: 'purchase-orders', onrow: p => p.status === 'received' ? null : poForm(p, sup, items), tools: h('button', { class: 'btn sm', type: 'button', onclick: () => poForm(null, sup, items) }, '+ New PO') }));
} });
async function poForm(po, sup, items) {
  if (!sup.length) return toast('Add a supplier first');
  const lines = po ? JSON.parse(JSON.stringify(po.items || [])) : [];
  const hd = form([{ k: 'po_no', label: 'PO number', req: true, max: 40, val: 'PO-' + today().replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 5).toUpperCase() }, { k: 'supplier_id', label: 'Supplier', type: 'select', opts: sup.map(s => [s.id, s.name]) }, { k: 'at', label: 'Date', type: 'date', val: today() }, { k: 'status', label: 'Status', type: 'select', opts: ['draft', 'ordered', 'cancelled'] }, { k: 'notes', label: 'Notes', type: 'textarea' }], po || {});
  const lt = h('div');
  const sel = h('select', { class: 'inp', 'aria-label': 'Item' }, items.slice().sort((a, b) => a.name.localeCompare(b.name)).map(i => h('option', { value: i.id }, i.name)));
  const draw = () => { lt.textContent = ''; lt.append(h('table', null, h('thead', null, h('tr', null, ['Item', 'Qty', 'Rate ₹', 'Batch', 'Expiry', ''].map(x => h('th', null, x)))), h('tbody', null, lines.map((l, i) => h('tr', null, h('td', null, l.name),
    ...[['qty', 'number'], ['rate', 'number'], ['batch_no', 'text'], ['expiry', 'date']].map(([k, t]) => h('td', null, h('input', { class: 'inp sm', type: t, value: l[k] || '', step: 'any', min: 0, onchange: e => { l[k] = t === 'number' ? Number(e.target.value) : GB.clean(e.target.value, 40); draw(); } }))),
    h('td', null, h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { lines.splice(i, 1); draw(); } }, '✕')))))), h('p', { class: 'b' }, 'Total ' + rs(lines.reduce((s, l) => s + Number(l.qty || 0) * Number(l.rate || 0), 0)))); };
  draw();
  await dialog(po ? 'Edit PO' : 'New purchase order', [hd, h('h3', { class: 'sm', style: null }, 'Lines'), h('div', { class: 'row' }, sel, h('button', { class: 'btn sm', type: 'button', onclick: () => { const it = items.find(i => i.id === sel.value); lines.push({ item_id: it.id, name: it.name, qty: 1, rate: Number(it.purchase_price) || 0, batch_no: '', expiry: '' }); draw(); } }, '+ Add line')), lt],
    [['Cancel', 'ghost', null], ['Save', '', async () => { const o = hd.read(); if (!lines.length) throw new Error('Add at least one line'); if (lines.some(l => !(l.qty > 0))) throw new Error('Every line needs a quantity');
      o.items = lines; o.total = GBDB.r2(lines.reduce((s, l) => s + l.qty * l.rate, 0)); return po ? S.db.update('purchase_orders', po.id, o) : S.db.insert('purchase_orders', o); }]]).then(r => { if (r) location.hash = '#/po?r=' + Date.now(); });
}
})();
