/* Back office start-up: sign-in gate, role check, menu and router.
   Cloud mode: Supabase e-mail sign-in; the database decides the role (my_role) and RLS blocks everything else.
   Local mode (no backend.json yet): a device passcode protects this screen; data stays in this browser only. */
'use strict';
(async () => {
const { $, h, toast, S, mods, clean } = GB;
const gate = $('#gateBody');
const getJSON = async u => { try { const r = await fetch(u, { cache: 'no-cache' }); return r.ok ? r.json() : null; } catch (e) { return null; } };
const [shop, be] = await Promise.all([getJSON('../shop.json'), getJSON('../backend.json')]);
S.shop = shop || {};
GB.settings = async key => { if (!GB.cache.settings) { try { const rows = await S.db.list('settings'); GB.cache.settings = Object.fromEntries(rows.map(r => [r.key, r.value])); } catch (e) { GB.cache.settings = {}; } }
  const v = GB.cache.settings[key]; return v != null ? v : key === 'gst' ? { scheme: (S.shop.gst_scheme || 'composition'), composition_rate: 1 } : null; };
const cloudOn = be && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(be.supabase_url || '') && (be.supabase_anon_key || '').length > 30;

// ---------- gate ----------
function msg(t, cls) { return h('p', { class: 'banner ' + (cls || 'warn') }, t); }
async function cloudGate() {
  const sb = window.supabase.createClient(be.supabase_url.replace(/\/$/, ''), be.supabase_anon_key, { auth: { persistSession: true, storageKey: 'gb-admin-auth' } });
  S.db = GBDB.cloud(sb);
  const { data: { session } } = await sb.auth.getSession();
  if (session) return afterSignIn(sb, session.user);
  const em = h('input', { class: 'inp', type: 'email', id: 'ge', autocomplete: 'username', maxlength: 120, required: true }), pw = h('input', { class: 'inp', type: 'password', id: 'gp', autocomplete: 'current-password', maxlength: 72, required: true });
  const out = h('div'); let fails = 0, until = 0;
  const f = h('form', { onsubmit: async e => { e.preventDefault(); if (Date.now() < until) return out.replaceChildren(msg('Too many tries. Wait a minute.'));
    const { data, error } = await sb.auth.signInWithPassword({ email: clean(em.value, 120), password: pw.value });
    if (error) { if (++fails >= 5) { until = Date.now() + 60000; fails = 0; } return out.replaceChildren(msg('Sign-in failed. Check e-mail and password.')); }
    afterSignIn(sb, data.user); } },
    h('label', { class: 'f', for: 'ge' }, 'E-mail'), em, h('label', { class: 'f', for: 'gp' }, 'Password'), pw, out, h('button', { class: 'btn', type: 'submit', style: null }, 'Sign in'),
    h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => { if (!em.value) return out.replaceChildren(msg('Type your e-mail first.')); await sb.auth.resetPasswordForEmail(clean(em.value, 120), { redirectTo: location.origin + location.pathname.replace(/admin\/.*$/, '') + '#/account' }); out.replaceChildren(msg('If this e-mail has an account, a reset link was sent.', 'info')); } }, 'Forgot password?'));
  gate.replaceChildren(f);
}
async function afterSignIn(sb, user) {
  let role = null; try { role = await S.db.role(); } catch (e) { }
  if (!role) { await sb.auth.signOut(); gate.replaceChildren(msg('This account is not shop staff. Ask the owner to add you in Staff & roles.', 'bad'), h('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, 'Back')); return; }
  S.user = user; S.role = role; start();
}
// local passcode (PBKDF2-SHA256, 200k rounds) — keeps casual users of this device out of the local data
const PK = 'gb_admin_passcode';
async function hash(pass, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200000 }, k, 256); return btoa(String.fromCharCode(...new Uint8Array(b))); }
async function localGate() {
  S.db = GBDB.local();
  if (sessionStorage.getItem('gb_admin_unlocked') === '1') return startLocal();
  const saved = JSON.parse(localStorage.getItem(PK) || 'null'); const pw = h('input', { class: 'inp', type: 'password', id: 'lp', autocomplete: saved ? 'current-password' : 'new-password', minlength: 6, maxlength: 64, required: true });
  const pw2 = saved ? null : h('input', { class: 'inp', type: 'password', id: 'lp2', autocomplete: 'new-password', minlength: 6, maxlength: 64, required: true }); const out = h('div');
  const f = h('form', { onsubmit: async e => { e.preventDefault();
    const lock = Number(localStorage.getItem('gb_admin_lock') || 0); if (Date.now() < lock) return out.replaceChildren(msg('Too many wrong tries. Wait a minute.'));
    if (!saved) { if (pw.value.length < 6) return out.replaceChildren(msg('Use at least 6 characters.')); if (pw.value !== pw2.value) return out.replaceChildren(msg('The two passcodes do not match.'));
      const salt = crypto.getRandomValues(new Uint8Array(16)); localStorage.setItem(PK, JSON.stringify({ salt: btoa(String.fromCharCode(...salt)), hash: await hash(pw.value, salt) })); }
    else { const salt = Uint8Array.from(atob(saved.salt), c => c.charCodeAt(0)); if (await hash(pw.value, salt) !== saved.hash) { const n = Number(sessionStorage.getItem('gb_fail') || 0) + 1; sessionStorage.setItem('gb_fail', n); if (n >= 5) { localStorage.setItem('gb_admin_lock', Date.now() + 60000); sessionStorage.setItem('gb_fail', 0); } return out.replaceChildren(msg('Wrong passcode.', 'bad')); } }
    sessionStorage.setItem('gb_admin_unlocked', '1'); startLocal(); } },
    msg('Local mode: the cloud backend is not connected yet, so data is saved only in this browser on this device. See SETUP.md to connect it.', 'info'),
    h('label', { class: 'f', for: 'lp' }, saved ? 'Device passcode' : 'Create a device passcode (min 6)'), pw, pw2 ? [h('label', { class: 'f', for: 'lp2' }, 'Type it again'), pw2] : null, out, h('button', { class: 'btn', type: 'submit' }, saved ? 'Unlock' : 'Create & open'));
  gate.replaceChildren(f);
}
async function startLocal() {
  S.role = 'owner'; S.user = { email: 'this device' };
  if (!(await S.db.list('items')).length && !localStorage.getItem('gbadm__seeded')) {
    const pj = await getJSON('../products.json');
    if (pj && pj.products) { await S.db.insert('items', pj.products.map((p, i) => ({ sku: p.id, name: p.name, name_hi: p.name_hi || '', cat: p.cat, size: p.size || '', mrp: p.mrp || p.price, price: p.price, unit: 'pcs', img: p.img || '', tag: p.tag || '', moq: p.moq || '', note: p.note || '', online: true, active: p.stock !== false, sort: i })));
      await S.db.upsert('settings', [{ key: 'gst', value: { scheme: 'composition', composition_rate: 1 } }]); }
    localStorage.setItem('gbadm__seeded', '1');
  }
  start();
}

// ---------- app ----------
function start() {
  S.perms = GBDB.PERMS[S.role] || [];
  $('#gate').hidden = true; $('#app').hidden = false;
  $('#whoami').textContent = (S.user.email || '') + ' · ' + S.role;
  $('#modeTag').textContent = S.db.mode === 'cloud' ? 'Cloud' : 'Local mode';
  const nav = $('#nav'); let grp = ''; const visible = GB.visibleMods = () => (S.role === 'delivery' ? mods.filter(m => m.perm === 'delivery') : mods.filter(m => !m.perm || GB.can(m.perm)));
  const GO = ['Overview', 'Sales', 'Stock', 'Customers', 'Accounts', 'Data', 'Admin']; mods.sort((a, b) => GO.indexOf(a.group) - GO.indexOf(b.group));
  visible().forEach(m => { if (m.group !== grp) { grp = m.group; nav.append(h('div', { class: 'grp' }, grp)); } nav.append(h('a', { href: '#/' + m.id, 'data-id': m.id }, h('span', { 'aria-hidden': 'true' }, m.icon), m.title)); });
  $('#menuBtn').addEventListener('click', () => $('#side').classList.toggle('open'));
  $('#logout').addEventListener('click', async () => { if (S.db.mode === 'cloud') await S.db.sb.auth.signOut(); sessionStorage.removeItem('gb_admin_unlocked'); location.reload(); });
  $('#gsearch').addEventListener('keydown', e => { if (e.key === 'Enter') search(e.target.value); });
  addEventListener('hashchange', route); route(); alerts();
  if (S.db.mode === 'cloud') S.db.sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') location.reload(); });
}
let busy = 0;
async function route() {
  const vis = GB.visibleMods(), [p, qs] = (location.hash.slice(2) || vis[0].id).split('?'); const m = vis.find(x => x.id === p) || vis[0];
  $('#title').textContent = m.title; document.title = m.title + ' · Ganesh Bhandar Back Office';
  GB.$$('#nav a').forEach(a => a.toggleAttribute('aria-current', a.dataset.id === m.id)); GB.$$('#nav a[aria-current]').forEach(a => a.setAttribute('aria-current', 'page'));
  $('#side').classList.remove('open');
  const v = $('#view'), my = ++busy; v.replaceChildren(h('div', { class: 'skel' }, 'Loading…'));
  const box = h('div');
  try { await m.render(box, new URLSearchParams(qs || '')); if (my === busy) v.replaceChildren(box); }
  catch (e) { console.warn(e); if (my === busy) v.replaceChildren(h('p', { class: 'banner bad' }, 'Could not open this page: ' + e.message)); }
}
async function alerts() {
  if (!GB.can('inventory')) return;
  try { const items = await S.db.list('items'); const low = items.filter(i => i.active !== false && i.track_stock && Number(i.stock_qty) <= Number(i.reorder_level)).length;
    const a = $('#alerts'); if (low) { a.hidden = false; a.textContent = low + ' low stock'; a.onclick = () => location.hash = '#/inventory?f=low'; a.style.cursor = 'pointer'; } } catch (e) { }
}
async function search(q) {
  q = clean(q, 40).toLowerCase(); if (!q) return; const res = [];
  const tryT = async (t, perm, fn) => { if (GB.can(perm)) try { (await S.db.list(t)).filter(fn).slice(0, 8).forEach(r => res.push([t, r])); } catch (e) { } };
  await Promise.all([tryT('items', 'inventory', i => (i.name + ' ' + i.sku + ' ' + (i.barcode || '')).toLowerCase().includes(q)), tryT('customers', 'crm', c => (c.name + ' ' + c.phone).toLowerCase().includes(q)), tryT('invoices', 'sales', i => (i.inv_no + ' ' + i.customer_name).toLowerCase().includes(q))]);
  const link = ([t, r]) => t === 'items' ? ['📦 ' + r.name, '#/inventory?f=' + encodeURIComponent(r.sku)] : t === 'customers' ? ['👥 ' + r.name + ' ' + r.phone, '#/customers?id=' + r.id] : ['📄 ' + r.inv_no + ' · ' + r.customer_name, '#/bills?f=' + encodeURIComponent(r.inv_no)];
  GB.dialog('Search: ' + q, res.length ? h('ul', { class: 'plain' }, res.map(x => { const [t, u] = link(x); return h('li', null, h('a', { href: u, onclick: () => $('#dlg').close() }, t)); })) : h('p', null, 'Nothing found.'));
}
try { if (cloudOn && window.supabase) await cloudGate(); else await localGate(); }
catch (e) { gate.replaceChildren(msg('Could not start: ' + e.message, 'bad')); }
})();
