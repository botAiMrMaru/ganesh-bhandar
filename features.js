/* Ganesh Bhandar: extra customer features (monthly list, monthly ration, Ganesh Bhandar Points, referrals, voice search,
   list-to-cart, family cart share, festival kits, recipes, price alerts, khata view, heritage page, onboarding).
   Uses window.GBS from app.js. No third-party code, no trackers. */
(() => {
'use strict';
const S = window.GBS; if (!S) return;
const { h, $, $$, rs, clean, store, toast, go, view, sec, card } = S;
const L = () => S.lang === 'hi';
const tr = (en, hi) => (L() ? hi : en);
const nowIst = () => S.ist();
const HI = { 'आटा': 'atta', 'आटे': 'atta', 'चावल': 'rice', 'चीनी': 'sugar', 'शक्कर': 'sugar', 'नमक': 'salt', 'दाल': 'dal', 'तेल': 'oil', 'घी': 'ghee', 'हल्दी': 'haldi',
  'मिर्च': 'mirchi', 'मिर्ची': 'mirchi', 'जीरा': 'jeera', 'धनिया': 'dhania', 'चाय': 'tea', 'साबुन': 'soap', 'अगरबत्ती': 'agarbatti', 'कपूर': 'kapur', 'बेसन': 'besan',
  'सूजी': 'sooji', 'मैदा': 'maida', 'बिस्कुट': 'biscuit', 'सरसों': 'mustard', 'काजू': 'kaju', 'बादाम': 'badam', 'इलायची': 'elaichi', 'गुड़': 'gur', 'गुड': 'gur', 'मूंग': 'moong',
  'चना': 'chana', 'राजमा': 'rajma', 'शैम्पू': 'shampoo', 'मंजन': 'paste', 'टूथपेस्ट': 'paste', 'सर्फ': 'surf', 'सिंदूर': 'sindoor', 'रोली': 'roli', 'धूप': 'dhoop',
  'माचिस': 'machis', 'मसाला': 'masala', 'नमकीन': 'namkeen', 'भुजिया': 'bhujia', 'किलो': 'kg', 'लीटर': 'l', 'पैकेट': 'packet', 'ग्राम': 'g', 'एक': '1', 'दो': '2', 'तीन': '3',
  'चार': '4', 'पांच': '5', 'पाँच': '5', 'मसूर': 'masoor', 'अरहर': 'rehad', 'पापड़': 'papad', 'अचार': 'achar', 'शहद': 'honey', 'कॉफी': 'coffee', 'डिटर्जेंट': 'surf', 'पूजा': 'puja' };
const latin = s => String(s || '').split(/\s+/).map(w => HI[w] || w).join(' ');
const openDate = d => { const days = S.openDays(); for (let i = 0; i < 7 && !days.includes(d.getDay()); i++) d.setDate(d.getDate() + 1); return d; };
const vib = n => { try { navigator.vibrate && navigator.vibrate(n || 8); } catch (e) {} };
function addItems(list) {
  let n = 0; const c = S.cart;
  list.forEach(([id, q]) => { const p = S.P.get(id); if (p && p.stock && q > 0) { c[id] = Math.min(S.MAXQ, (c[id] || 0) + q); n++; } });
  S.saveCart(); vib(12); return n;
}
const total = list => list.reduce((s, [id, q]) => s + (S.P.get(id) ? S.P.get(id).price * q : 0), 0);
function needSignIn(what) {
  return view(h('div', { class: 'panel fade-in' }, h('h1', null, what), h('p', null, tr('Please sign in (free) to use this. Your data is only used for your orders.', 'इसके लिए साइन इन करें (मुफ़्त)। आपका डेटा सिर्फ़ ऑर्डर के लिए है।')),
    S.sb ? h('a', { class: 'btn g', href: '#/account' }, tr('Sign in / Register', 'साइन इन / रजिस्टर')) : h('p', { class: 'note' }, tr('Accounts are being set up by the shop.', 'खाते जल्द शुरू होंगे।'))));
}
async function shareText(title, text, url) {
  const full = url ? text + '\n' + url : text;
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  S.copy(full);
}

// ---------- orders history (local + cloud) ----------
async function allOrders() {
  let list = store.get('orders', []).map(o => ({ at: o.at, items: o.items, total: o.total, live: false }));
  if (S.sb && S.user) {
    const { data } = await S.sb.from('orders').select('created_at,items,total,item_total,mrp_total,discount,delivery_fee,status').order('created_at', { ascending: false }).limit(60);
    if (data) list = data.filter(o => o.status !== 'cancelled').map(o => ({ at: o.created_at, items: o.items, total: Number(o.total), saved: Number(o.mrp_total) - Number(o.item_total) + Number(o.discount), live: true }));
  }
  return list;
}
function suggestMonthly(orders) {
  const since = Date.now() - 120 * 864e5, f = new Map();
  orders.filter(o => new Date(o.at).getTime() > since).forEach(o => o.items.forEach(i => { const x = f.get(i.id) || { n: 0, q: 0 }; x.n++; x.q += i.qty; f.set(i.id, x); }));
  return Array.from(f.entries()).filter(([id]) => S.P.get(id)).sort((a, b) => b[1].n - a[1].n || b[1].q - a[1].q).slice(0, 30).map(([id, x]) => [id, Math.max(1, Math.round(x.q / x.n))]);
}
const getList = () => Object.entries(store.get('mlist', {})).filter(([id]) => S.P.get(id));

// ---------- home ----------
const TILES = () => [
  ['🎤', tr('Voice search', 'बोलकर खोजें'), () => startVoice()],
  ['📝', tr('Paste a list', 'लिस्ट डालें'), '#/list'],
  ['🔁', tr('Monthly list', 'मासिक लिस्ट'), '#/monthly'],
  ['🗓️', tr('Monthly ration', 'मासिक राशन'), '#/subs'],
  ['🎁', tr('Ganesh Bhandar Points', 'गणेश भंडार पॉइंट्स'), '#/rewards'],
  ['🪔', tr('Festival kits', 'त्योहार किट'), '#/kits'],
  ['🍲', tr('Recipes', 'रेसिपी'), '#/recipes'],
  ['🏪', tr('Since 1988', '1988 से'), '#/about']];
function homeTop() {
  const wrap = h('div', null);
  const tiles = h('section', { class: 'sec' }, h('div', { class: 'qtiles', role: 'list' }, TILES().map(([e, l, a]) => typeof a === 'string'
    ? h('a', { class: 'qt fade-in', href: a, role: 'listitem' }, h('i', { 'aria-hidden': 'true' }, e), h('span', null, l))
    : h('button', { class: 'qt fade-in', type: 'button', onclick: a, role: 'listitem', hidden: !SR }, h('i', { 'aria-hidden': 'true' }, e), h('span', null, l)))));
  wrap.append(tiles);
  const al = store.get('alertsNew', []);
  if (al.length) wrap.append(h('section', { class: 'sec' }, h('a', { class: 'alertban fade-in', href: '#/alerts' }, h('b', null, '🔔 ' + tr('Good news on items you watch', 'आपकी पसंद की चीज़ों पर अच्छी ख़बर')), h('span', null, al.slice(0, 2).map(a => a.text).join(' · ')))));
  const ml = getList();
  const box = h('div');
  wrap.append(box);
  (async () => {
    let items = ml, saved = !!ml.length;
    const orders = await allOrders();
    if (!items.length) items = suggestMonthly(orders);
    const savedTotal = orders.reduce((s, o) => s + (o.saved || 0), 0);
    if (!items.length && !savedTotal) return;
    box.append(sec(tr('Your monthly kirana list', 'आपकी मासिक किराना लिस्ट'), [tr('Edit', 'बदलें'), '#/monthly'],
      items.length ? h('div', { class: 'mlcard fade-in' },
        h('div', { class: 'imgs' }, items.slice(0, 6).map(([id]) => h('img', { src: S.P.get(id).img, alt: '' }))),
        h('p', { class: 'small' }, `${items.length} ${tr('items', 'आइटम')} · ${rs(total(items))} · ${saved ? tr('your saved list', 'आपकी सेव लिस्ट') : tr('from your past orders', 'पिछले ऑर्डर से')}`),
        h('button', { class: 'btn g', type: 'button', onclick: e => { const n = addItems(items); toast(tr(`${n} items added`, `${n} आइटम जोड़े`)); S.route(); } }, '⚡ ' + tr('One-tap reorder', 'एक टैप में ऑर्डर'))) : null,
      savedTotal > 0 ? h('div', { class: 'meter' }, h('b', null, '💰 ' + rs(savedTotal)), ' ' + tr('saved with Ganesh Bhandar so far (offers, points and free delivery)', 'अब तक गणेश भंडार के साथ बचत')) : null));
  })();
  return wrap;
}
function inSeason(k) { return k.months.includes(nowIst().getMonth() + 1); }
function kitCard(k) {
  const ok = k.items.every(([id]) => S.P.get(id) && S.P.get(id).stock);
  return h('article', { class: 'combo kit fade-in' + (inSeason(k) ? ' hot' : '') },
    h('span', { class: 'b' }, (inSeason(k) ? '🔥 ' : '') + k.emoji + ' ' + k.festival),
    h('div', { class: 'imgs' }, k.items.slice(0, 5).map(([id]) => S.P.get(id) ? h('img', { src: S.P.get(id).img, alt: '' }) : null)),
    h('h3', null, L() ? k.title_hi : k.title), h('p', null, k.desc),
    h('div', { class: 'ft' }, h('div', null, h('b', { class: 'green' }, rs(total(k.items))), h('div', { class: 'small muted' }, `${k.items.length} ${tr('items', 'आइटम')}`)),
      h('button', { class: 'btn g', type: 'button', disabled: !ok, onclick: () => { const n = addItems(k.items); toast(tr(`Kit added (${n} items)`, `किट जोड़ी (${n} आइटम)`)); S.route(); } }, tr('+ Add kit', '+ किट जोड़ें'))));
}
function recipeCard(r) {
  return h('a', { class: 'recipe fade-in', href: '#/recipes/' + r.id }, h('i', { 'aria-hidden': 'true' }, r.emoji), h('b', null, L() ? r.title_hi : r.title),
    h('small', null, `${r.time} · ${tr('serves', 'लोग')} ${r.serves} · ${rs(total(r.items))}`));
}
function homeMid() {
  const kits = (S.CAT.kits || []).filter(inSeason), rec = S.CAT.recipes || [];
  return h('div', null,
    kits.length ? sec(tr('Festival kits', 'त्योहार किट'), [tr('All kits', 'सभी किट'), '#/kits'], h('div', { class: 'strip' }, kits.map(kitCard))) : null,
    rec.length ? sec(tr('Cook tonight: recipe to cart', 'आज क्या बनाएँ: रेसिपी से कार्ट'), [tr('All', 'सभी'), '#/recipes'], h('div', { class: 'strip' }, rec.map(recipeCard))) : null);
}

// ---------- product card extra: price-drop / back-in-stock watch ----------
function cardExtra(p) {
  const w = store.get('watch', {}), on = !!w[p.id];
  return h('button', { class: 'watch' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on, title: tr('Tell me when the price drops or it is back in stock', 'दाम घटे या स्टॉक आए तो बताएँ'),
    'aria-label': (on ? tr('Stop watching ', 'देखना बंद करें ') : tr('Watch price of ', 'दाम देखें ')) + p.name,
    onclick: e => { const x = store.get('watch', {}); if (x[p.id]) { delete x[p.id]; toast(tr('Alert removed', 'अलर्ट हटाया')); } else { x[p.id] = { price: p.price, stock: !!p.stock, at: Date.now() }; toast(p.stock ? tr('We will tell you when the price drops', 'दाम घटने पर बताएँगे') : tr('We will tell you when it is back', 'स्टॉक आने पर बताएँगे')); }
      store.set('watch', x); const b = e.currentTarget; b.classList.toggle('on'); b.setAttribute('aria-pressed', b.classList.contains('on')); vib(); } }, '🔔');
}
function checkWatches() {
  const w = store.get('watch', {}), fresh = [];
  for (const id in w) {
    const p = S.P.get(id); if (!p) continue;
    if (p.stock && p.price < w[id].price) fresh.push({ id, text: `${p.name} ${tr('now', 'अब')} ${rs(p.price)} (${tr('was', 'पहले')} ${rs(w[id].price)})` });
    else if (p.stock && !w[id].stock) fresh.push({ id, text: `${p.name} ${tr('is back in stock', 'फिर से उपलब्ध')}` });
    w[id] = Object.assign(w[id], { price: p.price, stock: !!p.stock });
  }
  store.set('watch', w);
  if (fresh.length) { store.set('alertsNew', fresh.concat(store.get('alertsNew', [])).slice(0, 20)); toast('🔔 ' + fresh[0].text); }
}
function renderAlerts() {
  const w = store.get('watch', {}), ids = Object.keys(w).filter(id => S.P.get(id)), news = store.get('alertsNew', []);
  store.set('alertsNew', []);
  view(h('h1', { class: 'sec' }, '🔔 ' + tr('Price & stock alerts', 'दाम और स्टॉक अलर्ट')),
    news.length ? h('div', { class: 'panel' }, h('h2', null, tr('New', 'नया')), news.map(a => h('p', { class: 'small' }, '✅ ' + a.text))) : null,
    h('p', { class: 'small muted' }, tr('Tap 🔔 on any product. We check every time you open the app (no messages are sent).', 'किसी भी प्रोडक्ट पर 🔔 दबाएँ। ऐप खोलते ही हम जाँचते हैं।')),
    ids.length ? h('div', { class: 'grid' }, ids.map(id => card(S.P.get(id)))) : h('div', { class: 'empty' }, tr('No alerts yet.', 'अभी कोई अलर्ट नहीं।')));
}

// ---------- voice search ----------
// Android WebView has no working Web Speech API, so the shop app injects window.GBNative.startVoice().
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, voiceBusy = false, voiceTimer = 0, voiceBtn = null, voiceCancelled = false;
const hasNativeVoice = () => { try { return !!(window.GBNative && typeof window.GBNative.startVoice === 'function'); } catch (e) { return false; } };
const hasVoice = () => hasNativeVoice() || !!SR;
const noVoiceMsg = () => tr('Voice search not available on this phone, please type', 'इस फ़ोन पर बोलकर खोज उपलब्ध नहीं, लिखकर खोजें');
const tidySpeech = s => (window.GBList && GBList.cleanSpeech ? GBList.cleanSpeech(s) : String(s || '').replace(/\s+/g, ' ').trim());
function setVoiceOn(on) {
  voiceBusy = !!on;
  const m = voiceBtn || $('#micBtn') || document.querySelector('.bigmic');
  if (m) {
    m.classList.toggle('on', !!on);
    m.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  if (voiceTimer) { clearTimeout(voiceTimer); voiceTimer = 0; }
}
function stopVoiceListen() {
  voiceCancelled = true;
  setVoiceOn(false);
  window.__gbOnVoice = null;
  try { if (rec) rec.abort(); } catch (e) {}
  rec = null;
  try { if (window.GBNative && typeof window.GBNative.stopVoice === 'function') window.GBNative.stopVoice(); } catch (e) {}
}
function listenVoice(onText, lang, btn, opts) {
  opts = opts || {};
  voiceBtn = btn || voiceBtn;
  const spokenLang = lang || (L() ? 'hi-IN' : 'en-IN');
  if (voiceBusy) { stopVoiceListen(); return; }
  voiceCancelled = false;
  let closed = false;
  const listMode = !!opts.list;
  const hearMsg = listMode
    ? tr('Listening… say your list, then pause', 'सुन रहे हैं… अपनी लिस्ट बोलें, फिर रुकें')
    : tr('Listening… say an item name', 'सुन रहे हैं… चीज़ का नाम बोलें');
  const done = (text, err) => {
    if (closed) return;
    closed = true;
    setVoiceOn(false);
    window.__gbOnVoice = null;
    if (voiceCancelled && !text) return;
    try { if (rec) rec.abort(); } catch (e) {}
    rec = null;
    if (err === 'unavailable') return toast(noVoiceMsg());
    if (err === 'denied' || err === 'not-allowed') return toast(tr('Please allow the microphone', 'माइक्रोफ़ोन की अनुमति दें'));
    if (err === 'cancel' || err === 'cancelled' || err === 'aborted') return;
    const said = tidySpeech(text || '');
    if (!said) return toast(tr('Could not hear that. Try again.', 'सुनाई नहीं दिया, फिर बोलें'));
    onText(said);
  };
  setVoiceOn(true);
  toast('🎤 ' + hearMsg);
  voiceTimer = setTimeout(() => {
    try { if (rec) rec.stop(); } catch (e) {}
    try { if (window.GBNative && typeof window.GBNative.stopVoice === 'function') window.GBNative.stopVoice(); } catch (e) {}
  }, 12000);
  if (hasNativeVoice()) {
    window.__gbOnVoice = (text, err) => {
      if (err === 'partial') {
        if (opts.onInterim && text) opts.onInterim(String(text));
        return;
      }
      window.__gbOnVoice = null;
      done(text, err);
    };
    try { window.GBNative.startVoice(spokenLang); vib(15); }
    catch (e) { window.__gbOnVoice = null; setVoiceOn(false); toast(noVoiceMsg()); }
    return;
  }
  if (!SR) { setVoiceOn(false); return toast(noVoiceMsg()); }
  try { if (rec) rec.abort(); } catch (e) {}
  rec = new SR();
  rec.lang = spokenLang;
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let finalText = '';
  rec.onresult = e => {
    let interim = '', fin = '';
    for (let i = 0; i < e.results.length; i++) {
      const t = (e.results[i][0] && e.results[i][0].transcript) || '';
      if (e.results[i].isFinal) fin += t + ' ';
      else interim += t + ' ';
    }
    if (fin.trim()) finalText = fin.trim();
    const cur = (finalText + ' ' + interim).trim();
    if (opts.onInterim && cur) opts.onInterim(cur);
  };
  rec.onerror = e => {
    const err = e && e.error;
    if (err === 'no-speech' || err === 'aborted') return;
    done('', err);
  };
  rec.onend = () => {
    rec = null;
    done(finalText, finalText ? null : 'fail');
  };
  try { rec.start(); vib(15); } catch (e) { setVoiceOn(false); toast(noVoiceMsg()); }
}
function startVoice(onText) {
  listenVoice(said => {
    const q = latin(clean(said, 80));
    if (onText) onText(said);
    else { const inp = $('#q'); if (inp) inp.value = q; S.submitSearch(q); }
  });
}
function addMic() {
  const f = $('#searchForm'); if (!f || $('#micBtn') || !hasVoice()) return;
  f.append(h('button', { id: 'micBtn', class: 'mic', type: 'button', 'aria-label': tr('Search by voice', 'बोलकर खोजें'), onclick: () => startVoice() }, '🎤'));
}

// ---------- paste / speak / photo a shopping list ----------
const UNITW = { kg: 'kg', kilo: 'kg', kgs: 'kg', g: 'g', gm: 'g', gram: 'g', grams: 'g', l: 'L', ltr: 'L', litre: 'L', liter: 'L', lt: 'L', ml: 'ml', pc: 'pc', pcs: 'pc', packet: 'pc', pkt: 'pc', pack: 'pc', x: 'pc' };
function catalogProducts() { return Array.from((S.P && S.P.values && S.P.values()) || []); }
function parseLine(line) {
  if (window.GBList && GBList.parseLine) {
    const r = GBList.parseLine(line, catalogProducts(), (S.CAT && S.CAT.aliases) || {}, S.MAXQ);
    if (!r) return null;
    return Object.assign({ line: r.said || line }, r);
  }
  let s = latin(clean(line, 100)).toLowerCase().replace(/[•*\-–]+/g, ' ');
  let num = null, unit = '';
  const m = s.match(/(\d+(?:\.\d+)?)\s*(kgs?|kilo|grams?|gms?|g|ltr|litre|liter|lt|l|ml|pcs?|packet|pkt|pack|x)?\b/);
  if (m) { num = Number(m[1]); unit = UNITW[m[2] || ''] || ''; s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).trim(); }
  s = s.replace(/\b(of|and|aur|ka|ki|ke)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length < 2) return null;
  const cands = S.searchP(s).filter(p => p.stock).slice(0, 5);
  if (!cands.length) return { line, q: s, cands: [], pick: null, qty: 1 };
  let pick = cands[0], qty = 1;
  const sz = p => String(p.size || '').toLowerCase().replace(/\s+/g, '');
  if (num && (unit === 'kg' || unit === 'L' || unit === 'g' || unit === 'ml')) {
    const want = (num + (unit === 'L' ? 'l' : unit)).toLowerCase();
    const exact = cands.find(p => sz(p).startsWith(want));
    if (exact) { pick = exact; qty = 1; }
    else { const one = cands.find(p => sz(p).startsWith('1' + (unit === 'L' ? 'l' : unit))); if (one && Number.isInteger(num) && num <= 20) { pick = one; qty = num; } }
  } else if (num && Number.isInteger(num) && num <= 20) qty = num;
  return { line, q: s, cands, pick, qty };
}
function parseShoppingList(text) {
  if (window.GBList && GBList.matchList) {
    return GBList.matchList(text, catalogProducts(), (S.CAT && S.CAT.aliases) || {}, S.MAXQ).map(r => Object.assign({ line: r.said }, r));
  }
  return String(text || '').split(/\n|,|;/).map(parseLine).filter(Boolean).slice(0, 60);
}
function renderList() {
  const ta = h('textarea', { id: 'lst', class: 'inp', rows: 7, maxlength: 2000, placeholder: tr('One item per line, e.g.\n5 kg atta\n2 surf excel\nhaldi powder\n1 L mustard oil', 'हर लाइन में एक चीज़, जैसे:\n5 kg आटा\n2 सर्फ\nहल्दी') });
  ta.value = sessionStorage.getItem('gb_list') || '';
  const out = h('div', { 'aria-live': 'polite' }), shot = h('div', { class: 'shot' });
  const run = () => {
    sessionStorage.setItem('gb_list', ta.value);
    const rows = parseShoppingList(ta.value).slice(0, 60);
    out.textContent = '';
    if (!rows.length) return;
    const lines = rows.map(r => {
      const qty = h('input', { class: 'inp qty', type: 'number', min: 0, max: S.MAXQ, value: r.pick ? r.qty : 0, 'aria-label': tr('Quantity for ', 'मात्रा ') + r.line });
      const sel = h('select', { class: 'inp', 'aria-label': tr('Choose product for ', 'प्रोडक्ट चुनें ') + r.line }, r.cands.map(p => h('option', { value: p.id, selected: r.pick && p.id === r.pick.id }, `${p.name} ${p.size} · ${rs(p.price)}`)));
      return { r, qty, sel, el: h('div', { class: 'lrow' }, h('small', { class: 'muted' }, '“' + clean(r.line, 40) + '”'), r.cands.length ? h('div', { class: 'row' }, sel, qty) : h('p', { class: 'err' }, tr('Not found. We will add it as a note.', 'नहीं मिला, नोट में जोड़ देंगे।'))) };
    });
    const miss = lines.filter(x => !x.r.cands.length).map(x => clean(x.r.line, 40));
    out.append(h('div', { class: 'panel fade-in' }, h('h2', null, tr('Matched items', 'मिले आइटम')), lines.map(x => x.el),
      h('button', { class: 'btn g full', type: 'button', onclick: () => {
        const add = lines.filter(x => x.r.cands.length).map(x => [x.sel.value, Math.max(0, Math.min(S.MAXQ, Number(x.qty.value) | 0))]);
        const n = addItems(add);
        if (miss.length) sessionStorage.setItem('gb_missing', miss.join(', '));
        toast(tr(`${n} items added`, `${n} आइटम जोड़े`) + (miss.length ? tr(` · ${miss.length} not found (tell the shop in order notes)`, ` · ${miss.length} नहीं मिले`) : '')); go('#/cart');
      } }, tr('Add all to cart', 'सब कार्ट में डालें'))));
  };
  const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'sr', id: 'lstPhoto', onchange: e => {
    const f = e.target.files && e.target.files[0]; shot.textContent = ''; if (!f) return;
    if (!/^image\//.test(f.type) || f.size > 12e6) return toast(tr('Please choose a photo under 12 MB', '12 MB से छोटी फ़ोटो चुनें'));
    const url = URL.createObjectURL(f);
    shot.append(h('img', { src: url, alt: tr('Your list photo', 'आपकी लिस्ट की फ़ोटो') }),
      h('p', { class: 'small muted' }, tr('Read your list from the photo and type or speak the items above, or send the photo to the shop.', 'फ़ोटो देखकर ऊपर लिखें/बोलें, या फ़ोटो दुकान को भेजें।')),
      h('button', { class: 'btn wa', type: 'button', onclick: async () => {
        const text = `Namaste ${S.SHOP.name}! Here is my shopping list (photo). Please call me with the total.`;
        if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], text }); return; } catch (x) { if (x && x.name === 'AbortError') return; } }
        S.openWA(text + ' (I will attach the photo in WhatsApp.)');
      } }, tr('Send photo to shop on WhatsApp', 'फ़ोटो WhatsApp पर भेजें')));
  } });
  view(h('h1', { class: 'sec' }, '📝 ' + tr('Shopping list to cart', 'लिस्ट से कार्ट')),
    h('div', { class: 'panel' }, h('p', { class: 'small muted' }, tr('Type, paste, or speak your kirana list. We find each item and you check before adding.', 'अपनी किराना लिस्ट लिखें, पेस्ट करें या बोलें। हम हर चीज़ ढूँढेंगे।')),
      h('label', { class: 'f', for: 'lst' }, tr('Your list', 'आपकी लिस्ट')), ta,
      h('div', { class: 'row' }, h('button', { class: 'btn g', type: 'button', onclick: run }, tr('Find items', 'आइटम खोजें')),
        hasVoice() ? h('button', { class: 'btn o', type: 'button', onclick: ev => listenVoice(t => { ta.value = (ta.value ? ta.value + '\n' : '') + tidySpeech(t); run(); }, null, ev.currentTarget, { list: true }) }, '🎤 ' + tr('Speak a line', 'एक लाइन बोलें')) : null,
        h('label', { class: 'btn o', for: 'lstPhoto' }, '📷 ' + tr('Photo of list', 'लिस्ट की फ़ोटो')), file)),
    shot, out);
  if (ta.value) run();
}

// ---------- family cart: share and merge ----------
const enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = s => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))));
function cartTools(ids) {
  return h('div', { class: 'panel' }, h('h2', null, '👨‍👩‍👧 ' + tr('Family cart', 'परिवार का कार्ट')),
    h('p', { class: 'small muted' }, tr('Send this cart to family. They open the link, add their items and send it back, or order it.', 'यह कार्ट परिवार को भेजें। वे अपनी चीज़ें जोड़कर वापस भेज सकते हैं।')),
    h('div', { class: 'row' },
      h('button', { class: 'btn o', type: 'button', onclick: () => { const data = enc({ v: 1, by: clean((S.profile && S.profile.full_name) || '', 30), i: ids.map(id => [id, S.cart[id]]) });
        const url = location.origin + location.pathname + '#/share/' + data; shareText('Ganesh Bhandar cart', tr('Our Ganesh Bhandar cart. Add what you need:', 'हमारा गणेश भंडार कार्ट। अपनी चीज़ें जोड़ें:'), url); } }, '📤 ' + tr('Share cart', 'कार्ट भेजें')),
      h('button', { class: 'btn o', type: 'button', onclick: () => { const m = {}; ids.forEach(id => m[id] = S.cart[id]); store.set('mlist', m); toast(tr('Saved as your monthly list', 'मासिक लिस्ट में सेव')); } }, '📋 ' + tr('Save as monthly list', 'मासिक लिस्ट बनाएँ'))));
}
function renderShare(parts) {
  let o; try { o = dec(parts[0] || ''); } catch (e) { o = null; }
  const items = o && Array.isArray(o.i) ? o.i.filter(x => Array.isArray(x) && typeof x[0] === 'string' && S.P.get(x[0])).map(([id, q]) => [id, Math.max(1, Math.min(S.MAXQ, q | 0))]).slice(0, 60) : [];
  if (!items.length) return view(h('div', { class: 'empty' }, tr('This cart link is empty or broken.', 'यह कार्ट लिंक ख़ाली या ख़राब है।')));
  view(h('div', { class: 'panel fade-in' }, h('h1', null, '👨‍👩‍👧 ' + tr('Shared cart', 'भेजा गया कार्ट') + (o.by ? ' · ' + clean(o.by, 30) : '')),
    items.map(([id, q]) => { const p = S.P.get(id); return h('div', { class: 'line' }, h('img', { src: p.img, alt: '' }), h('div', { class: 'nm' }, p.name, h('small', null, p.size)), h('b', { class: 'small' }, `× ${q} · ${rs(p.price * q)}`)); }),
    h('p', null, h('b', null, tr('Total ', 'कुल ') + rs(total(items)))),
    h('div', { class: 'row' }, h('button', { class: 'btn g', type: 'button', onclick: () => { const n = addItems(items); toast(tr(`${n} items merged into your cart`, `${n} आइटम आपके कार्ट में`)); go('#/cart'); } }, tr('Add to my cart', 'मेरे कार्ट में जोड़ें')),
      h('button', { class: 'btn o', type: 'button', onclick: () => { S.cart = {}; addItems(items); go('#/cart'); } }, tr('Replace my cart', 'मेरा कार्ट बदलें')))));
}

// ---------- monthly kirana list ----------
async function renderMonthly() {
  let items = getList(); const saved = !!items.length;
  if (!items.length) items = suggestMonthly(await allOrders());
  const m = {}; items.forEach(([id, q]) => m[id] = q);
  const body = h('div');
  const draw = () => {
    body.textContent = '';
    const ids = Object.keys(m).filter(id => S.P.get(id));
    if (!ids.length) { body.append(h('div', { class: 'empty' }, tr('Your monthly list is empty. Add items to your cart and tap “Save as monthly list”, or order once and we will suggest one.', 'आपकी मासिक लिस्ट ख़ाली है। कार्ट में चीज़ें डालकर “मासिक लिस्ट बनाएँ” दबाएँ।'), h('br'), h('a', { class: 'btn g', href: '#/' }, tr('Start shopping', 'ख़रीदारी शुरू करें')))); return; }
    body.append(h('div', { class: 'panel fade-in' }, h('p', { class: 'small muted' }, saved ? tr('Your saved list. Change quantities, then add everything in one tap.', 'आपकी सेव लिस्ट।') : tr('Suggested from your past orders. Save it to keep it.', 'पिछले ऑर्डर से सुझाव।')),
      ids.map(id => { const p = S.P.get(id); return h('div', { class: 'line' }, h('img', { src: p.img, alt: '' }), h('div', { class: 'nm' }, p.name, h('small', null, `${p.size} · ${rs(p.price)}`)),
        h('span', { class: 'step' }, h('button', { type: 'button', 'aria-label': tr('Less', 'कम'), onclick: () => { m[id]--; if (m[id] <= 0) delete m[id]; draw(); } }, '−'), h('span', null, m[id]), h('button', { type: 'button', 'aria-label': tr('More', 'ज़्यादा'), onclick: () => { m[id] = Math.min(S.MAXQ, m[id] + 1); draw(); } }, '+'))); }),
      h('p', null, h('b', null, `${tr('Estimated total', 'अनुमानित कुल')}: ${rs(total(Object.entries(m)))}`)),
      h('div', { class: 'row' }, h('button', { class: 'btn g', type: 'button', onclick: () => { const n = addItems(Object.entries(m)); toast(tr(`${n} items added`, `${n} आइटम जोड़े`)); go('#/cart'); } }, '⚡ ' + tr('Add all to cart', 'सब कार्ट में')),
        h('button', { class: 'btn o', type: 'button', onclick: () => { store.set('mlist', m); toast(tr('Monthly list saved', 'मासिक लिस्ट सेव')); } }, '💾 ' + tr('Save list', 'लिस्ट सेव करें')),
        h('a', { class: 'btn o', href: '#/subs/new', onclick: () => store.set('mlist', m) }, '🗓️ ' + tr('Deliver every month', 'हर महीने मँगाएँ')))));
  };
  draw();
  view(h('h1', { class: 'sec' }, '🔁 ' + tr('Your monthly kirana list', 'आपकी मासिक किराना लिस्ट')), body);
}

// ---------- monthly ration subscription ----------
const SLOTS = () => [tr('Morning (9:30 AM–12:30 PM)', 'सुबह (9:30–12:30)'), tr('Afternoon (12:30–4:30 PM)', 'दोपहर (12:30–4:30)'), tr('Evening (4:30–8:30 PM)', 'शाम (4:30–8:30)')];
async function renderSubs(parts) {
  const title = '🗓️ ' + tr('Monthly ration subscription', 'मासिक राशन सब्सक्रिप्शन');
  if (!S.sb || !S.user) return needSignIn(title);
  if (parts[0] === 'new') return renderSubNew();
  const { data, error } = await S.sb.from('subscriptions').select('*').order('created_at');
  const subs = data || [];
  view(h('h1', { class: 'sec' }, title),
    h('div', { class: 'panel' }, h('p', { class: 'small' }, tr('Pick your monthly kirana list and a date. On that date every month the shop packs it, confirms by phone and delivers. Pay cash or UPI on delivery. Pause or change any time.', 'अपनी मासिक लिस्ट और तारीख़ चुनें। हर महीने उस दिन दुकान पैक करके फ़ोन से पुष्टि करेगी और डिलीवर करेगी। डिलीवरी पर भुगतान।')),
      h('a', { class: 'btn g', href: '#/subs/new' }, '+ ' + tr('New monthly ration', 'नया मासिक राशन'))),
    error ? h('p', { class: 'err' }, error.message) : null,
    subs.map(s => h('div', { class: 'panel fade-in' },
      h('div', { class: 'bar' }, h('b', null, s.title), h('span', { class: 'pill ' + (s.active ? 'o' : '') }, s.active ? tr('Active', 'चालू') : tr('Paused', 'रुका'))),
      h('p', { class: 'small' }, `${tr('Every month on day', 'हर महीने तारीख़')} ${s.day_of_month} · ${s.slot} · ${tr('next', 'अगली')}: ${openDate(new Date(s.next_date + 'T00:00:00')).toLocaleDateString('en-IN', { dateStyle: 'medium' })}`),
      h('p', { class: 'small muted' }, s.items.map(i => (S.P.get(i.id) ? S.P.get(i.id).name : i.id) + ' × ' + i.qty).join(', ')),
      h('p', { class: 'small' }, h('b', null, tr('About ', 'लगभग ') + rs(total(s.items.map(i => [i.id, i.qty])))), s.last_order_no ? ' · ' + tr('last order ', 'पिछला ऑर्डर ') + s.last_order_no : ''),
      h('div', { class: 'row' },
        h('button', { class: 'btn o', type: 'button', onclick: async () => { const { error: e } = await S.sb.from('subscriptions').update({ active: !s.active }).eq('id', s.id); toast(e ? e.message : (s.active ? tr('Paused', 'रोका') : tr('Resumed', 'फिर शुरू'))); renderSubs([]); } }, s.active ? '⏸ ' + tr('Pause', 'रोकें') : '▶ ' + tr('Resume', 'शुरू करें')),
        h('button', { class: 'btn o', type: 'button', onclick: () => { addItems(s.items.map(i => [i.id, i.qty])); go('#/cart'); } }, tr('Order now', 'अभी मँगाएँ')),
        h('button', { class: 'btn o', type: 'button', onclick: async () => { if (!confirm(tr('Delete this monthly ration?', 'यह मासिक राशन हटाएँ?'))) return; const { error: e } = await S.sb.from('subscriptions').delete().eq('id', s.id); toast(e ? e.message : tr('Deleted', 'हटाया')); renderSubs([]); } }, tr('Delete', 'हटाएँ'))))));
}
async function renderSubNew() {
  const src = getList().length ? getList() : Object.entries(S.cart).filter(([id]) => S.P.get(id));
  if (!src.length) return view(h('div', { class: 'empty' }, tr('First make your monthly list (or fill your cart), then come back.', 'पहले मासिक लिस्ट बनाएँ या कार्ट भरें।'), h('br'), h('a', { class: 'btn g', href: '#/monthly' }, tr('Monthly list', 'मासिक लिस्ट'))));
  const prof = S.profile || (await S.sb.from('profiles').select('*').maybeSingle()).data || {};
  const { data: addrs } = await S.sb.from('addresses').select('*').order('is_default', { ascending: false });
  const a0 = (addrs || [])[0] || {};
  const day = h('select', { id: 's-day', class: 'inp' }, Array.from({ length: 28 }, (_, i) => h('option', { value: i + 1, selected: i + 1 === 1 }, String(i + 1))));
  const slot = h('select', { id: 's-slot', class: 'inp' }, SLOTS().map(s => h('option', null, s)));
  const pay = h('select', { id: 's-pay', class: 'inp' }, h('option', { value: 'cod' }, tr('Cash on delivery', 'डिलीवरी पर नकद')), h('option', { value: 'upi_on_delivery' }, tr('UPI on delivery', 'डिलीवरी पर UPI')));
  const f = h('form', { class: 'panel', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    const name = clean($('#s-name').value, 60), phone = $('#s-phone').value.replace(/\D/g, '').slice(-10), line1 = clean($('#s-addr').value, 160), pin = $('#s-pin').value.replace(/\D/g, '');
    let ok = S.err('s-name', name.length < 2 ? tr('Enter your name', 'नाम लिखें') : '');
    ok = S.err('s-phone', S.PHONE.test(phone) ? '' : tr('Enter a valid 10-digit mobile', 'सही मोबाइल नंबर')) && ok;
    ok = S.err('s-addr', line1.length < 5 ? tr('Enter full address', 'पूरा पता') : '') && ok;
    ok = S.err('s-pin', S.PIN.test(pin) ? '' : tr('6-digit PIN', '6 अंकों का पिन')) && ok;
    if (!ok) return;
    const btn = $('#s-save'); btn.disabled = true;
    const { error } = await S.sb.from('subscriptions').insert({ title: clean($('#s-title').value, 40) || 'Monthly ration', items: src.map(([id, qty]) => ({ id, qty })), day_of_month: Number(day.value), slot: slot.value,
      name, phone, address: { line1, landmark: clean($('#s-lm').value, 80), area: clean(a0.area || '', 40), pincode: pin }, payment: pay.value, notes: clean($('#s-notes').value, 200), user_id: S.user.id, next_date: new Date().toISOString().slice(0, 10) });
    btn.disabled = false;
    if (error) return toast(error.message);
    toast(tr('Monthly ration saved. The shop will confirm by phone.', 'मासिक राशन सेव। दुकान फ़ोन से पुष्टि करेगी।')); go('#/subs');
  } },
    h('h2', null, tr('New monthly ration', 'नया मासिक राशन')),
    h('p', { class: 'small muted' }, `${src.length} ${tr('items', 'आइटम')} · ${tr('about', 'लगभग')} ${rs(total(src))} · ${tr('from your monthly list', 'मासिक लिस्ट से')}`),
    S.field('s-title', tr('Name for this list', 'लिस्ट का नाम'), { maxlength: 40, value: tr('Monthly ration', 'मासिक राशन') }),
    h('label', { class: 'f', for: 's-day' }, tr('Deliver every month on date', 'हर महीने इस तारीख़ को')), day,
    h('p', { class: 'small muted' }, tr('We are closed on Sundays: a Sunday delivery moves to Monday. Slots are 9:30 AM–8:30 PM.', 'रविवार को दुकान बंद रहती है: रविवार की डिलीवरी सोमवार को होगी। समय 9:30–8:30।')),
    h('label', { class: 'f', for: 's-slot' }, tr('Time slot', 'समय')), slot,
    S.field('s-name', tr('Name', 'नाम'), { maxlength: 60, value: prof.full_name || '' }),
    S.field('s-phone', tr('Mobile', 'मोबाइल'), { type: 'tel', inputmode: 'numeric', maxlength: 10, value: prof.phone || '' }),
    S.field('s-addr', tr('Full address', 'पूरा पता'), { maxlength: 160, value: a0.line1 || '' }),
    S.field('s-lm', tr('Landmark', 'लैंडमार्क'), { maxlength: 80, value: a0.landmark || '' }),
    S.field('s-pin', tr('PIN code', 'पिन कोड'), { inputmode: 'numeric', maxlength: 6, value: a0.pincode || S.SHOP.pincode }),
    h('label', { class: 'f', for: 's-pay' }, tr('Payment', 'भुगतान')), pay,
    S.field('s-notes', tr('Note for the shop (optional)', 'दुकान के लिए नोट'), { maxlength: 200 }),
    h('button', { class: 'btn g full', id: 's-save', type: 'submit' }, tr('Save monthly ration', 'मासिक राशन सेव करें')),
    h('p', { class: 'small muted' }, tr('No payment now. Prices are the shop rates on the delivery date.', 'अभी कोई भुगतान नहीं। दाम डिलीवरी के दिन के होंगे।')));
  view(h('h1', { class: 'sec' }, '🗓️ ' + tr('Monthly ration subscription', 'मासिक राशन सब्सक्रिप्शन')), f);
}

// ---------- Ganesh Bhandar Points (loyalty) + refer a neighbour ----------
let LOY = null, ptsChoice = 0;
async function loyalty() {
  if (LOY) return LOY;
  LOY = { on: true, points_per_100: 1, rupee_per_point: 1, min_redeem: 50, max_redeem_pct: 10, referral_bonus: 50, tiers: [{ name: 'Silver', min: 0, mult: 1 }, { name: 'Gold', min: 300, mult: 1.25 }, { name: 'Platinum', min: 1000, mult: 1.5 }] };
  if (S.sb) { const { data } = await S.sb.from('settings').select('value').eq('key', 'loyalty').maybeSingle(); if (data && data.value) LOY = Object.assign(LOY, data.value); }
  return LOY;
}
const TIER_ICON = { Silver: '🥈', Gold: '🥇', Platinum: '💎' };
async function renderRewards() {
  const lo = await loyalty();
  const how = h('div', { class: 'panel' }, h('h2', null, tr('How Ganesh Bhandar Points work', 'गणेश भंडार पॉइंट्स कैसे काम करते हैं')),
    h('ul', { class: 'small' }, h('li', null, tr(`Earn ${lo.points_per_100} point for every ₹100 on delivered orders (more in higher tiers).`, `डिलीवर हुए ऑर्डर पर हर ₹100 पर ${lo.points_per_100} पॉइंट।`)),
      h('li', null, tr(`1 point = ₹${lo.rupee_per_point}. Use from ${lo.min_redeem} points, up to ${lo.max_redeem_pct}% of an order.`, `1 पॉइंट = ₹${lo.rupee_per_point}। ${lo.min_redeem} पॉइंट से, ऑर्डर का ${lo.max_redeem_pct}% तक।`)),
      h('li', null, tr(`Refer a neighbour: you get ${lo.referral_bonus} points when their first order is delivered.`, `पड़ोसी को जोड़ें: उनका पहला ऑर्डर डिलीवर होने पर ${lo.referral_bonus} पॉइंट।`))),
    h('div', { class: 'tiers' }, lo.tiers.map(t => h('div', null, h('b', null, (TIER_ICON[t.name] || '⭐') + ' ' + t.name), h('small', null, `${t.min}+ ${tr('points', 'पॉइंट')} · ${t.mult}× ${tr('earn', 'कमाई')}`)))));
  if (!S.sb || !S.user) return view(h('h1', { class: 'sec' }, '🎁 Ganesh Bhandar Points'), how, h('div', { class: 'panel' }, h('p', null, tr('Sign in to start earning.', 'कमाना शुरू करने के लिए साइन इन करें।')), S.sb ? h('a', { class: 'btn g', href: '#/account' }, tr('Sign in / Register', 'साइन इन / रजिस्टर')) : null));
  const { data: r, error } = await S.sb.rpc('my_rewards');
  if (error || !r) return view(h('h1', { class: 'sec' }, '🎁 Ganesh Bhandar Points'), h('p', { class: 'err' }, (error && error.message) || 'Error'), how);
  const nx = r.next, pct = nx ? Math.min(100, Math.round((r.lifetime - r.tier.min) / (nx.min - r.tier.min) * 100)) : 100;
  const link = location.origin + location.pathname + '?ref=' + encodeURIComponent(r.ref_code) + '#/account';
  const bar = h('div', { class: 'prog' }, h('i', { 'data-w': pct }));
  view(h('h1', { class: 'sec' }, '🎁 Ganesh Bhandar Points'),
    h('div', { class: 'panel ptscard fade-in' }, h('small', null, tr('Your balance', 'आपके पॉइंट')), h('b', { class: 'big' }, String(r.balance)), h('span', null, `= ${rs(r.balance * lo.rupee_per_point)}`),
      h('p', null, (TIER_ICON[r.tier.name] || '⭐') + ' ' + r.tier.name + (nx ? ` · ${nx.min - r.lifetime} ${tr('points to', 'पॉइंट और')} ${nx.name}` : ' · ' + tr('top tier!', 'सबसे ऊँचा टियर!'))), bar),
    h('div', { class: 'panel' }, h('h2', null, '🏘️ ' + tr('Refer a neighbour', 'पड़ोसी को जोड़ें')),
      h('p', { class: 'small' }, tr(`Your code: `, `आपका कोड: `), h('code', null, r.ref_code), ` · ${r.referrals} ${tr('joined', 'जुड़े')}`),
      h('div', { class: 'row' }, h('button', { class: 'btn g', type: 'button', onclick: () => shareText('Ganesh Bhandar', tr(`I order groceries from Ganesh Bhandar, Siliguri (since 1988). Join with my link:`, `मैं गणेश भंडार, सिलीगुड़ी से किराना मँगाता/मँगाती हूँ। मेरे लिंक से जुड़ें:`), link) }, '📤 ' + tr('Share invite', 'न्योता भेजें')),
        h('button', { class: 'btn o', type: 'button', onclick: () => S.copy(link) }, tr('Copy link', 'लिंक कॉपी')))),
    h('div', { class: 'panel' }, h('h2', null, tr('History', 'इतिहास')), (r.history || []).length ? r.history.map(x => h('div', { class: 'bar small' }, h('span', null, { order: tr('Order ', 'ऑर्डर ') + x.ref, referral: tr('Referral bonus', 'रेफ़रल बोनस'), redeem: tr('Used on ', 'इस्तेमाल ') + x.ref, refund: tr('Returned (cancelled ', 'वापस (रद्द ') + x.ref + ')', adjust: tr('Adjustment', 'समायोजन') }[x.reason] || x.reason),
      h('b', { class: x.delta > 0 ? 'green' : '' }, (x.delta > 0 ? '+' : '') + x.delta))) : h('p', { class: 'small muted' }, tr('No points yet. Your first delivered order earns points.', 'अभी कोई पॉइंट नहीं।'))),
    how);
  $$('.prog i[data-w]').forEach(i => i.style.width = i.dataset.w + '%');
}
function pointsBox(tt) {
  ptsChoice = 0;
  const box = h('div', { class: 'panel', 'aria-live': 'polite' }, h('p', { class: 'small muted' }, '🎁 ' + tr('Checking your Ganesh Bhandar Points…', 'गणेश भंडार पॉइंट्स देख रहे हैं…')));
  (async () => {
    const lo = await loyalty(); if (!lo.on) { box.remove(); return; }
    const { data: r } = await S.sb.rpc('my_rewards'); box.textContent = '';
    if (!r) { box.remove(); return; }
    const max = Math.max(0, Math.min(r.balance, Math.floor((tt.item - tt.disc) * lo.max_redeem_pct / 100 / lo.rupee_per_point)));
    if (r.balance < lo.min_redeem || max < lo.min_redeem) { box.append(h('p', { class: 'small' }, `🎁 ${r.balance} Ganesh Bhandar Points · ${tr(`use from ${lo.min_redeem} points`, `${lo.min_redeem} पॉइंट से इस्तेमाल करें`)} · ${tr('this order earns about', 'इस ऑर्डर पर लगभग')} ${Math.floor(tt.item / 100 * lo.points_per_100)}`)); return; }
    const cb = h('input', { type: 'checkbox', id: 'usePts', onchange: e => { ptsChoice = e.target.checked ? max : 0; } });
    box.append(h('label', { class: 'pay', for: 'usePts' }, cb, h('span', null, h('b', null, tr(`Use ${max} Ganesh Bhandar Points`, `${max} गणेश भंडार पॉइंट इस्तेमाल करें`)), h('span', null, `−${rs(max * lo.rupee_per_point)} ${tr('off at the shop’s final bill (you have', 'छूट (आपके पास')} ${r.balance})`))));
  })();
  return box;
}

// ---------- khata (udhaar) view: only if the owner turned it on ----------
async function renderKhata() {
  const title = '📒 ' + tr('My khata', 'मेरा खाता');
  if (!S.sb || !S.user) return needSignIn(title);
  const { data: k, error } = await S.sb.rpc('my_khata');
  if (error) return view(h('h1', { class: 'sec' }, title), h('p', { class: 'err' }, error.message));
  if (!k.enabled) return view(h('h1', { class: 'sec' }, title), h('div', { class: 'panel' }, h('p', null, tr('Khata view is for trusted customers. Ask the shop to turn it on for your account (same mobile number).', 'खाता देखना भरोसेमंद ग्राहकों के लिए है। दुकान से अपने खाते के लिए चालू करवाएँ।')),
    h('button', { class: 'btn wa', type: 'button', onclick: () => S.openWA(`Namaste! Please turn on khata view for my account (${S.user.email}).`) }, tr('Ask on WhatsApp', 'WhatsApp पर पूछें'))));
  const bal = Number(k.balance);
  view(h('h1', { class: 'sec' }, title),
    h('div', { class: 'panel ptscard' }, h('small', null, bal > 0 ? tr('You owe the shop', 'दुकान का बकाया') : tr('Balance', 'बैलेंस')), h('b', { class: 'big' }, rs(Math.abs(bal))), bal < 0 ? h('span', null, tr('advance with the shop', 'दुकान के पास अग्रिम')) : null,
      Number(k.limit) > 0 ? h('p', { class: 'small' }, tr('Credit limit ', 'उधार सीमा ') + rs(k.limit)) : null),
    h('div', { class: 'panel' }, h('h2', null, tr('Entries', 'एंट्री')), (k.entries || []).map(e => h('div', { class: 'bar small' }, h('span', null, `${new Date(e.at + 'T00:00:00').toLocaleDateString('en-IN', { dateStyle: 'medium' })} · ${({ opening: tr('Opening', 'शुरुआती'), credit_sale: tr('Purchase on credit', 'उधार ख़रीद'), payment: tr('Payment', 'भुगतान'), adjustment: tr('Adjustment', 'समायोजन') })[e.kind] || e.kind}${e.ref ? ' · ' + e.ref : ''}`),
      h('b', { class: Number(e.amount) < 0 ? 'green' : '' }, (Number(e.amount) < 0 ? '−' : '+') + rs(Math.abs(e.amount))))),
      h('p', { class: 'small muted' }, tr('Pay at the shop or on delivery. Questions? Call the shop.', 'दुकान पर या डिलीवरी पर भुगतान करें।'))));
}

// ---------- kits & recipes pages ----------
function renderKits() {
  const kits = (S.CAT.kits || []).slice().sort((a, b) => inSeason(b) - inSeason(a));
  view(h('h1', { class: 'sec' }, '🪔 ' + tr('Festival kits', 'त्योहार किट')), h('p', { class: 'small muted' }, tr('Ready lists of what the shop stocks for each festival. Add the kit, then change quantities in your cart.', 'हर त्योहार की तैयार लिस्ट। किट जोड़ें, फिर कार्ट में मात्रा बदलें।')),
    h('div', { class: 'grid kits' }, kits.map(kitCard)), sec(tr('Combos', 'कॉम्बो'), null, h('div', { class: 'strip' }, (S.CAT.combos || []).map(S.comboCard))));
}
function renderRecipes(parts) {
  const all = S.CAT.recipes || [];
  const r = parts[0] && all.find(x => x.id === parts[0]);
  if (!r) return view(h('h1', { class: 'sec' }, '🍲 ' + tr('Recipe to cart', 'रेसिपी से कार्ट')), h('p', { class: 'small muted' }, tr('Pick a dish. We add the dry groceries you need.', 'डिश चुनें, ज़रूरी सामान कार्ट में।')), h('div', { class: 'grid' }, all.map(recipeCard)));
  const pick = new Set(r.items.map(i => i[0]));
  view(h('div', { class: 'panel fade-in' }, h('h1', null, r.emoji + ' ' + (L() ? r.title_hi : r.title)), h('p', { class: 'small muted' }, `${r.time} · ${tr('serves', 'लोग')} ${r.serves}`),
    h('h2', null, tr('Ingredients from the shop', 'दुकान का सामान')),
    r.items.filter(([id]) => S.P.get(id)).map(([id, q]) => { const p = S.P.get(id); return h('label', { class: 'line' }, h('input', { type: 'checkbox', checked: true, onchange: e => { if (e.target.checked) pick.add(id); else pick.delete(id); } }), h('img', { src: p.img, alt: '' }), h('div', { class: 'nm' }, p.name, h('small', null, p.size)), h('b', { class: 'small' }, rs(p.price))); }),
    h('p', { class: 'small muted' }, tr('Tick off what you already have at home.', 'जो घर पर है उसका टिक हटाएँ।')),
    h('button', { class: 'btn g full', type: 'button', onclick: () => { const n = addItems(r.items.filter(([id]) => pick.has(id))); toast(tr(`${n} ingredients added`, `${n} सामान जोड़ा`)); go('#/cart'); } }, tr('Add ingredients to cart', 'सामान कार्ट में डालें')),
    h('h2', null, tr('Steps', 'तरीक़ा')), h('ol', { class: 'small' }, r.steps.map(s => h('li', null, s)))));
}

// ---------- heritage / about ----------
function renderAbout() {
  const H = S.SHOP.heritage || {}, f = H.founders || [], yrs = nowIst().getFullYear() - (H.founded || S.SHOP.established);
  const fh = L() && H.founders_hi ? H.founders_hi : f;
  view(h('section', { class: 'about fade-in' },
      h('div', { class: 'abhero' }, h('img', { src: 'img/photo/story-720.webp', alt: tr('Spices, dals and dry fruits at Ganesh Bhandar', 'गणेश भंडार के मसाले, दालें और ड्राई फ्रूट्स') }),
        h('div', null, h('small', null, tr('Since ', 'स्थापना ') + (H.founded || 1988)), h('h1', null, L() ? (H.title_hi || H.title) : H.title), h('p', null, `${S.SHOP.name} · ${S.SHOP.address_short}, ${S.SHOP.city}`))),
      h('ol', { class: 'heritage' },
        h('li', null, h('em', null, String(H.founded || 1988)), h('b', null, tr('The shop opens', 'दुकान की शुरुआत')),
          h('p', null, tr(`${f.join(' and ')} start ${S.SHOP.name} on Station Feeder Road, Mahananda Para (Mahabirsthan), Siliguri.`, `${fh.join(' और ')} ने स्टेशन फीडर रोड, महानंदा पाड़ा (महाबीरस्थान), सिलीगुड़ी में ${S.SHOP.name_hi} शुरू किया।`))),
        h('li', null, h('em', null, '→'), h('b', null, tr('Passed down in the family', 'परिवार में आगे बढ़ी')),
          h('p', null, tr(`The shop is handed on from ${f.join(' and ')} (${H.founders_relation || 'father and uncle'}) to ${H.owner}.`, `${fh.join(' और ')} (पिता और चाचा) से दुकान ${H.owner_hi || H.owner} को सौंपी गई।`))),
        h('li', { class: 'now' }, h('em', null, tr('Today', 'आज')), h('b', null, tr(`${H.owner} runs the shop`, `${H.owner_hi || H.owner} दुकान चलाते हैं`)),
          h('p', null, tr(`${yrs}+ years on, the same counter now also takes orders on this website and app: ${S.P.size}+ products, home delivery, cash or UPI on delivery.`, `${yrs}+ साल बाद वही दुकान अब इस वेबसाइट और ऐप पर भी: ${S.P.size}+ प्रोडक्ट, होम डिलीवरी, डिलीवरी पर नकद या UPI।`)))),
      h('div', { class: 'yrs' }, h('div', null, h('b', null, yrs + '+'), tr('years', 'साल')), h('div', null, h('b', null, S.P.size + '+'), tr('products', 'प्रोडक्ट')), h('div', null, h('b', null, '★ ' + S.SHOP.google_rating), tr('on Google', 'गूगल पर'))),
      h('div', { class: 'row' }, h('a', { class: 'btn g', href: '#/' }, tr('Shop now', 'अभी ख़रीदें')), h('a', { class: 'btn o', href: S.SHOP.maps_url, target: '_blank', rel: 'noopener noreferrer' }, tr('Visit the shop', 'दुकान आएँ')))));
}

// ---------- track page: share status ----------
function shareStatusBtn(no, cur, labels, STEPS, amount) {
  return h('button', { class: 'btn o', type: 'button', onclick: () => {
    const st = cur === -1 ? tr('Cancelled', 'रद्द') : labels[STEPS[Math.max(0, cur)]];
    shareText('Order ' + no, `🛒 ${S.SHOP.name} ${tr('order', 'ऑर्डर')} ${no}: ${st} · ${rs(amount)}\n${tr('Shop', 'दुकान')}: ${S.SHOP.phone_display}`);
  } }, '📤 ' + tr('Share status', 'स्टेटस भेजें'));
}

// ---------- account shortcuts ----------
function accountLinks() {
  const L2 = [['🎁', 'Ganesh Bhandar Points', '#/rewards'], ['🔁', tr('Monthly list', 'मासिक लिस्ट'), '#/monthly'], ['🗓️', tr('Monthly ration', 'मासिक राशन'), '#/subs'], ['📒', tr('My khata', 'मेरा खाता'), '#/khata'], ['🔔', tr('Price alerts', 'दाम अलर्ट'), '#/alerts'], ['🏪', tr('Our story', 'हमारी कहानी'), '#/about']];
  return h('div', { class: 'panel' }, h('h2', null, tr('My shop', 'मेरी दुकान')), h('div', { class: 'qtiles' }, L2.map(([e, l, a]) => h('a', { class: 'qt', href: a }, h('i', { 'aria-hidden': 'true' }, e), h('span', null, l)))));
}

// ---------- first-visit onboarding ----------
function onboarding() {
  if (store.get('onb', 0) || /^#\/(share|track)/.test(location.hash) || navigator.webdriver) return;
  const d = h('dialog', { class: 'onb', 'aria-label': 'Welcome' });
  const steps = [
    ['🪔', tr('Namaste! Welcome to Ganesh Bhandar', 'नमस्ते! गणेश भंडार में स्वागत है'), tr(`Your family kirana shop in Siliguri since ${S.SHOP.established}. Now on your phone.`, `${S.SHOP.established} से सिलीगुड़ी की आपकी पारिवारिक किराना दुकान, अब आपके फ़ोन पर।`)],
    ['🗣️', tr('Order your way', 'अपने तरीक़े से ऑर्डर'), tr('Search, speak 🎤, or paste your whole list. Reorder your monthly list in one tap.', 'खोजें, बोलें 🎤 या पूरी लिस्ट डालें। मासिक लिस्ट एक टैप में।')],
    ['💵', tr('Pay on delivery', 'डिलीवरी पर भुगतान'), tr('Cash or UPI when your order arrives. Earn Ganesh Bhandar Points on every delivered order.', 'सामान आने पर नकद या UPI। हर ऑर्डर पर गणेश भंडार पॉइंट्स।')]];
  let i = 0;
  const body = h('div');
  const draw = () => { body.textContent = ''; const [e, t1, t2] = steps[i];
    body.append(h('div', { class: 'big' }, e), h('h2', null, t1), h('p', null, t2), h('div', { class: 'dots' }, steps.map((_, k) => h('i', { class: k === i ? 'on' : '' }))),
      i === 0 ? h('div', { class: 'row' }, h('button', { class: 'btn o', type: 'button', onclick: () => { if (S.lang !== 'en') $('#langBtn').click(); i++; draw(); } }, 'English'), h('button', { class: 'btn o', type: 'button', onclick: () => { if (S.lang !== 'hi') $('#langBtn').click(); i++; draw(); } }, 'हिंदी')) : null,
      h('div', { class: 'row' }, h('button', { class: 'btn ghost', type: 'button', onclick: done }, tr('Skip', 'छोड़ें')), h('button', { class: 'btn g', type: 'button', onclick: () => { if (++i >= steps.length) done(); else draw(); } }, i === steps.length - 1 ? tr('Start shopping', 'ख़रीदारी शुरू') : tr('Next', 'आगे')))); };
  const done = () => { store.set('onb', 1); d.close(); d.remove(); };
  d.append(body); document.body.append(d); draw();
  try { d.showModal(); } catch (e) { done(); }
}

function afterInit() {
  addMic(); checkWatches(); onboarding();
  window.addEventListener('online', () => toast(tr('Back online', 'इंटरनेट वापस आया')));
  window.addEventListener('offline', () => toast(tr('You are offline. You can still browse; orders need internet.', 'आप ऑफ़लाइन हैं। ब्राउज़ कर सकते हैं; ऑर्डर के लिए इंटरनेट चाहिए।')));
  const sp = new URLSearchParams(location.search).get('a');
  if (sp === 'voice') setTimeout(() => startVoice(), 600);
}

window.GBX = {
  routes: { about: renderAbout, kits: renderKits, recipes: renderRecipes, list: renderList, monthly: renderMonthly, subs: renderSubs, rewards: renderRewards, khata: renderKhata, alerts: renderAlerts, share: renderShare },
  nav: { subs: 'account', rewards: 'account', khata: 'account', alerts: 'account', monthly: 'orders' },
  homeTop, homeMid, cardExtra, cartTools, pointsBox, pointsToUse: () => ptsChoice, shareStatusBtn, accountLinks, afterInit, parseLine, parseShoppingList, allOrders, addItems, recipeCard, listenVoice, hasVoice, stopVoiceListen
};
})();
