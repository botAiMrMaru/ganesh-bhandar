/* Back office core: DOM helpers, tables, dialogs, exports, module registry. All text is inserted with textContent (no innerHTML). */
'use strict';
// Skip null/false children everywhere in the back office (native append would print "null").
for (const fn of ['append', 'replaceChildren']) { const o = Element.prototype[fn]; Element.prototype[fn] = function (...a) { return o.apply(this, a.flat(9).filter(x => x != null && x !== false)); }; }
window.GB = (() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : String(v)); }
    for (const c of kids.flat(9)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  const rs = n => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const num = n => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });
  const clean = (s, n = 120) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>"`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
  const today = () => GBDB.istDate();
  const fdt = d => d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) : '';
  const fd = d => d ? new Date(String(d).length === 10 ? d + 'T00:00:00+05:30' : d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '';
  let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
  const S = { db: null, role: null, user: null, shop: null, perms: [] };
  const can = p => S.perms.includes(p);
  function loadLib(name) { const map = { pdf: ['lib/jspdf.min.js', () => window.jspdf], xlsx: ['lib/xlsx.min.js', () => window.XLSX] }; const [src, get] = map[name];
    if (get()) return Promise.resolve(get()); return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(get()); s.onerror = rej; document.head.append(s); }); }

  // ---- dialogs ----
  function dialog(title, body, buttons) {
    const d = $('#dlg'); $('#dlgT').textContent = title; const b = $('#dlgBody'); b.textContent = ''; b.append(...[].concat(body)); const f = $('#dlgFoot'); f.textContent = '';
    return new Promise(res => {
      (buttons || [['Close', 'ghost', null]]).forEach(([label, cls, fn]) => f.append(h('button', { type: 'button', class: 'btn ' + (cls || ''), onclick: async () => {
        if (fn) { try { const r = await fn(); if (r === false) return; d.close(); res(r === undefined ? true : r); } catch (e) { toast(e.message); } } else { d.close(); res(null); } } }, label)));
      d.showModal();
    });
  }
  const confirmDlg = (title, text) => dialog(title, h('p', null, text), [['Cancel', 'ghost', null], ['Yes, continue', 'red', () => true]]);
  // form fields: [{k,label,type,opts,req,max,step,val}]
  function form(fields, vals = {}) {
    const box = h('div', { class: 'grid2' });
    fields.forEach(f => {
      const id = 'f_' + f.k, v = vals[f.k] != null ? vals[f.k] : (f.val != null ? f.val : '');
      let el;
      if (f.type === 'select') el = h('select', { id, class: 'inp' }, f.opts.map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return h('option', { value: ov, selected: String(ov) === String(v) }, ol); }));
      else if (f.type === 'check') el = h('input', { id, type: 'checkbox', checked: !!v });
      else if (f.type === 'textarea') el = h('textarea', { id, class: 'inp', rows: 3, maxlength: f.max || 300 }, v);
      else el = h('input', { id, class: 'inp', type: f.type || 'text', value: v, maxlength: f.max || 120, step: f.step || (f.type === 'number' ? 'any' : null), min: f.min != null ? f.min : null, placeholder: f.ph || null, inputmode: f.type === 'number' ? 'decimal' : null });
      box.append(h('div', { style: null, class: f.wide ? 'wide' : '' }, h('label', { class: 'f', for: id }, f.label + (f.req ? ' *' : '')), el, h('div', { class: 'err', id: id + '_e' })));
    });
    box.read = () => { const o = {}; let ok = true;
      fields.forEach(f => { const el = $('#f_' + f.k); let v = f.type === 'check' ? el.checked : el.value;
        if (f.type === 'number') v = v === '' ? null : Number(v); else if (typeof v === 'string') v = f.type === 'textarea' ? String(v).replace(/[<>"`\u0000-\u0008]/g, '').slice(0, f.max || 300) : clean(v, f.max || 120);
        let e = ''; if (f.req && (v === '' || v == null)) e = 'Required';
        else if (f.type === 'number' && v != null && (isNaN(v) || (f.min != null && v < f.min))) e = 'Enter a valid number';
        else if (f.re && v && !f.re.test(v)) e = f.reMsg || 'Invalid format';
        $('#f_' + f.k + '_e').textContent = e; if (e) ok = false; o[f.k] = v; });
      if (!ok) throw new Error('Please fix the highlighted fields'); return o; };
    return box;
  }
  // ---- tables ----
  function table(cols, rows, opt = {}) {
    let sortK = opt.sort || null, desc = !!opt.desc, q = '';
    const wrap = h('div'), tw = h('div', { class: 'tw' }), info = h('span', { class: 'mut sm' });
    const search = h('input', { class: 'inp sm', type: 'search', placeholder: 'Filter…', maxlength: 40, oninput: e => { q = e.target.value.toLowerCase(); draw(); } });
    const tools = h('div', { class: 'tools noprint' }, search, info, h('span', { class: 'sp' }), opt.tools || null,
      h('button', { class: 'btn sm o', type: 'button', onclick: () => exportRows(opt.name || 'export', cols, view(), 'csv') }, 'CSV'),
      h('button', { class: 'btn sm o', type: 'button', onclick: () => exportRows(opt.name || 'export', cols, view(), 'xlsx') }, 'Excel'));
    const val = (c, r) => typeof c.v === 'function' ? c.v(r) : r[c.k];
    const view = () => { let a = rows; if (q) a = a.filter(r => cols.some(c => String(val(c, r) == null ? '' : val(c, r)).toLowerCase().includes(q)));
      if (sortK) { const c = cols.find(x => x.k === sortK); a = a.slice().sort((x, y) => { const A = val(c, x), B = val(c, y); return (typeof A === 'number' && typeof B === 'number' ? A - B : String(A == null ? '' : A).localeCompare(String(B == null ? '' : B), 'en', { numeric: true })) * (desc ? -1 : 1); }); }
      return a; };
    function draw() {
      const a = view(), lim = opt.limit || 500; info.textContent = `${a.length} rows${a.length > lim ? ' (showing ' + lim + ')' : ''}`;
      tw.textContent = '';
      tw.append(h('table', null, h('thead', null, h('tr', null, cols.map(c => h('th', { class: c.num ? 'num' : '', onclick: () => { desc = sortK === c.k ? !desc : false; sortK = c.k; draw(); } }, c.label + (sortK === c.k ? (desc ? ' ↓' : ' ↑') : ''))))),
        h('tbody', null, a.slice(0, lim).map(r => h('tr', { class: opt.onrow ? 'click' : '', onclick: opt.onrow ? () => opt.onrow(r) : null }, cols.map(c => { const x = c.render ? c.render(r) : val(c, r); return h('td', { class: c.num ? 'num' : '' }, x == null ? '' : (c.money ? rs(x) : x)); })))),
        opt.foot ? h('tfoot', null, h('tr', null, cols.map(c => h('td', { class: 'num b' }, opt.foot[c.k] != null ? (c.money ? rs(opt.foot[c.k]) : opt.foot[c.k]) : '')))) : null));
      if (!a.length) tw.append(h('div', { class: 'empty' }, opt.empty || 'Nothing here yet.'));
    }
    draw(); wrap.append(tools, tw); wrap.redraw = r => { rows = r; draw(); }; return wrap;
  }
  async function exportRows(name, cols, rows, fmt) {
    const head = cols.filter(c => !c.noexport).map(c => c.label), data = rows.map(r => cols.filter(c => !c.noexport).map(c => { const v = typeof c.v === 'function' ? c.v(r) : r[c.k]; return v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : v); }));
    const fn = `${name}-${today()}`;
    if (fmt === 'csv') {
      const esc = v => { let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; // formula-injection safe
      download(new Blob(['\ufeff' + [head].concat(data).map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv' }), fn + '.csv');
    } else {
      const X = await loadLib('xlsx'); const ws = X.utils.aoa_to_sheet([head].concat(data)); const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, name.slice(0, 30));
      download(new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fn + '.xlsx');
    }
    S.db.log('export', name, fmt, { rows: rows.length });
  }
  function download(blob, name) { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  const kpi = (label, value, sub, cls) => h('div', { class: 'kpi ' + (cls || '') }, h('small', null, label), h('b', null, value), sub ? h('span', null, sub) : null);
  const panel = (title, ...kids) => h('section', { class: 'panel' }, title ? h('h2', null, ...[].concat(title)) : null, ...kids);
  const pill = (txt, cls) => h('span', { class: 'pill ' + (cls || '') }, txt);
  const mods = [];
  const reg = m => mods.push(m);
  // shared caches
  const cache = {};
  async function get(t, o) { return S.db.list(t, o); }
  function waLink(phone, text) { const p = String(phone || '').replace(/\D/g, ''); return `https://wa.me/${p.length === 10 ? '91' + p : p}?text=${encodeURIComponent(text)}`; }
  function inWords(n) { // Indian numbering
    const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const two = x => x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : '');
    const three = x => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
    let r = Math.floor(n), p = Math.round((n - r) * 100), s = '';
    const cr = Math.floor(r / 1e7); r %= 1e7; const l = Math.floor(r / 1e5); r %= 1e5; const th = Math.floor(r / 1e3); r %= 1e3;
    if (cr) s += three(cr) + ' Crore '; if (l) s += two(l) + ' Lakh '; if (th) s += two(th) + ' Thousand '; if (r) s += three(r);
    return 'Rupees ' + (s.trim() || 'Zero') + (p ? ' and ' + two(p) + ' Paise' : '') + ' Only';
  }
  return { $, $$, h, rs, num, clean, today, fdt, fd, toast, S, can, loadLib, dialog, confirmDlg, form, table, exportRows, download, kpi, panel, pill, mods, reg, cache, get, waLink, inWords };
})();
