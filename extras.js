/* Ganesh Bhandar: extras (kits, festivals, maps, location pin, call button, reminders, share links, price list,
   substitutes, delivery ratings, greeting card, Hindi voice order, daily deals, area checker).
   Uses window.GBS (app.js) and window.GBX (features.js). No third-party code except vendored Leaflet (maps). No trackers. */
(() => {
'use strict';
const S = window.GBS, X = window.GBX; if (!S || !X) return;
const { h, $, $$, rs, clean, store, toast, go, view, sec, card } = S;
const tr = (en, hi) => (S.lang === 'hi' ? hi : en);
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const todayYmd = () => ymd(S.ist());
const vib = n => { try { navigator.vibrate && navigator.vibrate(n || 8); } catch (e) {} };
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const DATA = { kits: [], banners: [], areas: [], business: {} };

// ---------- data: kits, banners, delivery rules, business ----------
async function getJSON(u) { const r = await fetch(u, { cache: 'no-cache', credentials: 'omit' }); if (!r.ok) throw new Error(u); return r.json(); }
async function loadData() {
  const sb = S.sb; let kits = [], banners = [], settings = [];
  if (sb) {
    try {
      const [k, b, s] = await Promise.all([sb.from('kits').select('*').eq('active', true).order('sort'), sb.from('banners').select('*').eq('active', true).order('sort'), sb.from('settings').select('key,value').in('key', ['delivery', 'business'])]);
      kits = k.data || []; banners = b.data || []; settings = s.data || [];
    } catch (e) { /* offline: fall back to the bundled file */ }
  }
  if (!kits.length) { try { kits = await getJSON('kits.json'); } catch (e) { kits = []; } }
  DATA.kits = kits.map(k => Object.assign({}, k, { items: (k.items || []).map(i => Array.isArray(i) ? { id: i[0], qty: i[1] } : i) }));
  DATA.banners = banners;
  settings.forEach(r => {
    if (r.key === 'delivery' && r.value) {
      const d = r.value; Object.assign(S.SHOP.delivery, { fee: num(d.fee), free_above: num(d.free_above), min_order: num(d.min_order) });
      DATA.areas = Array.isArray(d.areas) ? d.areas : [];
    }
    if (r.key === 'business' && r.value) { DATA.business = r.value; if (r.value.gstin) S.SHOP.gstin = String(r.value.gstin); }
  });
  if (!DATA.areas.length) DATA.areas = (S.SHOP.delivery_areas || []).filter(a => a.lat).map(a => ({ name: a.name, lat: a.lat, lon: a.lon, radius_km: a.radius_km }));
  else { // merge geo from shop.json when the server rule has no coordinates
    DATA.areas.forEach(a => { if (!a.lat) { const f = (S.SHOP.delivery_areas || []).find(x => x.name === a.name); if (f && f.lat) Object.assign(a, { lat: f.lat, lon: f.lon, radius_km: f.radius_km }); } });
  }
  S.CAT.kits = []; // the old fixed kits are replaced by these
}
const areaRule = name => DATA.areas.find(a => a.name === name);
function feeRule() {
  const a = areaRule(store.get('area', ''));
  const g = S.SHOP.delivery, r = { fee: num(g.fee), free_above: num(g.free_above), min_order: num(g.min_order) };
  if (a) { if (a.fee != null) r.fee = num(a.fee); if (a.free_above != null) r.free_above = num(a.free_above); if (a.min_order != null) r.min_order = num(a.min_order); }
  return r;
}

// ---------- kits in the cart (mirrors the server's kit_discount) ----------
const kitById = id => DATA.kits.find(k => k.id === id);
const cartKits = () => { const a = store.get('cartKits', []); return Array.isArray(a) ? a.filter(id => kitById(id)).slice(0, 6) : []; };
function kitDiscount(cart, unitFor) {
  const avail = Object.assign({}, cart); let total = 0;
  [...cartKits()].forEach(id => {
    const k = kitById(id); if (!k) return;
    let ok = true, s = 0;
    for (const it of k.items) { const p = S.P.get(it.id); if (!p || (avail[it.id] || 0) < it.qty) { ok = false; break; } s += unitFor(p, cart[it.id] || 0) * it.qty; }
    if (ok) { k.items.forEach(it => { avail[it.id] -= it.qty; }); total += Math.round(s * num(k.discount_pct)) / 100; }
  });
  return Math.round(total * 100) / 100;
}
const kitIds = cart => { const out = [], seen = {}; cartKits().forEach(id => { out.push(id); seen[id] = 1; }); return out; };
const clearKits = () => store.set('cartKits', []);
const kitTotal = k => k.items.reduce((s, i) => s + (S.P.get(i.id) ? S.P.get(i.id).price * i.qty : 0), 0);
const kitOk = k => k.items.every(i => { const p = S.P.get(i.id); return p && p.stock; });
const kitName = k => (S.lang === 'hi' && k.title_hi) ? k.title_hi : k.title;
const kitDesc = k => (S.lang === 'hi' && k.descr_hi) ? k.descr_hi : k.descr;
function addKit(k) {
  if (!kitOk(k)) return toast(tr('Some items of this kit are out of stock right now. Call us and we will adjust it.', 'इस किट की कुछ चीज़ें अभी स्टॉक में नहीं हैं। हमें कॉल करें।'));
  let n = 0; k.items.forEach(i => { const p = S.P.get(i.id); if (p && p.stock) { S.cart[i.id] = Math.min(S.MAXQ, (S.cart[i.id] || 0) + i.qty); n++; } });
  const ids = cartKits(); if (!ids.includes(k.id)) { ids.push(k.id); store.set('cartKits', ids); }
  S.saveCart(); vib(12);
  toast(tr(`${kitName(k)} added (${n} items). Kit discount applies in your cart.`, `${kitName(k)} जोड़ी (${n} आइटम)। कार्ट में किट छूट लगेगी।`));
  S.route();
}

// ---------- festival banners + countdown ----------
function activeBanners(kind) {
  const t0 = todayYmd();
  return DATA.banners.filter(b => b.kind === kind && (!b.show_from || b.show_from <= t0) && (!b.show_to || b.show_to >= t0))
    .sort((a, b) => String(a.event_date || '9999').localeCompare(String(b.event_date || '9999')) || num(a.sort) - num(b.sort));
}
function daysTo(dateStr) { if (!dateStr) return null; const a = new Date(todayYmd() + 'T00:00:00'), b = new Date(dateStr + 'T00:00:00'); return Math.round((b - a) / 86400000); }
function nextFestival() {
  const t0 = todayYmd();
  return DATA.banners.filter(b => b.kind === 'festival' && b.event_date && b.event_date >= t0).sort((a, b) => a.event_date.localeCompare(b.event_date))[0] || null;
}
const bT = b => (S.lang === 'hi' && b.title_hi) ? b.title_hi : b.title;
const bB = b => (S.lang === 'hi' && b.body_hi) ? b.body_hi : b.body;
function countdownEl(b) {
  const d = daysTo(b.event_date); if (d == null || d < 0) return null;
  const txt = d === 0 ? tr('Today!', 'आज है!') : d === 1 ? tr('Tomorrow', 'कल') : tr(`${d} days to go`, `${d} दिन बाकी`);
  return h('span', { class: 'cd' }, h('b', null, d === 0 ? '🎉' : String(d)), h('small', null, d <= 1 ? txt : tr('days to go', 'दिन बाकी')));
}
function festBanner(b, big) {
  const kit = b.link && /^#\/kit\//.test(b.link) ? b.link : (b.kit_festival ? '#/kits' : '#/kits');
  const sparks = ['✨', '🪔', '🌸', '⭐', '✨', '🎉'].map((e, i) => h('i', { class: 'sp s' + i, 'aria-hidden': 'true' }, b.emoji && i % 2 ? b.emoji : e));
  return h('a', { class: 'fest th-' + b.theme + (big ? ' big' : ''), href: b.link || kit, 'aria-label': bT(b) },
    h('span', { class: 'sparks', 'aria-hidden': 'true' }, sparks),
    h('span', { class: 'big-emoji', 'aria-hidden': 'true' }, b.emoji),
    h('span', { class: 'txt' }, h('b', null, bT(b)), h('small', null, bB(b)), h('em', null, tr('Shop the kit ›', 'किट देखें ›'))),
    countdownEl(b));
}
function dealBanner(b) {
  return h('a', { class: 'deal fade-in', href: b.link || '#/kits' }, h('span', { class: 'de', 'aria-hidden': 'true' }, b.emoji), h('span', null, h('b', null, bT(b)), h('small', null, bB(b))), h('i', { 'aria-hidden': 'true' }, '›'));
}

// ---------- kit cards and pages ----------
function kitCard(k) {
  const sum = kitTotal(k), pct = num(k.discount_pct), final = Math.round(sum * (100 - pct)) / 100, ok = kitOk(k);
  return h('article', { class: 'combo kit fade-in' + (k.kind === 'festival' ? ' fk' : '') },
    h('span', { class: 'b' }, k.emoji + ' ' + (k.kind === 'festival' ? (k.festival || tr('Festival', 'त्योहार')) : tr('Daily needs', 'रोज़ का सामान'))),
    h('div', { class: 'imgs' }, k.items.slice(0, 5).map(i => S.P.get(i.id) ? h('img', { src: S.P.get(i.id).img, alt: '' }) : null)),
    h('h3', null, h('a', { href: '#/kit/' + k.id, class: 'plain' }, kitName(k))), h('p', null, kitDesc(k)),
    h('div', { class: 'ft' }, h('div', null, h('b', { class: 'green' }, rs(Math.round(final))), pct ? h('s', { class: 'small muted' }, ' ' + rs(sum)) : null, h('div', { class: 'small muted' }, `${k.items.length} ${tr('items', 'आइटम')}${pct ? ' · ' + tr(`save ${pct}%`, `${pct}% बचत`) : ''}`)),
      h('div', { class: 'row' }, h('a', { class: 'btn o sm', href: '#/kit/' + k.id }, tr('View', 'देखें')),
        h('button', { class: 'btn g sm', type: 'button', disabled: !ok, onclick: () => addKit(k) }, ok ? tr('+ Add', '+ जोड़ें') : tr('Unavailable', 'उपलब्ध नहीं')))));
}
function festivalKits() {
  const nf = activeBanners('festival')[0] || nextFestival();
  const list = DATA.kits.filter(k => k.kind === 'festival');
  const first = nf ? list.filter(k => k.festival === nf.kit_festival) : [];
  return first.length ? first.concat(list.filter(k => !first.includes(k))) : list;
}
function renderKits(parts) {
  const tab = (parts && parts[0]) || 'all';
  const nf = activeBanners('festival')[0];
  const daily = DATA.kits.filter(k => k.kind === 'daily'), fest = festivalKits();
  const tabs = [['all', tr('All kits', 'सभी किट')], ['daily', tr('Daily needs', 'रोज़ का सामान')], ['festival', tr('Festivals', 'त्योहार')]];
  view(h('h1', { class: 'sec' }, '🎁 ' + tr('Kits: ready baskets from our shelves', 'किट: हमारी दुकान से तैयार टोकरी')),
    h('p', { class: 'small muted' }, tr('Every kit is made from real items in our shop and priced as the sum of the items, with a small kit discount. Open a kit to see what is inside.', 'हर किट हमारी दुकान की असली चीज़ों से बनी है; दाम चीज़ों का जोड़ है, ऊपर से छोटी किट छूट।')),
    h('div', { class: 'chips' }, tabs.map(([k, l]) => h('a', { class: 'chip' + (k === tab ? ' on' : ''), href: '#/kits' + (k === 'all' ? '' : '/' + k) }, l))),
    nf && tab !== 'daily' ? h('div', { class: 'sec' }, festBanner(nf, true)) : null,
    tab !== 'daily' ? sec('🪔 ' + tr('Festival kits', 'त्योहार किट'), null, h('div', { class: 'grid kits' }, fest.map(kitCard))) : null,
    tab !== 'festival' ? sec('🧺 ' + tr('Daily-needs kits', 'रोज़ के सामान की किट'), null, h('div', { class: 'grid kits' }, daily.map(kitCard))) : null,
    h('p', { class: 'small muted' }, tr('Need a kit changed? Call ', 'किट में बदलाव चाहिए? कॉल करें ') + S.SHOP.phone_display + '.'));
}
function renderKit(parts) {
  const k = kitById(parts[0]); if (!k) return renderKits([]);
  const sum = kitTotal(k), pct = num(k.discount_pct), off = Math.round(sum * pct) / 100, final = Math.round(sum - off), ok = kitOk(k);
  const b = k.kind === 'festival' ? DATA.banners.find(x => x.kit_festival === k.festival && x.kind === 'festival') : null;
  view(h('p', { class: 'small' }, h('a', { href: '#/kits' }, '‹ ' + tr('All kits', 'सभी किट'))),
    b ? festBanner(Object.assign({}, b, { link: '#/kit/' + k.id }), true) : h('div', { class: 'panel kithead' }, h('span', { class: 'big-emoji' }, k.emoji), h('div', null, h('h1', null, kitName(k)), h('p', { class: 'small muted' }, kitDesc(k)))),
    b ? h('h1', { class: 'sec' }, k.emoji + ' ' + kitName(k)) : null, b ? h('p', { class: 'small muted' }, kitDesc(k)) : null,
    h('div', { class: 'panel' }, h('h2', null, tr('What is inside', 'किट में क्या है')),
      k.items.map(i => { const p = S.P.get(i.id); return p ? h('div', { class: 'line' }, h('img', { src: p.img, alt: '', loading: 'lazy' }), h('div', { class: 'nm' }, S.pn(p), h('small', null, (p.size || '') + (p.stock ? '' : ' · ' + tr('Out of stock', 'स्टॉक में नहीं')))), h('b', { class: 'small' }, `${i.qty} × ${rs(p.price)} = ${rs(p.price * i.qty)}`)) : null; }),
      h('div', { class: 'bill' }, h('div', null, h('span', null, tr('Items total', 'चीज़ों का जोड़')), h('span', null, rs(sum))),
        pct ? h('div', { class: 'green' }, h('span', null, tr(`Kit discount (${pct}%)`, `किट छूट (${pct}%)`)), h('span', null, '−' + rs(off))) : null,
        h('div', { class: 'tot' }, h('span', null, tr('Kit price', 'किट का दाम')), h('span', null, rs(final)))),
      h('div', { class: 'row' }, h('button', { class: 'btn g', type: 'button', disabled: !ok, onclick: () => addKit(k) }, ok ? '🛒 ' + tr('Add kit to cart', 'किट कार्ट में डालें') : tr('Some items are unavailable', 'कुछ चीज़ें उपलब्ध नहीं')),
        h('button', { class: 'btn o', type: 'button', onclick: () => shareLink(kitName(k), tr(`${kitName(k)} at ${S.SHOP.name}`, `${kitName(k)}, ${S.SHOP.name}`), location.origin + location.pathname + '#/kit/' + k.id) }, '↗ ' + tr('Share', 'शेयर'))),
      h('p', { class: 'small muted' }, tr('You can change quantities in the cart. The kit discount stays while every kit item is still in your cart.', 'कार्ट में मात्रा बदल सकते हैं। जब तक किट की हर चीज़ कार्ट में है, किट छूट मिलेगी।'))));
}
async function shareLink(title, text, url) {
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  S.copy(text + '\n' + url);
}

// ---------- contact page with map ----------
const mapsEmbed = () => 'https://www.google.com/maps?q=' + encodeURIComponent(S.SHOP.address) + '&output=embed';
const dirUrl = () => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(S.SHOP.address);
function renderContact() {
  const SH = S.SHOP, hs = S.hoursState();
  const ar = (DATA.areas.length ? DATA.areas : []).map(a => { const f = (SH.delivery_areas || []).find(x => x.name === a.name) || {}; return [a, f]; });
  view(h('h1', { class: 'sec' }, '📍 ' + tr('Visit or call us', 'आइए या कॉल करें')),
    h('div', { class: 'panel' },
      h('div', { class: 'mapwrap' }, h('iframe', { class: 'mapframe', title: tr('Map of Ganesh Bhandar, Siliguri', 'गणेश भंडार, सिलीगुड़ी का नक्शा'), src: mapsEmbed(), loading: 'lazy', referrerpolicy: 'no-referrer', allowfullscreen: false })),
      h('p', { class: 'small' }, SH.address),
      h('div', { class: 'row' }, h('a', { class: 'btn g', href: SH.maps_url, target: '_blank', rel: 'noopener noreferrer' }, '📍 ' + tr('Open on Google Maps', 'गूगल मैप पर खोलें')),
        h('a', { class: 'btn o', href: dirUrl(), target: '_blank', rel: 'noopener noreferrer' }, '🧭 ' + tr('Get directions', 'रास्ता देखें'))),
      h('div', { class: 'row' }, h('a', { class: 'btn o', href: 'tel:+' + SH.phone }, '📞 ' + tr('Call', 'कॉल')), h('a', { class: 'btn wa', href: 'https://wa.me/' + SH.whatsapp, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'),
        h('button', { class: 'btn o', type: 'button', onclick: () => shareLink(SH.name, tr(`${SH.name}, Siliguri (since ${SH.established}). Order groceries online:`, `${SH.name_hi || SH.name}, सिलीगुड़ी (1988 से)। ऑनलाइन ऑर्डर करें:`), location.origin + location.pathname.replace(/index\.html$/, '')) }, '↗ ' + tr('Share shop', 'दुकान शेयर करें')))),
    h('div', { class: 'panel' }, h('h2', null, '🕘 ' + tr('Opening hours', 'खुलने का समय')),
      h('p', null, h('b', null, tr('Monday to Saturday, 9:30 AM–8:30 PM', 'सोमवार से शनिवार, सुबह 9:30 – रात 8:30'))), h('p', null, tr('Closed on Sundays. Orders placed on Sunday are scheduled for Monday.', 'रविवार को बंद। रविवार के ऑर्डर सोमवार के लिए तय होते हैं।')),
      h('p', { class: 'small ' + (hs.open ? 'green' : 'muted') }, hs.open ? tr('Open now', 'अभी खुला है') : (hs.closedToday ? tr('Closed today. ', 'आज बंद। ') : tr('Closed now. ', 'अभी बंद। ')) + hs.openLabel)),
    h('div', { class: 'panel' }, h('h2', null, '📞 ' + tr('Contact', 'संपर्क')),
      h('p', null, h('a', { href: 'tel:+' + SH.phone, class: 'big-link' }, SH.phone_display), ' ', h('small', { class: 'muted' }, tr('call or WhatsApp', 'कॉल या व्हाट्सऐप'))),
      SH.alt_phone ? h('p', null, h('a', { href: 'tel:+' + SH.alt_phone }, SH.alt_phone_display), ' ', h('small', { class: 'muted' }, tr('alternate', 'दूसरा नंबर'))) : null,
      SH.landline ? h('p', null, h('a', { href: 'tel:' + String(SH.landline).replace(/[^0-9+]/g, '') }, SH.landline), ' ', h('small', { class: 'muted' }, tr('landline', 'लैंडलाइन'))) : null,
      SH.email ? h('p', null, h('a', { href: 'mailto:' + SH.email }, SH.email)) : null),
    ar.length ? h('div', { class: 'panel' }, h('h2', null, '🛵 ' + tr('Delivery areas', 'डिलीवरी के इलाके')),
      h('ul', { class: 'arealist' }, ar.map(([a, f]) => h('li', null, h('b', null, a.name), h('small', null, `${f.eta || ''} · ${a.fee != null ? tr('fee ', 'शुल्क ') + rs(num(a.fee)) : ''}${a.free_above ? tr(', free above ', ', मुफ़्त ') + rs(num(a.free_above)) : ''}${a.min_order ? tr(', min ', ', न्यूनतम ') + rs(num(a.min_order)) : ''}`)))),
      h('a', { class: 'btn o', href: '#/' }, tr('Check my area on the home page', 'होम पेज पर अपना इलाका जाँचें'))) : null);
}

// ---------- location: distance, area detection, pin-drop map ----------
const SHOP_GEO = () => (S.SHOP.shop_geo ? { lat: S.SHOP.shop_geo.lat, lon: S.SHOP.shop_geo.lon } : { lat: 26.7138, lon: 88.4335 });
function km(a, b) {
  const R = 6371, rad = x => x * Math.PI / 180, dLa = rad(b.lat - a.lat), dLo = rad(b.lon - a.lon);
  const q = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(q));
}
function detectArea(lat, lon) {
  const p = { lat, lon }; let best = null;
  DATA.areas.forEach(a => { if (!a.lat) return; const d = km(p, a); if (d <= num(a.radius_km || 2) && (!best || d < best.d)) best = { a, d }; });
  const fromShop = km(p, SHOP_GEO());
  if (best) return { status: 'in', area: best.a, fromShop };
  return { status: fromShop <= 12 ? 'near' : 'far', area: null, fromShop };
}
function setArea(name) { const sel = $('#c-area'); if (sel) { sel.value = name; sel.dispatchEvent(new Event('change')); } else store.set('area', name); }
function areaMsg(r) {
  if (r.status === 'in') { const rule = (() => { const o = store.get('area', ''); store.set('area', r.area.name); const x = feeRule(); store.set('area', o); return x; })();
    return tr(`✅ We deliver to ${r.area.name} (about ${r.fromShop.toFixed(1)} km from the shop). Delivery ${rs(rule.fee)}, free above ${rs(rule.free_above)}, minimum order ${rs(rule.min_order)}.`, `✅ हम ${r.area.name} में डिलीवरी करते हैं (दुकान से लगभग ${r.fromShop.toFixed(1)} किमी)। डिलीवरी ${rs(rule.fee)}, ${rs(rule.free_above)} से ऊपर मुफ़्त, न्यूनतम ऑर्डर ${rs(rule.min_order)}।`); }
  if (r.status === 'near') return tr(`📍 This spot is ${r.fromShop.toFixed(1)} km from the shop and outside our usual routes. We will confirm by phone. Call ${S.SHOP.phone_display}.`, `📍 यह जगह दुकान से ${r.fromShop.toFixed(1)} किमी दूर है और हमारे नियमित रास्तों से बाहर है। हम फ़ोन पर पक्का करेंगे। ${S.SHOP.phone_display}`);
  return tr(`This looks outside our delivery range (${r.fromShop.toFixed(0)} km away). Please call ${S.SHOP.phone_display} to ask.`, `यह हमारी डिलीवरी सीमा से बाहर लगता है (${r.fromShop.toFixed(0)} किमी दूर)। कृपया ${S.SHOP.phone_display} पर पूछें।`);
}
function getPos() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('nogeo'));
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lon: p.coords.longitude }), e => rej(e), { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  });
}
const geoErr = e => (e && e.code === 1) ? tr('Location permission was denied. You can still tap the map to drop a pin, or type your address.', 'लोकेशन की अनुमति नहीं मिली। आप नक्शे पर टैप करके पिन लगा सकते हैं या पता लिखें।') : tr('Could not get your location. Tap the map to drop a pin, or type your address.', 'लोकेशन नहीं मिली। नक्शे पर टैप करके पिन लगाएँ या पता लिखें।');
let leafletP = null;
function loadLeaflet() {
  if (window.L && window.L.map) return Promise.resolve(window.L);
  if (leafletP) return leafletP;
  leafletP = new Promise((res, rej) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/leaflet/leaflet.css'; document.head.append(l);
    const s = document.createElement('script'); s.src = 'vendor/leaflet/leaflet.js';
    s.onload = () => { try { window.L.Icon.Default.imagePath = 'vendor/leaflet/images/'; } catch (e) {} res(window.L); };
    s.onerror = () => { leafletP = null; rej(new Error('map')); }; document.head.append(s);
  });
  return leafletP;
}
function locBox() {
  const msg = h('p', { class: 'small locmsg', 'aria-live': 'polite' }), mapEl = h('div', { class: 'pinmap', hidden: true, role: 'application', 'aria-label': tr('Map: drag the pin to your door', 'नक्शा: पिन को अपने घर तक खिसकाएँ') });
  let map = null, mk = null;
  const apply = (lat, lon) => {
    const r = detectArea(lat, lon); msg.textContent = areaMsg(r);
    if (r.status === 'in') setArea(r.area.name); else setArea('Other (we will confirm)');
    const n = $('#c-notes');
    if (n) { const pin = `Pin: https://maps.google.com/?q=${lat.toFixed(5)},${lon.toFixed(5)}`; const base = n.value.replace(/\s*Pin: https:\/\/maps\.google\.com\/\?q=[-0-9.,]+/g, '').trim(); n.value = (base.slice(0, 200 - pin.length - 1) + ' ' + pin).trim(); }
  };
  const run = async () => {
    msg.textContent = tr('Finding your location…', 'आपकी लोकेशन ढूँढ रहे हैं…'); mapEl.hidden = false;
    let L; try { L = await loadLeaflet(); } catch (e) { msg.textContent = tr('The map could not load. Please type your address.', 'नक्शा नहीं खुला। कृपया पता लिखें।'); return; }
    if (!map) {
      const c = SHOP_GEO(); map = L.map(mapEl, { scrollWheelZoom: false }).setView([c.lat, c.lon], 14);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors', referrerPolicy: 'origin' }).addTo(map);
      mk = L.marker([c.lat, c.lon], { draggable: true, title: tr('Drag me to your door', 'मुझे अपने घर तक खिसकाएँ') }).addTo(map);
      mk.on('dragend', () => { const p = mk.getLatLng(); apply(p.lat, p.lng); });
      map.on('click', e => { mk.setLatLng(e.latlng); apply(e.latlng.lat, e.latlng.lng); });
    }
    setTimeout(() => map.invalidateSize(), 120);
    try { const p = await getPos(); map.setView([p.lat, p.lon], 17); mk.setLatLng([p.lat, p.lon]); apply(p.lat, p.lon); }
    catch (e) { msg.textContent = geoErr(e); }
  };
  return h('div', { class: 'locbox' }, h('button', { class: 'btn o', type: 'button', onclick: run }, '📍 ' + tr('Use my location', 'मेरी लोकेशन लें')), msg, mapEl,
    h('p', { class: 'small muted' }, tr('Your location is only used to pick your area and is added to the delivery note for the rider. It is not stored anywhere else.', 'आपकी लोकेशन सिर्फ़ इलाका चुनने और राइडर के नोट में जोड़ने के लिए है। और कहीं सेव नहीं होती।')));
}

// ---------- substitutes for out-of-stock items ----------
const STOP = new Set(['the', 'and', 'pack', 'pkt', 'packet', 'big', 'small', 'loose', 'set', 'pcs']);
const words = p => String(p.name || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));
const szKey = p => String(p.size || '').replace(/\s+/g, '').toLowerCase();
function substitutes(p, n) {
  const w = new Set(words(p)), out = [];
  S.P.forEach(q => {
    if (q.id === p.id || !q.stock || q.cat !== p.cat) return;
    let sc = 0; words(q).forEach(x => { if (w.has(x)) sc += 3; });
    if (szKey(q) && szKey(q) === szKey(p)) sc += 2;
    sc += Math.max(0, 2 - 2 * Math.abs(q.price - p.price) / Math.max(p.price, 1));
    out.push([sc, q]);
  });
  return out.sort((a, b) => b[0] - a[0]).slice(0, n || 4).map(x => x[1]);
}
const pUrl = id => location.origin + location.pathname + '#/p/' + encodeURIComponent(id);
function slabHint(p) {
  if (!Array.isArray(p.slabs) || !p.slabs.length) return null;
  return h('div', { class: 'slabhint' }, '🏷️ ' + p.slabs.map(s => `${s.min}+ ${rs(Number(s.price))}`).join(' · '));
}
const origCardExtra = X.cardExtra;
X.cardExtra = p => h('span', { class: 'cx' }, origCardExtra(p),
  h('button', { class: 'shr', type: 'button', 'aria-label': tr('Share ', 'शेयर करें ') + p.name, title: tr('Share', 'शेयर'), onclick: () => shareLink(p.name, `${p.name}${p.size ? ' ' + p.size : ''} ${rs(p.price)} · ${S.SHOP.name}`, pUrl(p.id)) }, '↗'),
  p.stock ? slabHint(p) : h('a', { class: 'altchip', href: '#/p/' + encodeURIComponent(p.id) }, tr('See alternatives', 'विकल्प देखें')));
function renderProduct(parts) {
  const p = S.P.get(parts[0]); if (!p) return view(h('div', { class: 'empty' }, h('b', null, tr('Product not found', 'चीज़ नहीं मिली')), h('a', { href: '#/' }, tr('Go to home', 'होम पर जाएँ'))));
  const subs = p.stock ? [] : substitutes(p, 6);
  view(h('p', { class: 'small' }, h('a', { href: '#/c/' + p.cat }, '‹ ' + tr('Back to shop', 'दुकान पर वापस'))),
    h('div', { class: 'pdp' },
      h('div', { class: 'pdp-photo' }, S.pimg ? S.pimg(p, 'pdp-img') : h('img', { src: p.img, alt: p.name, loading: 'lazy' })),
      h('div', { class: 'panel' }, h('h1', null, S.pn(p)), h('p', { class: 'muted' }, p.size || ''), h('p', null, h('b', null, rs(p.price)), p.mrp > p.price ? h('s', { class: 'muted small' }, ' ' + rs(p.mrp)) : null),
        Array.isArray(p.slabs) && p.slabs.length ? h('div', { class: 'note' }, h('b', null, tr('Bulk prices', 'थोक दाम')), h('ul', null, p.slabs.map(s => h('li', null, tr(`Buy ${s.min} or more: ${rs(Number(s.price))} each`, `${s.min} या ज़्यादा लें: ${rs(Number(s.price))} प्रति`))))) : null,
        !p.stock ? h('div', { class: 'note' }, tr('Out of stock right now. Call us and we will tell you when it is back, or choose a similar item below.', 'अभी स्टॉक में नहीं। हमें कॉल करें, या नीचे कोई मिलती-जुलती चीज़ चुनें।')) : null,
        h('div', { class: 'row' }, h('button', { class: 'btn o', type: 'button', onclick: () => shareLink(p.name, `${p.name} ${rs(p.price)} · ${S.SHOP.name}`, pUrl(p.id)) }, '↗ ' + tr('Share this item', 'शेयर करें')),
          h('a', { class: 'btn wa', href: 'https://wa.me/' + S.SHOP.whatsapp + '?text=' + encodeURIComponent(`Hi, I want ${p.name} ${p.size || ''}`.trim()), target: '_blank', rel: 'noopener noreferrer' }, tr('Ask on WhatsApp', 'व्हाट्सऐप पर पूछें'))),
        h('p', { class: 'small muted' }, tr('Item photos are credited on our ', 'चीज़ों की फ़ोटो का श्रेय '), h('a', { href: 'credits.html' }, tr('photo credits', 'फ़ोटो क्रेडिट')), tr(' page.', ' पृष्ठ पर है।')))),
    subs.length ? sec(tr('Similar items in stock', 'मिलती-जुलती चीज़ें, स्टॉक में'), null, h('div', { class: 'strip' }, subs.map(card))) : null);
}
const origCartTools = X.cartTools;
X.cartTools = ids => {
  const oos = ids.map(id => S.P.get(id)).filter(p => p && !p.stock);
  const box = origCartTools(ids);
  if (!oos.length) return box;
  return h('div', null, h('div', { class: 'panel' }, h('h2', null, '🔄 ' + tr('Out of stock: try these instead', 'स्टॉक में नहीं: इन्हें आज़माएँ')),
    oos.slice(0, 3).map(p => h('div', null, h('p', { class: 'small' }, h('b', null, p.name), ' ', tr('is out of stock.', 'स्टॉक में नहीं है।')), h('div', { class: 'strip' }, substitutes(p, 4).map(card))))), box);
};

// ---------- printable price list ----------
function renderPriceList() {
  const cats = S.CAT.categories, all = Array.from(S.P.values()).filter(p => p.price > 0), d = S.ist().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  view(h('div', { class: 'pl' },
    h('div', { class: 'noprint row' }, h('button', { class: 'btn g', type: 'button', onclick: () => window.print() }, '🖨️ ' + tr('Print / Save as PDF', 'प्रिंट / PDF सेव करें')), h('a', { class: 'btn o', href: '#/' }, tr('Back', 'वापस'))),
    h('h1', null, `${S.SHOP.name} · ${tr('Price list', 'दाम सूची')}`), h('p', { class: 'small' }, `${S.SHOP.address} · ${S.SHOP.phone_display} · ${tr('Prices as on', 'दाम')} ${d}. ${tr('Prices can change; loose items change with the daily market.', 'दाम बदल सकते हैं; खुली चीज़ों के दाम रोज़ के बाज़ार से बदलते हैं।')}`),
    cats.map(c => { const rows = all.filter(p => p.cat === c.id); if (!rows.length) return null;
      return h('section', { class: 'plcat' }, h('h2', null, (c.emoji || '') + ' ' + (S.lang === 'hi' && c.name_hi ? c.name_hi : c.name)),
        h('table', null, h('thead', null, h('tr', null, h('th', null, tr('Item', 'चीज़')), h('th', null, tr('Size', 'मात्रा')), h('th', { class: 'r' }, tr('Price', 'दाम')))),
          h('tbody', null, rows.map(p => h('tr', null, h('td', null, p.name + (p.stock ? '' : ' (out of stock)')), h('td', null, p.size || ''), h('td', { class: 'r' }, rs(p.price)))))));
    })));
}

// ---------- order-again reminder + on-open notifications (no server, no outbound messages) ----------
async function notify(title, body, tag) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
    const seen = store.get('notifAt', {}), now = Date.now(); if (seen[tag] && now - seen[tag] < 3 * 86400000) return;
    const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return;
    await reg.showNotification(title, { body, icon: 'icon-192.png', badge: 'icon-192.png', tag, data: { url: './' } });
    seen[tag] = now; store.set('notifAt', seen);
  } catch (e) {}
}
function reminderInfo(orders) {
  if (!orders.length) return null;
  const ts = orders.map(o => new Date(o.at).getTime()).filter(Boolean).sort((a, b) => b - a); if (!ts.length) return null;
  let thr = 14; if (ts.length >= 3) { const gaps = []; for (let i = 0; i < ts.length - 1; i++) gaps.push((ts[i] - ts[i + 1]) / 86400000); thr = Math.min(30, Math.max(7, Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length))); }
  const days = Math.floor((Date.now() - ts[0]) / 86400000); if (days < thr) return null;
  const last = orders.slice().sort((a, b) => new Date(b.at) - new Date(a.at))[0];
  return { days, last };
}
async function reminderBox(box) {
  let orders = []; try { orders = await X.allOrders(); } catch (e) {}
  const r = reminderInfo(orders); if (!r) return;
  const items = (r.last.items || []).filter(i => S.P.get(i.id) && S.P.get(i.id).stock).map(i => [i.id, i.qty]);
  if (!items.length) return;
  const canAsk = 'Notification' in window && Notification.permission === 'default';
  box.append(h('section', { class: 'sec' }, h('div', { class: 'remind fade-in' }, h('b', null, '🔁 ' + tr(`It has been ${r.days} days since your last order`, `आपके पिछले ऑर्डर को ${r.days} दिन हो गए`)),
    h('small', null, tr('Order your usual items again in one tap?', 'अपनी रोज़ की चीज़ें एक टैप में फिर मँगाएँ?')),
    h('div', { class: 'row' }, h('button', { class: 'btn g sm', type: 'button', onclick: () => { const n = X.addItems(items); toast(tr(`${n} items added`, `${n} आइटम जोड़े`)); go('#/cart'); } }, '⚡ ' + tr('Order again', 'फिर मँगाएँ')),
      canAsk ? h('button', { class: 'btn o sm', type: 'button', onclick: async e => { try { const p = await Notification.requestPermission(); toast(p === 'granted' ? tr('Reminders on. We only remind you when you open the app.', 'रिमाइंडर चालू। ऐप खोलने पर ही याद दिलाएँगे।') : tr('Reminders stay off', 'रिमाइंडर बंद रहेंगे')); e.target.hidden = true; } catch (er) {} } }, '🔔 ' + tr('Remind me', 'याद दिलाएँ')) : null))));
  notify(tr('Time to restock?', 'सामान भरने का समय?'), tr(`It has been ${r.days} days. Order your usual items from ${S.SHOP.name}.`, `${r.days} दिन हो गए। ${S.SHOP.name} से अपना सामान मँगाएँ।`), 'reorder');
}

// ---------- home sections ----------
function areaChecker() {
  const out = h('p', { class: 'small', 'aria-live': 'polite' });
  const sel = h('select', { class: 'inp', id: 'ac-area', 'aria-label': tr('Your area', 'आपका इलाका') }, h('option', { value: '' }, tr('Choose your area', 'अपना इलाका चुनें')), (S.SHOP.delivery_areas || []).map(a => h('option', { selected: store.get('area', '') === a.name }, a.name)), h('option', { value: 'Other' }, tr('Other / not listed', 'अन्य / सूची में नहीं')));
  const show = name => {
    if (!name) { out.textContent = ''; return; }
    if (name === 'Other') { out.textContent = tr(`We may still deliver to you. Call ${S.SHOP.phone_display} and we will confirm.`, `हम शायद फिर भी डिलीवरी कर सकें। ${S.SHOP.phone_display} पर कॉल करें।`); return; }
    store.set('area', name); const f = (S.SHOP.delivery_areas || []).find(a => a.name === name) || {}, r = feeRule();
    out.textContent = `✅ ${name}: ${f.eta || ''}. ${tr('Delivery', 'डिलीवरी')} ${rs(r.fee)}, ${tr('free above', 'मुफ़्त')} ${rs(r.free_above)}, ${tr('minimum', 'न्यूनतम')} ${rs(r.min_order)}.`;
  };
  sel.addEventListener('change', () => show(sel.value));
  const geo = h('button', { class: 'btn o sm', type: 'button', onclick: async () => {
    out.textContent = tr('Finding you…', 'ढूँढ रहे हैं…');
    try { const p = await getPos(), r = detectArea(p.lat, p.lon); out.textContent = areaMsg(r); if (r.status === 'in') { store.set('area', r.area.name); sel.value = r.area.name; } } catch (e) { out.textContent = geoErr(e); }
  } }, '📍 ' + tr('Use my location', 'मेरी लोकेशन'));
  if (sel.value) show(sel.value);
  return h('section', { class: 'sec' }, h('div', { class: 'panel areachk' }, h('h2', null, '🛵 ' + tr('Do we deliver to you?', 'क्या हम आपके यहाँ डिलीवरी करते हैं?')), h('div', { class: 'row' }, sel, geo), out,
    h('a', { class: 'small', href: '#/contact' }, tr('Shop location & map ›', 'दुकान का पता और नक्शा ›'))));
}
const MORE = () => [['🎤', tr('Hindi voice order', 'बोलकर ऑर्डर'), '#/voice'], ['💌', tr('Greeting card', 'शुभकामना कार्ड'), '#/greet'], ['🖨️', tr('Price list', 'दाम सूची'), '#/pricelist'], ['📍', tr('Contact & map', 'संपर्क और नक्शा'), '#/contact']];
const origHomeTop = X.homeTop, origHomeMid = X.homeMid;
X.homeTop = () => {
  const w = h('div', null), hs = S.hoursState();
  if (!hs.open) w.append(h('section', { class: 'sec' }, h('div', { class: 'closedban fade-in', role: 'status' },
    h('b', null, hs.closedToday ? tr(`🔒 We are closed today (${hs.dayName})`, `🔒 आज दुकान बंद है (${hs.dayName})`) : tr('🔒 The shop is closed right now', '🔒 दुकान अभी बंद है')),
    h('small', null, tr('You can still order now. It is saved and packed when we open: ', 'आप अभी भी ऑर्डर कर सकते हैं। खुलने पर पैक होगा: ') + hs.openLabel + '.'),
    h('a', { class: 'btn o sm', href: 'tel:+' + S.SHOP.phone }, '📞 ' + S.SHOP.phone_display))));
  const deal = activeBanners('deal')[0]; if (deal) w.append(h('section', { class: 'sec' }, dealBanner(deal)));
  const fb = activeBanners('festival')[0]; if (fb) w.append(h('section', { class: 'sec' }, festBanner(fb, true)));
  const rem = h('div'); w.append(rem); reminderBox(rem);
  w.append(origHomeTop());
  w.append(h('section', { class: 'sec' }, h('div', { class: 'qtiles', role: 'list' }, MORE().map(([e, l, a]) => h('a', { class: 'qt fade-in', href: a, role: 'listitem' }, h('i', { 'aria-hidden': 'true' }, e), h('span', null, l))))));
  w.append(areaChecker());
  return w;
};
X.homeMid = () => {
  const fest = festivalKits().slice(0, 8), daily = DATA.kits.filter(k => k.kind === 'daily').slice(0, 8), nf = nextFestival();
  const d = nf ? daysTo(nf.event_date) : null;
  return h('div', null,
    fest.length ? sec((nf ? nf.emoji + ' ' : '🪔 ') + tr('Festival kits', 'त्योहार किट'), [tr('All kits', 'सभी किट'), '#/kits/festival'], h('div', { class: 'strip' }, fest.map(kitCard))) : null,
    daily.length ? sec('🧺 ' + tr('Ready kits for daily needs', 'रोज़ की ज़रूरत की तैयार किट'), [tr('All kits', 'सभी किट'), '#/kits/daily'], h('div', { class: 'strip' }, daily.map(kitCard))) : null,
    origHomeMid());
};

// ---------- delivery rating ----------
function rateOrder(o) {
  if (!S.sb) return null;
  if (o.rating) return h('div', { class: 'panel' }, h('h2', null, '⭐ ' + tr('Your delivery rating', 'आपकी डिलीवरी रेटिंग')), h('p', { class: 'stars big' }, '★'.repeat(o.rating) + '☆'.repeat(5 - o.rating)), o.feedback ? h('p', { class: 'small' }, '“' + o.feedback + '”') : null);
  let stars = 0; const btns = [], fb = h('textarea', { class: 'inp', maxlength: 300, rows: 2, placeholder: tr('Tell us how delivery went (optional)', 'डिलीवरी कैसी रही? (ज़रूरी नहीं)'), 'aria-label': tr('Feedback', 'सुझाव') });
  const paint = () => btns.forEach((b, i) => { b.classList.toggle('on', i < stars); b.setAttribute('aria-pressed', i < stars); });
  const row = h('div', { class: 'rate big', role: 'group', 'aria-label': tr('Rate your delivery', 'डिलीवरी को रेटिंग दें') }, [1, 2, 3, 4, 5].map(n => { const b = h('button', { type: 'button', 'aria-label': n + ' stars', onclick: () => { stars = n; paint(); } }, '★'); btns.push(b); return b; }));
  return h('div', { class: 'panel' }, h('h2', null, '⭐ ' + tr('How was the delivery?', 'डिलीवरी कैसी रही?')), row, fb,
    h('button', { class: 'btn g', type: 'button', onclick: async e => { if (!stars) return toast(tr('Please choose 1 to 5 stars', '1 से 5 स्टार चुनें')); e.target.disabled = true;
      const { error } = await S.sb.rpc('rate_order', { p_order_no: o.order_no, p_stars: stars, p_text: clean(fb.value, 300) }); if (error) { e.target.disabled = false; return toast(error.message); } toast(tr('Thank you for your feedback!', 'आपके सुझाव के लिए धन्यवाद!')); go('#/track/' + encodeURIComponent(o.order_no)); } }, tr('Send rating', 'रेटिंग भेजें')));
}

// ---------- shareable festive greeting card (canvas PNG with shop branding) ----------
const PAL = { diwali: ['#7c2d12', '#f59e0b'], holi: ['#be185d', '#7c3aed'], durga: ['#b91c1c', '#f59e0b'], ganesh: ['#c2410c', '#facc15'], krishna: ['#1e3a8a', '#38bdf8'], rakhi: ['#9d174d', '#fb7185'],
  eid: ['#064e3b', '#fbbf24'], xmas: ['#14532d', '#dc2626'], chhath: ['#9a3412', '#fde68a'], sankranti: ['#0369a1', '#fbbf24'], wedding: ['#7f1d1d', '#fcd34d'], puja: ['#78350f', '#fbbf24'], karva: ['#4c1d95', '#f9a8d4'], plain: ['#166534', '#fcd34d'] };
function wrapText(ctx, text, x, y, maxW, lh) {
  const ws = String(text).split(/\s+/); let line = '', yy = y;
  ws.forEach(w => { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, yy); line = w; yy += lh; } else line = t; });
  if (line) ctx.fillText(line, x, yy); return yy;
}
function drawCard(cv, o) {
  const W = 1080, H = 1350; cv.width = W; cv.height = H; const c = cv.getContext('2d'), pal = PAL[o.theme] || PAL.plain;
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.globalAlpha = 0.14; c.fillStyle = '#fff'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc((i * 211) % W, (i * 337) % (H - 300), 40 + (i % 4) * 26, 0, 7); c.fill(); } c.globalAlpha = 1;
  c.fillStyle = '#ffffff22'; c.fillRect(40, 40, W - 80, H - 80); c.strokeStyle = '#ffffffaa'; c.lineWidth = 4; c.strokeRect(40, 40, W - 80, H - 80);
  c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '260px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif'; c.fillText(o.emoji || '🎉', W / 2, 360);
  c.font = 'bold 84px system-ui, "Noto Sans Devanagari", sans-serif'; const ty = wrapText(c, o.title, W / 2, 520, W - 200, 100);
  c.font = '48px system-ui, "Noto Sans Devanagari", sans-serif'; c.fillStyle = '#fffffff0'; const my = wrapText(c, o.message, W / 2, ty + 100, W - 220, 66);
  if (o.from) { c.font = 'italic bold 46px system-ui, "Noto Sans Devanagari", sans-serif'; c.fillStyle = '#fff'; c.fillText('— ' + o.from, W / 2, Math.min(my + 100, H - 330)); }
  c.fillStyle = '#00000066'; c.fillRect(40, H - 280, W - 80, 240);
  c.fillStyle = '#fff'; c.font = 'bold 54px system-ui, "Noto Sans Devanagari", sans-serif'; c.fillText(S.SHOP.name, W / 2, H - 190);
  c.font = '36px system-ui, "Noto Sans Devanagari", sans-serif'; c.fillText(`Since ${S.SHOP.established} · Station Feeder Road, Siliguri`, W / 2, H - 135); c.fillText(`📞 ${S.SHOP.phone_display}`, W / 2, H - 82);
}
function renderGreet() {
  const fests = DATA.banners.filter(b => b.kind === 'festival'), nf = activeBanners('festival')[0] || nextFestival() || fests[0];
  const st = { b: nf || { title: 'Happy Festival', title_hi: 'शुभ त्योहार', emoji: '🎉', theme: 'plain' }, from: store.get('greetFrom', '') };
  const defMsg = b => S.lang === 'hi' ? `आपको और आपके परिवार को ${b.title_hi || b.title} की हार्दिक शुभकामनाएँ! खुशियाँ और समृद्धि आपके घर आए।` : `Wishing you and your family a very happy ${b.title}! May your home be full of joy, health and prosperity.`;
  const cv = h('canvas', { class: 'greetcv', width: 1080, height: 1350, role: 'img', 'aria-label': tr('Greeting card preview', 'कार्ड का प्रीव्यू') });
  const msg = h('textarea', { class: 'inp', id: 'g-msg', maxlength: 200, rows: 3, 'aria-label': tr('Message', 'संदेश') }), from = h('input', { class: 'inp', id: 'g-from', maxlength: 40, placeholder: tr('Your name (optional)', 'आपका नाम (ज़रूरी नहीं)'), value: st.from, 'aria-label': tr('From', 'भेजने वाला') });
  const sel = h('select', { class: 'inp', id: 'g-fest', 'aria-label': tr('Festival', 'त्योहार') }, (fests.length ? fests : [st.b]).map((b, i) => h('option', { value: i, selected: b === st.b }, (b.emoji || '') + ' ' + bT(b))));
  const draw = () => { const b = fests.length ? fests[Number(sel.value)] : st.b; drawCard(cv, { theme: b.theme, emoji: b.emoji, title: bT(b), message: clean(msg.value, 200), from: clean(from.value, 40) }); };
  const reset = () => { const b = fests.length ? fests[Number(sel.value)] : st.b; msg.value = defMsg(b); draw(); };
  sel.addEventListener('change', reset); msg.addEventListener('input', draw); from.addEventListener('input', () => { store.set('greetFrom', from.value); draw(); });
  const toBlob = () => new Promise(r => cv.toBlob(r, 'image/png'));
  view(h('h1', { class: 'sec' }, '💌 ' + tr('Festive greeting card', 'त्योहार का शुभकामना कार्ड')), h('p', { class: 'small muted' }, tr('Make a card with our shop branding and share it on WhatsApp or anywhere.', 'हमारी दुकान की ब्रांडिंग वाला कार्ड बनाएँ और व्हाट्सऐप आदि पर भेजें।')),
    h('div', { class: 'panel' }, sel, msg, from,
      h('div', { class: 'row' }, h('button', { class: 'btn g', type: 'button', onclick: async () => { const bl = await toBlob(), f = new File([bl], 'gb-ganesh-bhandar-greeting.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: S.SHOP.name }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
          const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast(tr('Card saved to your downloads', 'कार्ड डाउनलोड हो गया')); } }, '↗ ' + tr('Share / Save card', 'शेयर / सेव करें')))),
    h('div', { class: 'panel' }, cv));
  reset();
}

// ---------- Hindi / English voice ordering: speak a list, we match it to items ----------
function renderVoice() {
  let rows = [];
  const LP = window.GBList;
  const ta = h('textarea', { class: 'inp', id: 'v-text', rows: 3, maxlength: 1000, placeholder: tr('e.g. 2 kg atta, ek kilo cheeni, aadha kilo dal', 'जैसे: 2 किलो आटा, एक किलो चीनी, आधा किलो दाल') });
  const out = h('div', { class: 'vout', 'aria-live': 'polite' });
  const hint = h('p', { class: 'mic-hint muted small' }, tr('Tap the mic and say your whole list. We stop when you pause.', 'माइक दबाकर पूरी लिस्ट बोलें। रुकते ही हम सुनना बंद कर देंगे।'));
  const lang = h('select', { class: 'inp', id: 'v-lang', 'aria-label': tr('Language', 'भाषा') }, h('option', { value: 'hi-IN', selected: S.lang === 'hi' }, 'हिन्दी (Hindi)'), h('option', { value: 'en-IN', selected: S.lang !== 'hi' }, 'English'));
  const lineTotal = r => {
    if (!r.pick) return 0;
    const q = Number(r.qty) || 0;
    return (S.unitFor ? S.unitFor(r.pick, q) : r.pick.price) * q;
  };
  const allTotal = () => rows.reduce((s, r) => s + lineTotal(r), 0);
  const stepOf = r => (r.qty && !Number.isInteger(Number(r.qty))) || (r.wantUnit && r.wantUnit !== 'pc' && r.wantUnit !== 'dozen' && r.wantUnit !== 'bottle') ? 0.5 : 1;
  const draw = () => {
    out.textContent = '';
    if (!rows.length) return;
    const cards = rows.map((r, i) => {
      const said = r.said || r.line || r.name || '';
      const step = stepOf(r);
      const minQ = step < 1 ? 0.5 : 1;
      const rm = h('button', { class: 'vrm', type: 'button', 'aria-label': tr('Remove', 'हटाएँ'), onclick: () => { rows.splice(i, 1); draw(); } }, '×');
      if (!r.pick && !(r.cands && r.cands.length)) {
        return h('div', { class: 'vcard vmiss' }, h('div', { class: 'nm' }, h('span', { class: 'said' }, '“' + said + '”'), h('small', null, tr('We could not find this. Try another name, or call us.', 'यह नहीं मिला। दूसरा नाम लिखें, या हमें कॉल करें।'))), rm);
      }
      const label = (!r.pick || r.confidence === 'low' || r.confidence === 'mid')
        ? tr('Did you mean', 'क्या आप यह कहना चाह रहे थे')
        : tr('Matched', 'मेल');
      const cands = (r.cands && r.cands.length) ? r.cands : (r.pick ? [r.pick] : []);
      if (r.pick && !cands.some(c => c.id === r.pick.id)) cands.unshift(r.pick);
      const selp = h('select', { class: 'inp', 'aria-label': tr('Choose item', 'चीज़ चुनें'), onchange: e => {
        r.pick = cands.find(c => c.id === e.target.value) || r.pick;
        if (LP && r.wantQty && r.pick) {
          const again = LP.matchList((r.wantQty || '') + ' ' + (r.wantUnit || '') + ' ' + r.pick.name, [r.pick].concat(cands), (S.CAT && S.CAT.aliases) || {}, S.MAXQ)[0];
          if (again && again.pick && again.pick.id === r.pick.id) r.qty = again.qty;
        }
        draw();
      } }, cands.map(c => h('option', { value: c.id, selected: r.pick && c.id === r.pick.id }, `${c.name}${c.size ? ' · ' + c.size : ''} · ${rs(c.price)}`)));
      const qty = Number(r.qty) || minQ;
      const stepEl = h('span', { class: 'step' },
        h('button', { type: 'button', 'aria-label': tr('Less', 'कम'), onclick: () => { r.qty = Math.max(minQ, Math.round((qty - step) * 100) / 100); draw(); } }, '−'),
        h('span', null, qty),
        h('button', { type: 'button', 'aria-label': tr('More', 'ज़्यादा'), onclick: () => { r.qty = Math.min(S.MAXQ, Math.round((qty + step) * 100) / 100); draw(); } }, '+'));
      const img = (S.pimg && r.pick) ? S.pimg(r.pick) : null;
      const price = h('b', { class: 'vprice' }, rs(lineTotal(r)));
      return h('div', { class: 'vcard' },
        img,
        h('div', { class: 'nm' }, h('span', { class: 'said' }, '“' + said + '”'), h('span', { class: 'dym' }, label), selp),
        stepEl, price, rm);
    });
    const n = rows.filter(r => r.pick).length;
    const add = h('button', { class: 'btn g full', type: 'button', disabled: !n, onclick: () => {
      const pack = rows.filter(r => r.pick).map(r => [r.pick.id, r.qty]);
      const added = X.addItems(pack);
      toast(tr(`${added} items added to cart`, `${added} आइटम कार्ट में जोड़े`));
      go('#/cart');
    } }, '🛒 ' + tr('Add all to cart', 'सब कार्ट में डालें') + (n ? ' · ' + rs(allTotal()) : ''));
    out.append(h('div', { class: 'panel' }, h('h2', null, tr('We found', 'हमें मिला')), cards, add));
  };
  const find = () => {
    const raw = (ta.value || '').trim();
    if (!raw) { rows = []; draw(); return toast(tr('Please say or type some items first', 'पहले कुछ चीज़ें बोलें या लिखें')); }
    if (X.parseShoppingList) rows = X.parseShoppingList(raw);
    else if (LP && LP.matchList) rows = LP.matchList(raw, Array.from(S.P.values()), (S.CAT && S.CAT.aliases) || {}, S.MAXQ);
    else rows = [];
    if (!rows.length) toast(tr('Please say or type some items first', 'पहले कुछ चीज़ें बोलें या लिखें'));
    draw();
  };
  const mic = h('button', { class: 'btn g bigmic', type: 'button', 'aria-pressed': 'false', 'aria-label': tr('Tap and speak your list', 'टैप करके अपनी लिस्ट बोलें'), onclick: e => {
    if (!X.listenVoice) return toast(tr('Voice search not available on this phone, please type', 'इस फ़ोन पर बोलकर खोज उपलब्ध नहीं, लिखकर खोजें'));
    X.listenVoice(text => { ta.value = (LP ? LP.cleanSpeech(text) : String(text || '').trim()); find(); }, lang.value, e.currentTarget, {
      list: true,
      onInterim: t => { ta.value = String(t || ''); }
    });
  } }, '🎤');
  view(h('h1', { class: 'sec' }, '🎤 ' + tr('Order by voice', 'बोलकर ऑर्डर करें')),
    h('p', { class: 'small muted' }, tr('Say your list, like “2 kg atta, ek kilo cheeni aur aadha kilo dal”. Each item gets its own card. Check, then add all to the cart.', 'अपनी लिस्ट बोलें, जैसे “2 किलो आटा, एक किलो चीनी और आधा किलो दाल”। हर चीज़ का अलग कार्ड बनेगा। जाँच कर सब कार्ट में डालें।')),
    h('div', { class: 'panel' }, lang, h('div', { class: 'microw' }, mic, hint, h('p', { class: 'mic-live' }, tr('Listening… speak now', 'सुन रहे हैं… अब बोलें'))), ta, h('button', { class: 'btn o', type: 'button', onclick: find }, tr('Find items', 'चीज़ें ढूँढें'))), out);
}

// ---------- call / WhatsApp buttons, account links, wiring ----------
function fabs() {
  if ($('.fabs')) return;
  document.body.append(h('div', { class: 'fabs noprint' },
    h('a', { class: 'fab wa', href: 'https://wa.me/' + S.SHOP.whatsapp, target: '_blank', rel: 'noopener noreferrer', 'aria-label': tr('Order on WhatsApp', 'व्हाट्सऐप पर ऑर्डर') }, 'WA'),
    h('a', { class: 'fab call', href: 'tel:+' + S.SHOP.phone, 'aria-label': tr('Call the shop', 'दुकान को कॉल करें') + ' ' + S.SHOP.phone_display }, '📞')));
}
const origAccountLinks = X.accountLinks;
X.accountLinks = () => h('div', null, origAccountLinks(), h('div', { class: 'panel' }, h('h2', null, tr('More from the shop', 'दुकान से और')),
  h('div', { class: 'qtiles' }, [['🧺', tr('Kits', 'किट'), '#/kits'], ['💌', tr('Greeting card', 'शुभकामना कार्ड'), '#/greet'], ['🖨️', tr('Price list', 'दाम सूची'), '#/pricelist'], ['🎤', tr('Voice order', 'बोलकर ऑर्डर'), '#/voice'], ['📍', tr('Contact & map', 'संपर्क और नक्शा'), '#/contact']].map(([e, l, a]) => h('a', { class: 'qt', href: a }, h('i', { 'aria-hidden': 'true' }, e), h('span', null, l))))));
const origAfterInit = X.afterInit;
X.afterInit = () => {
  origAfterInit(); fabs();
  // offer notifications: shown only when the app is opened, never sent from a server
  const b = activeBanners('deal')[0] || activeBanners('festival')[0];
  if (b) notify(bT(b), bB(b) || bT(b), 'banner-' + (b.id || b.title));
};

// ---------- customer bill (printable; GSTIN only if the shop admin has set one) ----------
async function renderBill(no) {
  no = clean(no || '', 30); let o = null;
  if (S.sb && S.user) { try { const { data } = await S.sb.from('orders').select('*').eq('order_no', no).maybeSingle(); o = data; } catch (e) {} }
  if (!o) return view(h('div', { class: 'empty' }, h('b', null, tr('Bill not found', 'बिल नहीं मिला')), h('p', { class: 'small' }, tr('Sign in to see the bill of your own orders.', 'अपने ऑर्डर का बिल देखने के लिए साइन इन करें।')), h('a', { href: '#/orders' }, tr('My orders', 'मेरे ऑर्डर'))));
  const a = o.address || {}, B = DATA.business || {}, gst = String(B.gstin || '').trim(), items = o.items || [];
  const when = new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
  const row = (l, v, b) => h('tr', { class: b ? 'tot' : '' }, h('td', { colspan: 3 }, l), h('td', { class: 'r' }, v));
  view(h('div', { class: 'pl billslip' },
    h('div', { class: 'noprint row' }, h('button', { class: 'btn g', type: 'button', onclick: () => window.print() }, '🖨️ ' + tr('Print / Save as PDF', 'प्रिंट / PDF सेव करें')), h('a', { class: 'btn o', href: '#/track/' + encodeURIComponent(no) }, tr('Back to order', 'ऑर्डर पर वापस'))),
    h('h1', null, S.SHOP.name), h('p', { class: 'small' }, S.SHOP.address), h('p', { class: 'small' }, `${tr('Phone', 'फ़ोन')}: ${S.SHOP.phone_display}` + (S.SHOP.alt_phone_display ? ' · ' + S.SHOP.alt_phone_display : '') + (S.SHOP.landline ? ' · ' + S.SHOP.landline : '')), gst ? h('p', { class: 'small' }, 'GSTIN: ' + gst) : null,
    h('h2', null, tr('Bill / Order slip', 'बिल / ऑर्डर पर्ची') + ' · ' + no), h('p', { class: 'small' }, `${when} IST · ${tr('Status', 'स्थिति')}: ${o.status}`),
    h('p', { class: 'small' }, `${tr('To', 'ग्राहक')}: ${o.name} · ${o.phone}`), h('p', { class: 'small' }, `${a.line1 || ''}${a.landmark ? ', ' + a.landmark : ''}, ${a.area || ''} ${a.pincode || ''}`),
    h('table', null, h('thead', null, h('tr', null, h('th', null, tr('Item', 'चीज़')), h('th', { class: 'r' }, tr('Qty', 'मात्रा')), h('th', { class: 'r' }, tr('Rate', 'दर')), h('th', { class: 'r' }, tr('Amount', 'रकम')))),
      h('tbody', null, items.map(i => h('tr', null, h('td', null, i.name + (i.size ? ' · ' + i.size : '')), h('td', { class: 'r' }, i.qty), h('td', { class: 'r' }, rs(i.price)), h('td', { class: 'r' }, rs(num(i.price) * num(i.qty))))),
        row(tr('Items total', 'सामान का जोड़'), rs(o.item_total)), num(o.kit_discount) ? row(tr('Kit discount', 'किट छूट'), '− ' + rs(o.kit_discount)) : null, num(o.discount) ? row(tr('Discount / points', 'छूट / पॉइंट्स'), '− ' + rs(num(o.discount) - num(o.kit_discount))) : null,
        row(tr('Delivery', 'डिलीवरी'), num(o.delivery_fee) ? rs(o.delivery_fee) : tr('Free', 'फ्री')), row(tr('Total', 'कुल'), rs(o.total), true))),
    h('p', { class: 'small' }, `${tr('Payment', 'भुगतान')}: ${o.payment === 'cod' ? tr('Cash on delivery', 'डिलीवरी पर कैश') : o.payment_verified ? tr('UPI, received', 'UPI, मिल गया') : tr('UPI (to be confirmed by the shop)', 'UPI (दुकान पुष्टि करेगी)')}`),
    gst ? null : h('p', { class: 'small muted' }, tr('This is an order slip, not a tax invoice.', 'यह ऑर्डर पर्ची है, टैक्स इनवॉइस नहीं।')), h('p', { class: 'small' }, tr('Thank you for shopping with us!', 'हमारे यहाँ से ख़रीदारी के लिए धन्यवाद!'))));
}
const _share = X.shareStatusBtn;
X.shareStatusBtn = function (no, ...rest) { const f = document.createDocumentFragment(); f.append(_share(no, ...rest), h('a', { class: 'btn o', href: '#/bill/' + encodeURIComponent(no) }, '🧾 ' + tr('Bill', 'बिल'))); return f; };

Object.assign(X.routes, { bill: renderBill, kits: renderKits, kit: renderKit, contact: renderContact, p: renderProduct, pricelist: renderPriceList, greet: renderGreet, voice: renderVoice });
Object.assign(X.nav, { kit: 'home', kits: 'home', p: 'cat' });
Object.assign(X, { loadData, feeRule, kitDiscount, kitIds, clearKits, locBox, rateOrder, extras: true });
})();
