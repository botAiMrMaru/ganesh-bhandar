/* Tally import: Excel/CSV exports (Stock Summary, List of Accounts / ledgers, Day Book) and Tally XML (masters + vouchers, Stock Summary report).
   Flow: choose file -> detect -> map columns -> preview (new / update / duplicate / error) -> import -> import log. Runs fully in the browser; the file never leaves this device except as rows saved to the shop's own database. */
'use strict';
(() => {
const { h, rs, num, today, fd, fdt, toast, S, can, dialog, table, panel, pill, reg, get, loadLib, clean } = GB;
const MAXB = 15 * 1024 * 1024;
const normName = s => String(s || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim();
const slug = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'ITEM';
function pnum(v) { // "1,23,456.50 Dr", "(500)", "-25", "25 kg", "50.00/kg"
  if (v == null || v === '') return { n: null }; if (typeof v === 'number') return { n: v };
  let s = String(v).trim(); const neg = /^\(.*\)$/.test(s) || /^-/.test(s); const dc = /\bdr\b/i.test(s) ? 'Dr' : /\bcr\b/i.test(s) ? 'Cr' : '';
  const unit = (s.match(/[\d.,]\s*([A-Za-z]+)\s*$/) || [])[1] || (s.match(/\/\s*([A-Za-z]+)/) || [])[1] || '';
  const m = s.replace(/,/g, '').match(/\d+(\.\d+)?/); if (!m) return { n: null }; return { n: Number(m[0]) * (neg ? -1 : 1), dc, unit: unit && !/^(dr|cr)$/i.test(unit) ? unit.toLowerCase() : '' };
}
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function pdate(v) {
  if (v == null || v === '') return null; if (v instanceof Date) return GBDB.istDate(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10);
  const s = String(v).trim(); let m;
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3})[A-Za-z]*[-/. ,]*(\d{2,4})$/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${String(MON[m[2].toLowerCase()] || 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}
const CAT_GUESS = [[/milk|butter(?! paper)|cheese|paneer|panner|khowa|dahi|curd|milkmaid|amul gold|amul tazza|amul taaza|amul cream|everyday milk/i, 'dairy'], [/ghee|oil|tel\b/i, 'oil'], [/dal|pulse|rajma|chana|moong|masoor|arhar|toor|urad/i, 'dals'], [/masala|spice|haldi|mirch|jeera|dhania|elaichi|posto|hing|turmeric|chilli|coriander|cumin/i, 'spices'],
  [/kaju|badam|almond|cashew|dry ?fruit|magaj|kishmish|raisin|pista|walnut|akhrot/i, 'dryfruits'], [/atta|maida|suji|besan|rice|chawal|sugar|cheeni|flour|salt|poha/i, 'staples'], [/biscuit|namkeen|snack|chips|bhujia|noodle|maggi/i, 'snacks'],
  [/tea|chai|coffee|drink|juice|cola/i, 'beverages'], [/soap|shampoo|paste|cream|hair|tooth/i, 'personal'], [/detergent|cleaner|vim|harpic|lizol|surf|phenyl|broom/i, 'household'], [/sauce|jam|achar|pickle|noodle|maggi|pasta|honey|vinegar|oats/i, 'grocery'], [/agarbatti|dhoop|kapoor|camphor|diya|pooja|roli|kumkum|sindoor|chandan|puja|hawan|moli|batti/i, 'pooja']];
const guessCat = (name, grp) => { const s = name + ' ' + (grp || ''); for (const [re, c] of CAT_GUESS) if (re.test(s)) return c; return 'daily'; };

// ---------- targets & header synonyms ----------
const TARGETS = {
  stock_items: { label: 'Stock items (Stock Summary / List of Stock Items)', fields: [
    ['name', 'Item name *', ['particulars', 'name of item', 'stock item', 'item name', 'name', 'item', 'description']], ['sku', 'Item code / alias', ['alias', 'item code', 'code', 'sku', 'part no', 'part number']], ['barcode', 'Barcode', ['barcode', 'ean', 'upc']],
    ['group', 'Stock group / category', ['under', 'group', 'stock group', 'parent', 'category']], ['unit', 'Unit', ['units', 'unit', 'uom', 'base units']], ['qty', 'Quantity (closing/opening)', ['closing balance quantity', 'closing quantity', 'quantity', 'qty', 'opening quantity', 'closing qty', 'opening balance quantity']],
    ['rate', 'Purchase / cost rate', ['closing balance rate', 'rate', 'cost', 'opening rate', 'purchase rate', 'closing rate']], ['value', 'Value', ['closing balance value', 'value', 'amount', 'closing value', 'opening value']],
    ['price', 'Selling price', ['selling price', 'standard selling price', 'sale rate', 'sales price', 'price']], ['mrp', 'MRP', ['mrp', 'mrp rate']], ['gst_rate', 'GST rate %', ['gst rate', 'igst rate', 'tax rate', 'gst %', 'rate of tax', 'gst']], ['hsn', 'HSN/SAC', ['hsn', 'hsn/sac', 'hsn code', 'hsn sac']]] },
  parties: { label: 'Ledgers / parties (List of Accounts)', fields: [
    ['name', 'Ledger / party name *', ['particulars', 'name of ledger', 'ledger name', 'ledger', 'name', 'party name', 'account']], ['group', 'Group (Sundry Debtors / Creditors)', ['under', 'group', 'parent', 'group name']],
    ['opening', 'Opening balance', ['opening balance', 'opening', 'balance', 'closing balance']], ['drcr', 'Dr / Cr', ['dr/cr', 'dr cr', 'type']], ['debit', 'Debit amount', ['debit', 'debit amount']], ['credit', 'Credit amount', ['credit', 'credit amount']],
    ['address', 'Address', ['address', 'mailing address', 'address 1']], ['phone', 'Mobile / phone', ['mobile', 'mobile no', 'phone', 'phone no', 'contact', 'ledger mobile', 'telephone']], ['email', 'E-mail', ['email', 'e-mail']],
    ['gstin', 'GSTIN/UIN', ['gstin', 'gstin/uin', 'gst no', 'gst number', 'party gstin']], ['state', 'State', ['state', 'state name']]] },
  vouchers: { label: 'Vouchers (Day Book: sales / purchase / receipt / payment)', fields: [
    ['date', 'Date *', ['date', 'voucher date', 'vch date']], ['type', 'Voucher type *', ['vch type', 'voucher type', 'type', 'vch type name']], ['no', 'Voucher no', ['vch no', 'vch no.', 'voucher no', 'voucher number', 'number']],
    ['party', 'Party / particulars', ['particulars', 'party', 'party name', 'ledger', 'account']], ['debit', 'Debit amount', ['debit amount', 'debit', 'dr amount', 'debit amt']], ['credit', 'Credit amount', ['credit amount', 'credit', 'cr amount', 'credit amt']], ['amount', 'Amount', ['amount', 'value', 'total']]] }
};
function detectKind(headers, hint) {
  const hs = headers.map(normName).join(' | ');
  if (/vch|voucher/.test(hs) || /day ?book/.test(hint)) return 'vouchers';
  if (/under|group|gstin|ledger|mobile|opening balance/.test(hs) && !/quantity|qty|rate/.test(hs)) return 'parties';
  return 'stock_items';
}
function guessMap(kind, headers) {
  const m = {}, used = new Set(), hs = headers.map(x => normName(x));
  for (const [k, , syn] of TARGETS[kind].fields) {
    let best = -1; for (const s of syn) { const i = hs.findIndex((x, j) => !used.has(j) && x === normName(s)); if (i >= 0) { best = i; break; } }
    if (best < 0) for (const s of syn) { const i = hs.findIndex((x, j) => !used.has(j) && x && x.includes(normName(s))); if (i >= 0) { best = i; break; } }
    if (best >= 0) { m[k] = best; used.add(best); }
  }
  return m;
}

// ---------- spreadsheet / CSV ----------
async function readSheet(file) {
  const X = await loadLib('xlsx'); const buf = await file.arrayBuffer();
  const wb = X.read(buf, { type: 'array', cellDates: true, raw: false, codepage: 65001 });
  const ws = wb.Sheets[wb.SheetNames[0]]; const aoa = X.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true, blankrows: false });
  const title = aoa.slice(0, 8).map(r => r.join(' ')).join(' ').toLowerCase();
  // header row = first row (in the first 30) with >=2 known keywords
  const KW = ['particulars', 'name', 'quantity', 'qty', 'rate', 'value', 'under', 'group', 'opening', 'closing', 'date', 'vch', 'voucher', 'debit', 'credit', 'gstin', 'mobile', 'unit', 'hsn', 'mrp', 'alias', 'amount'];
  let hi = 0, best = 0;
  for (let i = 0; i < Math.min(30, aoa.length); i++) { const n = aoa[i].filter(c => typeof c === 'string' && KW.some(k => normName(c).split(' ').includes(k) || normName(c).startsWith(k))).length; if (n > best) { best = n; hi = i; } if (n >= 3) break; }
  const isSub = r => r && r.filter(c => /^(quantity|rate|value|qty|from|less than|per|disc.*|discount.*)$/i.test(String(c).trim())).length >= 2 && !r.some(c => /particulars|name/i.test(String(c)));
  if (hi > 0 && isSub(aoa[hi])) hi--;
  let headers = aoa[hi].map(c => clean(c, 60));
  // Tally Stock Summary has a 2-row header: "Particulars | Closing Balance" then "Quantity | Rate | Value"
  const nx = aoa[hi + 1] || []; let start = hi + 1;
  if (isSub(nx)) {
    let carry = ''; headers = headers.map((x, i) => { if (x) carry = x; const sub = clean(nx[i], 40); return sub ? (carry && !/particulars/i.test(carry) ? carry + ' ' + sub : sub) : x; }); start = hi + 2;
  }
  headers = headers.map((x, i) => x || 'Column ' + (i + 1));
  const rows = aoa.slice(start).filter(r => r.some(c => String(c).trim() !== '')).filter(r => !/^(grand )?total$/i.test(String(r[0]).trim()));
  return { format: /\.csv$/i.test(file.name) ? 'CSV' : 'Excel', headers, rows, hint: title, kind: detectKind(headers, title) };
}

// ---------- Tally XML ----------
async function readXml(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  let enc = 'utf-8'; if (buf[0] === 0xff && buf[1] === 0xfe) enc = 'utf-16le'; else if (buf[0] === 0xfe && buf[1] === 0xff) enc = 'utf-16be'; else if (buf[1] === 0 && buf[3] === 0) enc = 'utf-16le';
  let txt = new TextDecoder(enc).decode(buf).replace(/^\ufeff/, '');
  txt = txt.replace(/&#(?:[0-8]|1[0-24-9]|2[0-9]|3[01]);/g, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/<\?xml[^>]*\?>/, '');
  if (/<!DOCTYPE|<!ENTITY/i.test(txt)) throw new Error('This XML has a DOCTYPE/ENTITY block, which is not allowed for safety.');
  const doc = new DOMParser().parseFromString(txt, 'text/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Could not read this XML file. Export again from Tally (Export > XML).');
  const T = (el, tag) => { const x = el.getElementsByTagName(tag)[0]; return x ? x.textContent.trim() : ''; };
  const kids = (el, ...tags) => tags.flatMap(t => Array.from(el.getElementsByTagName(t)));
  const out = { stock_items: [], parties: [], vouchers: [] };
  kids(doc, 'STOCKITEM').forEach(e => {
    const ob = pnum(T(e, 'OPENINGBALANCE')), or = pnum(T(e, 'OPENINGRATE')), ov = pnum(T(e, 'OPENINGVALUE'));
    const gst = kids(e, 'RATEDETAILS.LIST').map(r => ({ h: T(r, 'GSTRATEDUTYHEAD'), r: Number(T(r, 'GSTRATE')) })).find(r => /igst|integrated/i.test(r.h));
    out.stock_items.push({ name: e.getAttribute('NAME') || T(e, 'NAME'), sku: (e.getElementsByTagName('NAME.LIST')[0] ? kids(e.getElementsByTagName('NAME.LIST')[0], 'NAME').map(x => x.textContent.trim())[1] : '') || T(e, 'PARTNUMBER') || '',
      group: T(e, 'PARENT'), unit: T(e, 'BASEUNITS'), qty: ob.n, rate: or.n, value: ov.n != null ? Math.abs(ov.n) : null, mrp: pnum(T(e, 'MRPRATE')).n, price: pnum((kids(e, 'STANDARDPRICELIST.LIST')[0] && T(kids(e, 'STANDARDPRICELIST.LIST')[0], 'RATE')) || '').n,
      gst_rate: gst ? gst.r : (T(e, 'GSTRATE') ? Number(T(e, 'GSTRATE')) : null), hsn: T(e, 'HSNCODE'), barcode: '' });
  });
  kids(doc, 'LEDGER').forEach(e => {
    const ob = pnum(T(e, 'OPENINGBALANCE')); const addr = kids(e, 'ADDRESS').map(x => x.textContent.trim()).join(', ');
    out.parties.push({ name: e.getAttribute('NAME') || T(e, 'NAME'), group: T(e, 'PARENT'), opening: ob.n == null ? null : Math.abs(ob.n), drcr: ob.n == null ? '' : ob.n < 0 ? 'Dr' : 'Cr',
      address: addr, phone: T(e, 'LEDGERMOBILE') || T(e, 'LEDGERPHONE'), email: T(e, 'EMAIL'), gstin: T(e, 'PARTYGSTIN') || T(e, 'GSTIN'), state: T(e, 'LEDSTATENAME') || T(e, 'STATENAME') });
  });
  kids(doc, 'VOUCHER').forEach(e => {
    const type = e.getAttribute('VCHTYPE') || T(e, 'VOUCHERTYPENAME'), party = T(e, 'PARTYLEDGERNAME');
    const inv = kids(e, 'ALLINVENTORYENTRIES.LIST', 'INVENTORYENTRIES.LIST').map(x => ({ name: T(x, 'STOCKITEMNAME'), qty: Math.abs(pnum(T(x, 'BILLEDQTY') || T(x, 'ACTUALQTY')).n || 0), unit: pnum(T(x, 'BILLEDQTY') || T(x, 'ACTUALQTY')).unit, rate: Math.abs(pnum(T(x, 'RATE')).n || 0), amount: Math.abs(pnum(T(x, 'AMOUNT')).n || 0) }));
    const led = kids(e, 'ALLLEDGERENTRIES.LIST', 'LEDGERENTRIES.LIST').map(x => ({ name: T(x, 'LEDGERNAME'), amt: pnum(T(x, 'AMOUNT')).n || 0 }));
    const pl = led.find(l => l.name === party); const amount = pl ? Math.abs(pl.amt) : inv.reduce((s, l) => s + l.amount, 0) || Math.max(0, ...led.map(l => Math.abs(l.amt)));
    out.vouchers.push({ date: pdate(T(e, 'DATE')), type, no: T(e, 'VOUCHERNUMBER'), party: party || (led[0] || {}).name || '', amount, lines: inv.filter(l => l.name), narration: T(e, 'NARRATION') });
  });
  // Stock Summary *report* exported as XML (DSPACCNAME / DSPSTKINFO pairs)
  const names = kids(doc, 'DSPDISPNAME'), infos = kids(doc, 'DSPSTKINFO');
  if (names.length && infos.length === names.length && !out.stock_items.length) names.forEach((n, i) => { const x = infos[i]; const q = pnum(T(x, 'DSPCLQTY')); out.stock_items.push({ name: n.textContent.trim(), qty: q.n, unit: q.unit, rate: pnum(T(x, 'DSPCLRATE')).n, value: Math.abs(pnum(T(x, 'DSPCLAMTA')).n || 0) }); });
  const kind = ['stock_items', 'parties', 'vouchers'].sort((a, b) => out[b].length - out[a].length)[0];
  return { format: 'Tally XML', xml: out, kind, counts: { stock_items: out.stock_items.length, parties: out.parties.length, vouchers: out.vouchers.length } };
}

// ---------- normalise -> plan ----------
function rowsToObjects(src, kind, map) {
  if (src.xml) return src.xml[kind].map(o => Object.assign({}, o));
  return src.rows.map(r => { const o = {}; for (const k in map) if (map[k] !== '' && map[k] != null) o[k] = r[map[k]]; return o; });
}
async function plan(kind, objs, opt) {
  const res = [];
  if (kind === 'stock_items') {
    const items = await get('items'); const bySku = new Map(items.map(i => [String(i.sku).toLowerCase(), i])), byName = new Map(items.map(i => [normName(i.name), i])), seen = new Set();
    items.forEach(i => { if (i.tally_name) byName.set(normName(i.tally_name), i); });
    for (const o of objs) {
      const name = clean(o.name, 120); if (!name || /^(grand )?total$/i.test(name)) { res.push({ st: 'skip', why: 'no name / total row', o }); continue; }
      const q = pnum(o.qty), r = pnum(o.rate), val = pnum(o.value), mrp = pnum(o.mrp), pr = pnum(o.price), g = pnum(o.gst_rate);
      if (q.n == null && r.n == null && val.n == null && mrp.n == null && pr.n == null && !o.unit) { res.push({ st: 'skip', why: 'looks like a group heading', o }); continue; }
      const key = normName(name); if (seen.has(key)) { res.push({ st: 'dup', why: 'repeated in file', o, name }); continue; } seen.add(key);
      let sku = clean(o.sku, 60).replace(/[^A-Za-z0-9._/-]/g, '-'); const ex = (sku && bySku.get(sku.toLowerCase())) || byName.get(key);
      if (!sku) sku = ex ? ex.sku : 'T-' + slug(name);
      let rate = r.n != null ? Math.abs(r.n) : (val.n != null && q.n ? Math.abs(val.n / q.n) : null);
      const row = { name, sku, cat: guessCat(name, o.group), unit: clean(o.unit || q.unit || r.unit || 'pcs', 12).toLowerCase() || 'pcs' };
      if (q.n != null) { row.stock_qty = q.n; row.track_stock = true; }
      if (rate != null) { if (opt.rateAs === 'price' && pr.n == null) row.price = GBDB.r2(rate); else row.purchase_price = GBDB.r2(rate); }
      if (mrp.n != null) row.mrp = Math.abs(mrp.n); if (pr.n != null) row.price = Math.abs(pr.n);
      if (g.n != null && [0, 0.25, 3, 5, 12, 18, 28].includes(g.n)) row.gst_rate = g.n;
      const hsn = String(o.hsn || '').replace(/\D/g, '').slice(0, 8); if (hsn) row.hsn = hsn;
      const bc = String(o.barcode || '').replace(/[^0-9A-Za-z-]/g, ''); if (bc.length >= 4) row.barcode = bc;
      if (ex) { delete row.cat; delete row.name; if (opt.rateAs === 'price' && ex.track_stock === false) delete row.track_stock; res.push({ st: 'update', o, row, id: ex.id, name, before: ex }); }
      else { row.tally_name = name; row.online = !!opt.live && (row.price || 0) > 0; const noPrice = row.price == null && row.mrp == null; if (row.price == null) row.price = row.mrp || 0; if (row.mrp == null) row.mrp = row.price || 0; res.push({ st: 'new', o, row, name, why: noPrice ? 'no selling price in file: hidden until you set a price in Inventory' : row.online ? 'goes on the website now' : 'hidden from website until you switch it on' }); }
    }
  } else if (kind === 'parties') {
    const [cs, ss] = await Promise.all([get('customers'), get('suppliers')]); const cN = new Map(cs.map(c => [normName(c.name), c])), sN = new Map(ss.map(s => [normName(s.name), s])), seen = new Set();
    for (const o of objs) {
      const name = clean(o.name, 100); if (!name) { res.push({ st: 'skip', why: 'no name', o }); continue; }
      const grp = String(o.group || ''); const to = /debtor/i.test(grp) ? 'customer' : /creditor/i.test(grp) ? 'supplier' : (opt.otherAs || 'skip');
      if (to === 'skip') { res.push({ st: 'skip', why: `group “${grp || '—'}” is not Sundry Debtors/Creditors`, o, name }); continue; }
      const key = to + normName(name); if (seen.has(key)) { res.push({ st: 'dup', why: 'repeated in file', o, name }); continue; } seen.add(key);
      let ob = pnum(o.opening); let amt = ob.n; let dc = String(o.drcr || ob.dc || '');
      if (amt == null && (o.debit || o.credit)) { const d = pnum(o.debit).n || 0, c = pnum(o.credit).n || 0; amt = Math.abs(d - c); dc = d >= c ? 'Dr' : 'Cr'; }
      amt = Math.abs(amt || 0);
      let phone = String(o.phone || '').replace(/\D/g, ''); if (phone.length === 12 && phone.startsWith('91')) phone = phone.slice(2); if (!/^[6-9]\d{9}$/.test(phone)) phone = '';
      const gstin = String(o.gstin || '').toUpperCase().replace(/\s/g, ''); const row = { name, phone, email: clean(o.email, 120), address: clean(o.address, 240), gstin: /^[0-9]{2}[A-Z0-9]{13}$/.test(gstin) ? gstin : '', source: 'tally' };
      const ex = to === 'customer' ? cN.get(normName(name)) : sN.get(normName(name));
      const opening = to === 'customer' ? (/dr/i.test(dc) ? amt : -amt) : (/cr/i.test(dc) ? amt : -amt);
      res.push({ st: ex ? 'update' : 'new', to, o, row, id: ex && ex.id, name, opening, before: ex });
    }
  } else {
    const [inv, pos, pays, cs, ss, items] = await Promise.all([get('invoices'), get('purchase_orders'), get('payments'), get('customers'), get('suppliers'), get('items')]);
    const have = new Set([...inv.map(i => i.inv_no), ...pos.map(p => p.po_no), ...pays.map(p => p.ref)]), seen = new Set();
    const cN = new Map(cs.map(c => [normName(c.name), c])), sN = new Map(ss.map(s => [normName(s.name), s])), iN = new Map(items.map(i => [normName(i.name), i]));
    for (const o of objs) {
      const date = pdate(o.date), type = String(o.type || ''), kindV = /sale/i.test(type) && !/return|credit note/i.test(type) ? 'sale' : /purchase/i.test(type) && !/return|debit note/i.test(type) ? 'purchase' : /receipt/i.test(type) ? 'receipt' : /^payment/i.test(type) ? 'payment' : null;
      if (!date) { res.push({ st: 'err', why: 'bad or missing date', o }); continue; }
      if (!kindV) { res.push({ st: 'skip', why: `voucher type “${type || '—'}” not imported (only Sales, Purchase, Receipt, Payment)`, o }); continue; }
      const amount = Math.abs(o.amount != null && o.amount !== '' ? pnum(o.amount).n || 0 : Math.max(Math.abs(pnum(o.debit).n || 0), Math.abs(pnum(o.credit).n || 0)));
      if (!amount) { res.push({ st: 'err', why: 'amount is 0 or missing', o }); continue; }
      const no = clean(o.no, 30) || 'NA'; const ref = `TALLY/${kindV.toUpperCase().slice(0, 3)}/${no}/${date}`;
      if (have.has(ref) || seen.has(ref)) { res.push({ st: 'dup', why: 'already imported (same type, number and date)', o, ref }); continue; } seen.add(ref);
      const party = clean(o.party, 100);
      res.push({ st: 'new', kindV, o, ref, date, amount, party, cust: cN.get(normName(party)), sup: sN.get(normName(party)), lines: (o.lines || []).map(l => Object.assign({}, l, { item: iN.get(normName(l.name)) })) });
    }
  }
  return res;
}
async function commit(kind, P, opt) {
  let created = 0, updated = 0, skipped = 0, dups = 0; const errors = [];
  const ok = P.filter(p => p.st === 'new' || (p.st === 'update' && opt.dup === 'update'));
  P.forEach(p => { if (p.st === 'skip' || p.st === 'err') skipped++; if (p.st === 'dup' || (p.st === 'update' && opt.dup !== 'update')) dups++; if (p.st === 'err') errors.push(p.why); });
  for (const p of ok) {
    try {
      if (kind === 'stock_items') {
        if (p.st === 'new') { await S.db.insert('items', p.row); created++; } else { const patch = Object.assign({}, p.row); delete patch.sku; await S.db.update('items', p.id, patch); updated++; }
      } else if (kind === 'parties') {
        const t = p.to === 'customer' ? 'customers' : 'suppliers';
        if (p.st === 'new') { const row = Object.assign({}, p.row); if (t === 'suppliers') row.opening_balance = p.opening; const [c] = await S.db.insert(t, row); created++;
          if (t === 'customers' && p.opening) await S.db.insert('ledger', { customer_id: c.id, kind: 'opening', amount: p.opening, ref: 'Tally opening', note: 'Imported from Tally', at: today() });
        } else { const patch = {}; ['phone', 'email', 'address', 'gstin'].forEach(k => { if (p.row[k] && !(p.before || {})[k]) patch[k] = p.row[k]; }); if (Object.keys(patch).length) await S.db.update(t, p.id, patch); updated++; }
      } else {
        if (p.kindV === 'sale') {
          const credit = opt.udhaar && p.cust; const lines = p.lines.length ? p.lines.map(l => ({ item_id: opt.stock && l.item ? l.item.id : null, name: l.name, qty: l.qty || 1, rate: l.rate || (l.amount / (l.qty || 1)), unit: l.unit })) : [{ name: 'Tally sale ' + p.ref.split('/')[2] + (p.party ? ' · ' + p.party : ''), qty: 1, rate: p.amount }];
          let sub = lines.reduce((s, l) => s + l.qty * l.rate, 0); if (p.amount - sub > 0.5) { lines.push({ name: 'Tax / other charges (Tally)', qty: 1, rate: GBDB.r2(p.amount - sub) }); sub = p.amount; } const disc = Math.max(0, GBDB.r2(sub - p.amount));
          await S.db.rpc('create_invoice', { p: { inv_no: p.ref, at: p.date + 'T12:00:00+05:30', channel: 'tally', customer_id: p.cust ? p.cust.id : '', customer_name: p.party || 'Cash', payment_mode: credit ? 'credit' : 'cash', paid: credit ? 0 : null, discount: disc, items: lines, notes: 'Imported from Tally' } });
        } else if (p.kindV === 'purchase') {
          const lines = p.lines.map(l => ({ item_id: l.item ? l.item.id : null, name: l.name, qty: l.qty || 1, rate: l.rate || (l.amount / (l.qty || 1)) }));
          await S.db.insert('purchase_orders', { po_no: p.ref, supplier_id: p.sup ? p.sup.id : null, at: p.date, status: 'received', received_at: p.date + 'T12:00:00+05:30', items: lines, total: p.amount, notes: 'Imported from Tally' + (p.party ? ' · ' + p.party : ''), source: 'tally' });
        } else {
          await S.db.rpc('record_payment', { p: { at: p.date, direction: p.kindV === 'receipt' ? 'in' : 'out', party_type: p.kindV === 'receipt' ? (p.cust ? 'customer' : 'other') : (p.sup ? 'supplier' : 'other'), party_id: p.kindV === 'receipt' ? (p.cust ? p.cust.id : '') : (p.sup ? p.sup.id : ''), party_name: p.party, amount: p.amount, mode: 'bank', ref: p.ref, note: 'Imported from Tally' } });
        }
        created++;
      }
    } catch (e) { errors.push(`${p.name || p.ref}: ${e.message}`); skipped++; }
  }
  return { created, updated, skipped, duplicates: dups, errors };
}

// ---------- UI ----------
reg({ id: 'tally', title: 'Tally import', group: 'Data', perm: 'import', icon: '⇪', async render(v) {
  const logs = await get('import_log', { order: 'at', desc: true, limit: 50 }).catch(() => []);
  const box = h('div');
  const input = h('input', { type: 'file', accept: '.xlsx,.xls,.csv,.xml,.txt', hidden: true, onchange: e => e.target.files[0] && start(e.target.files[0]) });
  const drop = h('div', { class: 'drop', tabindex: 0, role: 'button', onclick: () => input.click(), onkeydown: e => { if (e.key === 'Enter') input.click(); } },
    h('b', null, 'Drop a Tally export here, or tap to choose'), h('p', { class: 'mut sm' }, 'Excel (.xlsx/.xls), CSV, or Tally XML · up to 15 MB · the file is read on this device'));
  ['dragover', 'dragenter'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('on'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('on'); }));
  drop.addEventListener('drop', e => e.dataTransfer.files[0] && start(e.dataTransfer.files[0]));
  v.append(panel('Import from Tally', drop, input,
    h('details', { style: null }, h('summary', { class: 'b' }, 'How to export from Tally'), h('ul', { class: 'sm' },
      h('li', null, 'Stock: Gateway of Tally > Display More Reports > Inventory Books/Stock Summary > Alt+E (Export) > Excel or XML.'),
      h('li', null, 'Parties: Gateway > Display More Reports > List of Accounts (Ledgers) > Alt+E > Excel/XML. Or Export > Masters > Ledgers (XML).'),
      h('li', null, 'Vouchers: Gateway > Day Book > F2 period > Alt+E > Excel. Or Export > Transactions (XML) for item-wise detail.'),
      h('li', null, 'TallyPrime and Tally ERP 9 exports both work. Sample files to test: admin/samples/.'))), box),
    panel('Import log', table([{ k: 'at', label: 'When', v: l => fdt(l.at) }, { k: 'file_name', label: 'File' }, { k: 'format', label: 'Format' }, { k: 'kind', label: 'Type' }, { k: 'rows_total', label: 'Rows', num: true }, { k: 'created', label: 'New', num: true }, { k: 'updated', label: 'Updated', num: true }, { k: 'duplicates', label: 'Duplicates', num: true }, { k: 'skipped', label: 'Skipped', num: true }, { k: 'errs', label: 'Errors', v: l => (l.errors || []).length }],
      logs, { name: 'import-log', onrow: l => dialog('Import ' + l.file_name, h('pre', { class: 'sm' }, JSON.stringify(l.errors || [], null, 1).slice(0, 4000))), empty: 'No imports yet.' })));
  async function start(file) {
    if (file.size > MAXB) return toast('File is bigger than 15 MB');
    if (!/\.(xlsx|xls|csv|xml|txt)$/i.test(file.name)) return toast('Use .xlsx, .xls, .csv or .xml');
    box.textContent = 'Reading ' + file.name + '…';
    let src; try { src = /\.xml$/i.test(file.name) || (await file.slice(0, 200).text()).replace(/\u0000/g, '').trim().startsWith('<') ? await readXml(file) : await readSheet(file); } catch (e) { box.textContent = ''; return toast(e.message); }
    src.file = file.name; mapStep(src);
  }
  function mapStep(src) {
    box.textContent = '';
    const kindSel = h('select', { class: 'inp sm', 'aria-label': 'What is in this file' }, Object.entries(TARGETS).map(([k, t]) => h('option', { value: k, selected: k === src.kind }, t.label + (src.counts ? ` (${src.counts[k]})` : ''))));
    const mapBox = h('div'); let map = {};
    const drawMap = () => { mapBox.textContent = ''; const kind = kindSel.value;
      if (src.xml) { mapBox.append(h('p', { class: 'banner info' }, `Tally XML: ${src.counts.stock_items} stock items, ${src.counts.parties} ledgers, ${src.counts.vouchers} vouchers found. Fields are mapped automatically.`)); return; }
      map = guessMap(kind, src.headers);
      mapBox.append(h('p', { class: 'mut sm' }, `${src.format} · ${src.rows.length} data rows · header row detected: ${src.headers.slice(0, 6).join(' | ')}`), h('div', { class: 'tw' }, h('table', { class: 'map' }, h('tbody', null, TARGETS[kind].fields.map(([k, label]) => h('tr', null, h('td', { class: 'b' }, label),
        h('td', null, h('select', { class: 'inp sm', 'aria-label': label, onchange: e => { map[k] = e.target.value === '' ? null : Number(e.target.value); } }, h('option', { value: '' }, '— not in file —'), src.headers.map((hd, i) => h('option', { value: i, selected: map[k] === i }, hd)))),
        h('td', { class: 'mut sm' }, map[k] != null ? 'e.g. ' + String((src.rows.find(r => r[map[k]] !== '' && r[map[k]] != null) || [])[map[k]] ?? '').slice(0, 40) : '')))))));
    };
    kindSel.addEventListener('change', drawMap); drawMap();
    const dupSel = h('select', { class: 'inp sm', 'aria-label': 'Duplicates' }, h('option', { value: 'update' }, 'Update existing records'), h('option', { value: 'skip' }, 'Skip existing records'));
    const otherSel = h('select', { class: 'inp sm', 'aria-label': 'Other ledger groups' }, h('option', { value: 'skip' }, 'Skip other groups (bank, expenses…)'), h('option', { value: 'customer' }, 'Import other groups as customers'));
    const udh = h('input', { type: 'checkbox', id: 'opt-udh' }), stk = h('input', { type: 'checkbox', id: 'opt-stk' });
    const isPL = /price ?list/.test(src.hint || '') || src.headers && src.headers.some(x => /less than|applicable from|price level/i.test(x));
    const rateSel = h('select', { class: 'inp sm', 'aria-label': 'Rate column means' }, h('option', { value: 'price', selected: true }, 'Selling price (shown on website)'), h('option', { value: 'cost' }, 'Purchase cost (private)'));
    const live = h('input', { type: 'checkbox', id: 'opt-live', checked: true });
    box.append(h('div', { class: 'steps' }, ['1 Choose file', '2 Map columns', '3 Preview', '4 Import'].map((s, i) => h('span', { class: i === 1 ? 'on' : '' }, s))),
      h('div', { class: 'tools' }, h('b', null, src.file), kindSel), mapBox,
      h('div', { class: 'tools', style: null }, h('label', { class: 'sm' }, 'If a record already exists: '), dupSel, h('label', { class: 'sm' }, 'Ledger groups: '), otherSel),
      h('div', { class: 'tools' }, h('label', { class: 'sm' }, 'Stock items: the “Rate” column is the '), rateSel, h('label', { class: 'sm', for: 'opt-live' }, live, ' Put new items with a price straight on the website' + (isPL ? ' (Price List detected)' : ''))),
      h('div', { class: 'tools' }, h('label', { class: 'sm', for: 'opt-udh' }, udh, ' Vouchers: post party sales to udhaar ledger'), h('label', { class: 'sm', for: 'opt-stk' }, stk, ' Vouchers: reduce stock for item lines (leave off if you also import the current Stock Summary)')),
      h('button', { class: 'btn', type: 'button', onclick: async () => { const kind = kindSel.value; const opt = { dup: dupSel.value, otherAs: otherSel.value === 'customer' ? 'customer' : 'skip', udhaar: udh.checked, stock: stk.checked, rateAs: rateSel.value, live: live.checked };
        if (!src.xml && TARGETS[kind].fields.some(([k, l]) => l.endsWith('*') && map[k] == null)) return toast('Map the fields marked *');
        const objs = rowsToObjects(src, kind, map); const P = await plan(kind, objs, opt); preview(src, kind, P, opt); } }, 'Preview →'));
  }
  function preview(src, kind, P, opt) {
    box.textContent = ''; const c = s => P.filter(p => p.st === s).length;
    const st = { new: ['New', 'ok'], update: [opt.dup === 'update' ? 'Update' : 'Exists (skip)', opt.dup === 'update' ? 'info' : ''], dup: ['Duplicate', 'warn'], skip: ['Skip', ''], err: ['Error', 'bad'] };
    box.append(h('div', { class: 'steps' }, ['1 Choose file', '2 Map columns', '3 Preview', '4 Import'].map((s, i) => h('span', { class: i === 2 ? 'on' : '' }, s))),
      h('div', { class: 'cards' }, GB.kpi('New', c('new'), '', 'good'), GB.kpi('Already exist', c('update'), opt.dup === 'update' ? 'will update' : 'will skip'), GB.kpi('Duplicates', c('dup'), 'skipped', 'warn'), GB.kpi('Skipped', c('skip')), GB.kpi('Errors', c('err'), '', c('err') ? 'bad' : '')),
      table([{ k: 'st', label: 'Status', render: p => pill(st[p.st][0], st[p.st][1]), v: p => p.st }, { k: 'name', label: 'Name / ref', v: p => p.name || p.ref || (p.o && (p.o.name || p.o.no)) || '' },
        { k: 'what', label: 'Details', v: p => p.row ? (kind === 'stock_items' ? `qty ${p.row.stock_qty ?? '—'} ${p.row.unit || ''} · price ${p.row.price ?? '—'} · cost ${p.row.purchase_price ?? '—'} · ${p.row.cat || ''}${p.row.online ? ' · on website' : ''}` : `${p.to} · ${p.row.phone || ''} · opening ${p.opening || 0}`) : p.kindV ? `${p.kindV} ${p.date} ${rs(p.amount)} ${p.party || ''}${p.lines && p.lines.length ? ' · ' + p.lines.length + ' items' : ''}` : '' },
        { k: 'why', label: 'Note', v: p => p.why || (p.st === 'update' ? 'matches an existing record' : '') }], P, { name: 'import-preview', limit: 1000 }),
      h('div', { class: 'tools', style: null }, h('button', { class: 'btn ghost', type: 'button', onclick: () => mapStep(src) }, '← Back'),
        h('button', { class: 'btn', type: 'button', disabled: !(c('new') + (opt.dup === 'update' ? c('update') : 0)), onclick: async e => { e.target.disabled = true; e.target.textContent = 'Importing…';
          const r = await commit(kind, P, opt); const log = { at: new Date().toISOString(), file_name: clean(src.file, 160), format: src.format, kind, rows_total: P.length, created: r.created, updated: r.updated, skipped: r.skipped, duplicates: r.duplicates, errors: r.errors.slice(0, 200) };
          try { await S.db.insert('import_log', log); } catch (x) { r.errors.push('log: ' + x.message); }
          box.textContent = ''; box.append(h('div', { class: 'steps' }, ['1 Choose file', '2 Map columns', '3 Preview', '4 Import'].map((s, i) => h('span', { class: i === 3 ? 'on' : '' }, s))),
            h('div', { class: 'banner info' }, h('b', null, 'Import finished. '), `${r.created} new, ${r.updated} updated, ${r.duplicates} duplicates skipped, ${r.skipped} skipped.`, r.errors.length ? ` ${r.errors.length} problems: ` + r.errors.slice(0, 5).join('; ') : ''),
            h('button', { class: 'btn', type: 'button', onclick: () => location.hash = '#/tally?r=' + Date.now() }, 'Import another file'));
        } }, `Import ${c('new') + (opt.dup === 'update' ? c('update') : 0)} records`)));
  }
} });
GB.tally = { readSheet, readXml, plan, commit, pnum, pdate, guessMap, TARGETS };
})();
