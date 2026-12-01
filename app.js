/* Ganesh Bhandar storefront. No third-party code except the optional, self-hosted supabase.js. */
'use strict';
(() => {
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.textContent = ''; return; } }

// ---------- tiny helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat(9)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const rs = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const clean = (s, n = 120) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>"`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const store = {
  get(k, d) { try { const v = localStorage.getItem('gb_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('gb_' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('gb_' + k); } catch (e) {} }
};
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
const placeholder = v => !v || /^FILL_/.test(String(v));
const ist = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));

// ---------- i18n ----------
const T = {
  en: { home: 'Home', categories: 'Categories', orders: 'Orders', account: 'Account', cart: 'Cart', offers: 'Offers', search: 'Search “atta”, “dal”, “ghee”…',
    add: 'ADD', seeAll: 'See all', shopByCat: 'Shop by category', bestsellers: 'Bestsellers', buyAgain: 'Buy again', combos: 'One-tap combos', combosSub: 'Monthly ration, spice trio and catering kits in one tap',
    addPack: '+ Add pack', estTotal: 'Pack total', offersT: 'Offers & coupons', story: 'Our story', since: 'Since 1988', storyT: 'Three generations of trust',
    storyP: 'Ganesh Bhandar opened its doors in 1988 on Station Feeder Road, Mahananda Para (Mahabirsthan). We have served Siliguri families, caterers, restaurants and charitable trusts ever since: pure spices, fresh dals and atta, cooking oils, ghee tins and dry fruits, at fair retail and wholesale rates.',
    years: 'years serving Siliguri', skus: 'everyday items', rating: 'on Google', openNow: 'Open now', closedNow: 'Closed now', closes: 'Closes', opens: 'Opens at', opensTomorrow: 'Opens tomorrow',
    hours: 'Store hours & location', directions: 'Get directions', mapsOpen: 'Open on Google Maps', shareShop: 'Share shop', call: 'Call store', waOrder: 'Order on WhatsApp', b2b: 'B2B wholesale quote',
    delivery: 'Home delivery across Siliguri', deliverySub: 'Skip carrying heavy ration bags. Order here or send your list on WhatsApp.', tapArea: 'Tap your area',
    step1: 'Send your list', step1d: 'Add items here, or WhatsApp a photo of your written list.', step2: 'We confirm', step2d: 'We confirm today’s rates and your delivery slot.', step3: 'Doorstep delivery', step3d: 'Packed cleanly at our store. Pay cash or UPI on delivery.',
    faq: 'Frequently asked questions', cartEmpty: 'Your cart is empty', cartEmptyD: 'Add atta, dal, masala and more. Free delivery above ', startShop: 'Start shopping',
    bill: 'Bill details', itemTotal: 'Item total', deliveryFee: 'Delivery fee', free: 'FREE', couponOff: 'Coupon discount', toPay: 'To pay', saved: 'You save', onThis: 'on this order',
    addMoreFree: 'Add {x} more for FREE delivery', freeUnlocked: 'Yay! FREE delivery unlocked', slotT: 'Delivery slot', express: 'Express', expressD: '~{m} min · nearby areas',
    apply: 'Apply', couponPh: 'Coupon code', proceed: 'Proceed to checkout', fbt: 'Frequently bought together', youMayLike: 'You may also like',
    checkout: 'Checkout', name: 'Full name', phone: 'Mobile number', addr: 'House / street / area', landmark: 'Landmark (optional)', area: 'Area', pin: 'PIN code', notes: 'Note for the shop (optional)',
    pay: 'Payment', cod: 'Cash on Delivery', codD: 'Pay cash when your order arrives', upi: 'UPI', upiD: 'Scan the QR or pay in your UPI app (GPay, PhonePe, Paytm). You can also pay when the order arrives.', payTo: 'Pay to', payApp: 'Pay via UPI app', utr: 'After paying, enter the UTR / UPI reference no.', utrH: 'Leave this blank if you will pay at the door. We will mark it verified once we see the payment.', bankTransfer: 'Bank transfer', acNo: 'A/c no.', bankName: 'Bank',
    online: 'Pay online (coming soon)', onlineD: 'Online payment is not switched on. We never ask for card details here.', place: 'Place order', placeWa: 'Place order',
    saveAddr: 'Save this address on this phone', guestNote: 'No account needed. Your order goes straight to the shop. Track it with your order number and mobile. WhatsApp is optional.',
    track: 'Track order', orderPlaced: 'Order placed', confirmed: 'Confirmed by shop', packed: 'Packed', ofd: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled',
    liveStatus: 'Live status from the shop', estStatus: 'This order is still on this phone and has not reached the shop yet. Enter your details below so we can send it.',
    findOrder: 'Find an order', findOrderD: 'Enter the order number and the mobile used at checkout.', findOrderGo: 'Show status', pendingSend: 'Send this order to the shop', pendingNote: 'An order on this phone has not reached the shop yet. Add your name, mobile and address so we can send it now.',
    reorder: 'Reorder', noOrders: 'No orders yet', noOrdersD: 'Your orders and one-tap reorder will show here.',
    signIn: 'Sign in', register: 'Create free account', email: 'Email', password: 'Password (min 8 characters)', signOut: 'Sign out', myAddr: 'Saved addresses', addAddr: 'Add address',
    accNote: 'Free account with email + mobile. Saves addresses, order history and reorder. Your data is only used to deliver your orders.',
    noBackend: 'Accounts are being set up. You can still place an order as a guest.', rateIt: 'Rate items', b2bT: 'B2B wholesale & institutional supply',
    b2bP: 'Bulk oils, ghee tins, dals, atta/besan, pure spices and dry fruits for caterers, restaurants, hostels, schools and trusts, with an itemized Bill of Supply quotation within 24 hours.',
    org: 'Business / organisation name', buyer: 'Buyer category', req: 'Requirement summary', sendB2b: 'Send B2B inquiry on WhatsApp', copy: 'Copy text', close: 'Close',
    waTitle: 'Send your order on WhatsApp', sortF: 'Featured', sortLH: 'Price: low to high', sortHL: 'Price: high to low', sortD: 'Biggest discount', results: 'results for', noResults: 'No items match. Add it as a note at checkout or WhatsApp us.',
    installT: 'Install the Ganesh Bhandar app', installD: 'Faster ordering, works offline.', install: 'Install', festive: 'Festive offer', policies: 'Policies',
    privacy: 'Privacy', terms: 'Terms', refund: 'Refunds & returns', credits: 'Photo credits', cancel: 'Cancel order', retail: 'Home / Retail', wholesale: 'Wholesale', items: 'items', item: 'item'
  },
  hi: { home: 'होम', categories: 'श्रेणियाँ', orders: 'ऑर्डर', account: 'खाता', cart: 'कार्ट', offers: 'ऑफ़र', search: '“आटा”, “दाल”, “घी” खोजें…',
    add: 'जोड़ें', seeAll: 'सभी देखें', shopByCat: 'श्रेणी से खरीदें', bestsellers: 'सबसे ज़्यादा बिकने वाले', buyAgain: 'फिर से खरीदें', combos: 'वन-टैप कॉम्बो', combosSub: 'मासिक राशन, मसाला तिकड़ी और कैटरिंग किट एक टैप में',
    addPack: '+ पैक जोड़ें', estTotal: 'पैक कुल', offersT: 'ऑफ़र और कूपन', story: 'हमारी कहानी', since: '1988 से', storyT: 'तीन पीढ़ियों का भरोसा',
    storyP: 'गणेश भंडार 1988 में स्टेशन फीडर रोड, महानंदा पाड़ा (महाबीरस्थान) में खुला। तब से हम सिलीगुड़ी के परिवारों, कैटरर्स, रेस्टोरेंट और ट्रस्टों की सेवा कर रहे हैं: शुद्ध मसाले, ताज़ी दालें और आटा, खाने का तेल, घी के टिन और ड्राई फ्रूट्स, सही खुदरा और थोक दाम पर।',
    years: 'साल से सिलीगुड़ी की सेवा', skus: 'रोज़ की चीज़ें', rating: 'गूगल पर', openNow: 'अभी खुला है', closedNow: 'अभी बंद है', closes: 'बंद होगा', opens: 'खुलेगा', opensTomorrow: 'कल खुलेगा',
    hours: 'दुकान का समय और पता', directions: 'रास्ता देखें', mapsOpen: 'गूगल मैप पर खोलें', shareShop: 'दुकान शेयर करें', call: 'कॉल करें', waOrder: 'व्हाट्सऐप पर ऑर्डर', b2b: 'B2B थोक कोटेशन',
    delivery: 'पूरे सिलीगुड़ी में होम डिलीवरी', deliverySub: 'भारी राशन बैग उठाने की ज़रूरत नहीं। यहाँ ऑर्डर करें या व्हाट्सऐप पर लिस्ट भेजें।', tapArea: 'अपना इलाका चुनें',
    step1: 'लिस्ट भेजें', step1d: 'यहाँ सामान जोड़ें या लिखी हुई लिस्ट की फ़ोटो व्हाट्सऐप करें।', step2: 'हम पक्का करेंगे', step2d: 'आज का रेट और डिलीवरी का समय पक्का करेंगे।', step3: 'घर तक डिलीवरी', step3d: 'दुकान पर साफ़ पैकिंग। डिलीवरी पर नकद या UPI।',
    faq: 'अक्सर पूछे जाने वाले सवाल', cartEmpty: 'आपका कार्ट खाली है', cartEmptyD: 'आटा, दाल, मसाले और बहुत कुछ जोड़ें। फ्री डिलीवरी ', startShop: 'खरीदारी शुरू करें',
    bill: 'बिल', itemTotal: 'सामान का कुल', deliveryFee: 'डिलीवरी शुल्क', free: 'फ्री', couponOff: 'कूपन छूट', toPay: 'कुल देय', saved: 'आपकी बचत', onThis: 'इस ऑर्डर पर',
    addMoreFree: 'फ्री डिलीवरी के लिए {x} और जोड़ें', freeUnlocked: 'वाह! फ्री डिलीवरी मिल गई', slotT: 'डिलीवरी का समय', express: 'एक्सप्रेस', expressD: '~{m} मिनट · पास के इलाके',
    apply: 'लगाएँ', couponPh: 'कूपन कोड', proceed: 'चेकआउट करें', fbt: 'अक्सर साथ में खरीदे जाते हैं', youMayLike: 'आपको यह भी पसंद आ सकता है',
    checkout: 'चेकआउट', name: 'पूरा नाम', phone: 'मोबाइल नंबर', addr: 'मकान / गली / इलाका', landmark: 'लैंडमार्क (वैकल्पिक)', area: 'इलाका', pin: 'पिन कोड', notes: 'दुकान के लिए नोट (वैकल्पिक)',
    pay: 'भुगतान', cod: 'कैश ऑन डिलीवरी', codD: 'ऑर्डर आने पर नकद दें', upi: 'UPI', upiD: 'QR स्कैन करें या UPI ऐप से पे करें (GPay, PhonePe, Paytm)। ऑर्डर आने पर भी पे कर सकते हैं।', payTo: 'भुगतान', payApp: 'UPI ऐप से पे करें', utr: 'पे करने के बाद UTR / UPI रेफरेंस नंबर लिखें', utrH: 'अगर आप दरवाज़े पर पे करेंगे तो खाली छोड़ दें। पेमेंट दिखते ही हम इसे वेरिफ़ाई कर देंगे।', bankTransfer: 'बैंक ट्रांसफर', acNo: 'खाता संख्या', bankName: 'बैंक',
    online: 'ऑनलाइन भुगतान (जल्द)', onlineD: 'ऑनलाइन भुगतान अभी चालू नहीं है। हम यहाँ कार्ड की जानकारी कभी नहीं माँगते।', place: 'ऑर्डर करें', placeWa: 'ऑर्डर करें',
    saveAddr: 'यह पता इसी फ़ोन पर सेव करें', guestNote: 'खाता ज़रूरी नहीं। आपका ऑर्डर सीधे दुकान तक जाएगा। ऑर्डर नंबर और मोबाइल से ट्रैक करें। व्हाट्सऐप वैकल्पिक है।',
    track: 'ऑर्डर ट्रैक करें', orderPlaced: 'ऑर्डर हो गया', confirmed: 'दुकान ने पक्का किया', packed: 'पैक हो गया', ofd: 'डिलीवरी के लिए निकला', delivered: 'डिलीवर हो गया', cancelled: 'रद्द',
    liveStatus: 'दुकान से लाइव स्टेटस', estStatus: 'यह ऑर्डर अभी इस फ़ोन पर है, दुकान तक नहीं गया। नीचे नाम, मोबाइल और पता भरें ताकि हम इसे भेज सकें।',
    findOrder: 'ऑर्डर खोजें', findOrderD: 'ऑर्डर नंबर और चेकआउट पर इस्तेमाल किया मोबाइल लिखें।', findOrderGo: 'स्टेटस देखें', pendingSend: 'यह ऑर्डर दुकान को भेजें', pendingNote: 'इस फ़ोन पर एक ऑर्डर दुकान तक नहीं पहुँचा है। नाम, मोबाइल और पता लिखें ताकि हम अभी भेज सकें।',
    reorder: 'फिर से ऑर्डर', noOrders: 'अभी कोई ऑर्डर नहीं', noOrdersD: 'आपके ऑर्डर और वन-टैप रीऑर्डर यहाँ दिखेंगे।',
    signIn: 'साइन इन', register: 'फ्री खाता बनाएँ', email: 'ईमेल', password: 'पासवर्ड (कम से कम 8 अक्षर)', signOut: 'साइन आउट', myAddr: 'सेव किए पते', addAddr: 'पता जोड़ें',
    accNote: 'ईमेल + मोबाइल से फ्री खाता। पते, ऑर्डर हिस्ट्री और रीऑर्डर सेव होते हैं। आपकी जानकारी सिर्फ़ डिलीवरी के लिए है।',
    noBackend: 'खाते की सुविधा तैयार हो रही है। आप बिना खाते के भी ऑर्डर कर सकते हैं।', rateIt: 'रेटिंग दें', b2bT: 'B2B थोक और संस्थागत सप्लाई',
    b2bP: 'कैटरर्स, रेस्टोरेंट, हॉस्टल, स्कूल और ट्रस्ट के लिए थोक तेल, घी टिन, दालें, आटा/बेसन, शुद्ध मसाले और ड्राई फ्रूट्स, 24 घंटे में आइटमवार बिल ऑफ़ सप्लाई कोटेशन के साथ।',
    org: 'व्यवसाय / संस्था का नाम', buyer: 'खरीदार श्रेणी', req: 'ज़रूरत का विवरण', sendB2b: 'व्हाट्सऐप पर B2B पूछताछ भेजें', copy: 'टेक्स्ट कॉपी करें', close: 'बंद करें',
    waTitle: 'व्हाट्सऐप पर ऑर्डर भेजें', sortF: 'खास', sortLH: 'दाम: कम से ज़्यादा', sortHL: 'दाम: ज़्यादा से कम', sortD: 'सबसे ज़्यादा छूट', results: 'नतीजे', noResults: 'कुछ नहीं मिला। चेकआउट पर नोट लिखें या व्हाट्सऐप करें।',
    installT: 'गणेश भंडार ऐप इंस्टॉल करें', installD: 'तेज़ ऑर्डर, बिना इंटरनेट भी खुलता है।', install: 'इंस्टॉल', festive: 'त्योहार ऑफ़र', policies: 'नीतियाँ',
    privacy: 'गोपनीयता', terms: 'शर्तें', refund: 'रिफ़ंड और वापसी', credits: 'फ़ोटो क्रेडिट', cancel: 'ऑर्डर रद्द करें', retail: 'घर / खुदरा', wholesale: 'थोक', items: 'सामान', item: 'सामान'
  }
};
let lang = store.get('lang', 'en');
const t = (k, vars) => { let s = (T[lang] && T[lang][k]) || T.en[k] || k; if (vars) for (const v in vars) s = s.replace('{' + v + '}', vars[v]); return s; };
const pn = p => (lang === 'hi' && p.name_hi) ? p.name_hi : p.name;
const cn = c => (lang === 'hi' && c.name_hi) ? c.name_hi : c.name;

// ---------- state ----------
let SHOP = null, CAT = null, P = new Map(), RATINGS = new Map();
let cart = store.get('cart', {});           // {id: qty}
let coupon = store.get('coupon', '');
let slot = store.get('slot', 'express');
let sb = null, user = null, profile = null;
const MAXQ = 20;

// ---------- theme ----------
function applyTheme(mode) {
  const dark = mode === 'dark' || (mode == null && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  $('meta[name=theme-color]').setAttribute('content', dark ? '#0f1411' : '#faf8f5');
}
applyTheme(store.get('theme', null));
$('#themeBtn').addEventListener('click', () => { const d = !document.documentElement.classList.contains('dark'); store.set('theme', d ? 'dark' : 'light'); applyTheme(d ? 'dark' : 'light'); });

// ---------- skeleton while loading ----------
function skeleton() {
  const v = $('#view'); v.textContent = '';
  v.append(h('div', { class: 'skel sk-hero' }),
    h('div', { class: 'sec' }, h('div', { class: 'cats' }, Array.from({ length: 9 }, () => h('div', { class: 'skel sk-cat' })))),
    h('div', { class: 'grid' }, Array.from({ length: 6 }, () => h('div', { class: 'skel sk-card' }))));
}
skeleton();

// ---------- data ----------
async function getJSON(u) { const r = await fetch(u, { cache: 'no-cache', credentials: 'omit' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); }); }

try { const rf = new URLSearchParams(location.search).get('ref'); if (rf && /^GB[A-Z0-9]{4,10}$/i.test(rf)) store.set('ref', rf.toUpperCase()); } catch (e) {}
async function init() {
  const [shop, cat, be] = await Promise.all([getJSON('shop.json'), getJSON('products.json'), getJSON('backend.json').catch(() => ({}))]);
  SHOP = shop; CAT = cat;
  cat.products.forEach((p, i) => P.set(p.id, Object.assign({ sort: i }, p)));
  if (be && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(be.supabase_url || '') && be.supabase_anon_key) {
    try {
      await loadScript('supabase.js');
      sb = window.supabase.createClient(be.supabase_url, be.supabase_anon_key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      const pageAll = async () => { let all = [], from = 0; for (;;) { const { data, error } = await sb.from('shop_products').select('*').order('sort').range(from, from + 999); if (error || !data) return all.length ? all : null; all = all.concat(data); if (data.length < 1000) return all; from += 1000; } };
      const [live, { data: rt }] = await Promise.all([pageAll(), sb.from('product_ratings').select('*')]);
      if (live && live.length) {
        const seen = new Set();
        live.forEach(r => { seen.add(r.id); const base = P.get(r.id) || {}; P.set(r.id, Object.assign({}, base, r, { mrp: Number(r.mrp), price: Number(r.price), img: r.img || base.img || 'icon-192.png' })); });
        for (const id of Array.from(P.keys())) if (!seen.has(id)) P.delete(id);
      }
      (rt || []).forEach(r => RATINGS.set(r.sku, r));
      const { data: s } = await sb.auth.getSession(); user = s.session ? s.session.user : null;
      sb.auth.onAuthStateChange((_e, sess) => { user = sess ? sess.user : null; profile = null; route(); });
    } catch (e) { console.warn('backend offline, using local catalog'); sb = null; }
  }
  for (const id of Object.keys(cart)) if (!P.has(id)) delete cart[id];
  for (let i = 0; i < 60 && !(window.GBX && GBX.loadData); i++) await new Promise(r => setTimeout(r, 25));
  if (window.GBX && GBX.loadData) { try { await GBX.loadData(); } catch (e) { console.warn('extras data', e); } }
  saveCart(); applyLang(); route(); setInterval(updateHours, 60000);
  if (window.GBX) GBX.afterInit();
  if (sb) syncPendingOrders();
}

// ---------- shop hours ----------
function clock(hm) {
  const [hr, mn] = String(hm || '00:00').split(':').map(Number);
  return new Date(2000, 0, 1, hr, mn || 0).toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit' });
}
function clockMins(m) { return clock(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')); }
function minsOf(hm) { const [hr, mn] = String(hm || '00:00').split(':').map(Number); return hr * 60 + (mn || 0); }
function openDays() { return (SHOP.hours && SHOP.hours.days) || [0, 1, 2, 3, 4, 5, 6]; }
const DAYN = i => new Date(2000, 0, 2 + i).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long' });
function hoursState() {
  const n = ist(), d = n.getDay(), m = n.getHours() * 60 + n.getMinutes();
  const openM = minsOf(SHOP.hours.open), closeM = minsOf(SHOP.hours.close), days = openDays();
  const open = days.includes(d) && m >= openM && m < closeM;
  let openLabel, nextDay = '';
  if (days.includes(d) && m < openM) openLabel = `${t('opens')} ${clock(SHOP.hours.open)}`;
  else {
    let k = 1; while (k <= 7 && !days.includes((d + k) % 7)) k++;
    nextDay = DAYN((d + k) % 7);
    openLabel = k === 1 ? `${t('opensTomorrow')} ${clock(SHOP.hours.open)}` : `${lang === 'hi' ? 'खुलेगा' : 'Opens'} ${nextDay} ${clock(SHOP.hours.open)}`;
  }
  return { open, closeLabel: clock(SHOP.hours.close), openLabel, closedToday: !days.includes(d), dayName: DAYN(d), nextDay: nextDay || DAYN(d) };
}
function updateHours() { $$('[data-hours]').forEach(el => renderHoursPill(el)); }
function renderHoursPill(el) {
  const s = hoursState(); el.textContent = '';
  el.append(h('span', { class: 'dot ' + (s.open ? 'on' : 'off') }), s.open ? `${t('openNow')} · ${t('closes')} ${s.closeLabel}` : s.closedToday ? `${lang === 'hi' ? 'आज बंद' : 'Closed today'} (${s.dayName}) · ${s.openLabel}` : `${t('closedNow')} · ${s.openLabel}`);
}

// ---------- cart ----------
function saveCart() {
  store.set('cart', cart);
  const n = Object.values(cart).reduce((a, b) => a + b, 0), c = $('#navCnt');
  c.hidden = !n; c.textContent = n;
  renderCartBar();
}
function setQty(id, q, srcEl) {
  q = Math.max(0, Math.min(MAXQ, q | 0));
  const before = cart[id] || 0;
  if (q) cart[id] = q; else delete cart[id];
  saveCart();
  if (q > before && srcEl) fly(srcEl);
  if (q !== before && navigator.vibrate) try { navigator.vibrate(q > before ? 8 : 4); } catch (e) {}
  $$(`[data-stepper="${CSS.escape(id)}"]`).forEach(el => el.replaceWith(stepper(P.get(id))));
  if (location.hash.startsWith('#/cart')) renderCart();
  if (q === MAXQ) toast('Max ' + MAXQ + ' per item. Need more? Use B2B quote.');
}
function unitFor(p, q) { let best = p.price; if (Array.isArray(p.slabs)) p.slabs.forEach(sl => { if (q >= sl.min && Number(sl.price) < best) best = Number(sl.price); }); return best; }
function totals() {
  let item = 0, mrp = 0, n = 0;
  for (const [id, q] of Object.entries(cart)) { const p = P.get(id); if (!p) continue; item += unitFor(p, q) * q; mrp += Math.max(p.mrp, p.price) * q; n += q; }
  const D = Object.assign({}, SHOP.delivery, window.GBX && GBX.feeRule ? GBX.feeRule() : {}), fee = item === 0 || item >= D.free_above ? 0 : D.fee;
  let disc = 0, cErr = '';
  const c = SHOP.coupons.find(x => x.code === coupon);
  if (c) { if (item < c.min) cErr = `Add ${rs(c.min - item)} more to use ${c.code}`; else disc = Math.min(item, c.type === 'flat' ? c.value : Math.min(Math.round(item * c.value / 100), c.max || 1e9)); }
  const kd = window.GBX && GBX.kitDiscount ? Math.min(GBX.kitDiscount(cart, unitFor), Math.max(item - disc, 0)) : 0;
  return { item, mrp, n, fee, disc, kd, cErr, rule: D, total: item + fee - disc - kd, save: mrp - item + disc + kd + (item >= D.free_above && item ? D.fee : 0) };
}
function renderCartBar() {
  const bar = $('#cartbar'); if (!SHOP) return;
  const tt = totals(), hide = !tt.n || /^#\/(cart|checkout)/.test(location.hash);
  bar.hidden = hide; bar.textContent = '';
  if (hide) return;
  bar.append(h('a', { href: '#/cart', 'aria-label': 'View cart' },
    h('span', null, h('small', null, `${tt.n} ${tt.n > 1 ? t('items') : t('item')}`), h('b', null, rs(tt.item))),
    h('span', null, h('b', null, t('cart') + ' ›'))));
}
function fly(src) {
  const card = src.closest('.card,.line,.combo'), img = card && card.querySelector('img');
  const target = $('nav.dock a[data-nav=cart]');
  if (!img || !target || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const a = img.getBoundingClientRect(), b = target.getBoundingClientRect();
  const f = h('img', { class: 'flyer', src: img.currentSrc || img.src, alt: '' });
  f.style.left = a.left + 'px'; f.style.top = a.top + 'px';
  document.body.append(f);
  requestAnimationFrame(() => { f.style.transform = `translate(${b.left + b.width / 2 - a.left - 22}px, ${b.top - a.top}px) scale(.4)`; f.style.opacity = '.3'; });
  setTimeout(() => { f.remove(); target.classList.add('bump'); setTimeout(() => target.classList.remove('bump'), 320); }, 620);
}

// ---------- product UI ----------
function stepper(p) {
  const q = cart[p.id] || 0;
  if (!p.stock) return h('span', { class: 'oos', 'data-stepper': p.id }, 'Out of stock');
  if (!q) return h('button', { class: 'add', type: 'button', 'data-stepper': p.id, 'aria-label': `Add ${p.name}`, onclick: e => setQty(p.id, 1, e.currentTarget) }, t('add'));
  return h('span', { class: 'step bump', 'data-stepper': p.id, role: 'group', 'aria-label': `Quantity of ${p.name}` },
    h('button', { type: 'button', 'aria-label': 'Remove one', onclick: () => setQty(p.id, q - 1) }, '−'),
    h('span', { 'aria-live': 'polite' }, q),
    h('button', { type: 'button', 'aria-label': 'Add one', onclick: e => setQty(p.id, q + 1, e.currentTarget) }, '+'));
}
function isPhoto(src) {
  src = String(src || '');
  return /^https?:\/\//i.test(src) || /\.(webp|jpe?g|png)(\?|$)/i.test(src);
}
function catPlaceholder(cat) { return 'img/p/cat-' + (cat && /^(staples|dals|oil|spices|dryfruits|snacks|beverages|grocery|household|personal|pooja|dairy|daily|other)$/.test(cat) ? cat : 'other') + '.svg'; }
function pimg(p, cls) {
  const src = (p && p.img) ? p.img : catPlaceholder(p && p.cat);
  const photo = isPhoto(src);
  return h('img', {
    src, alt: (p && p.name) || '', loading: 'lazy', decoding: 'async', width: 200, height: 200,
    class: (photo ? 'photo ' : '') + (cls || ''),
    onerror: ev => {
      const img = ev.currentTarget;
      if (img.dataset.fb) return;
      img.dataset.fb = '1';
      img.classList.remove('photo');
      img.src = catPlaceholder(p && p.cat);
    }
  });
}
function card(p) {
  const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0, r = RATINGS.get(p.id);
  return h('article', { class: 'card fade-in' },
    h('div', { class: 'im' }, h('a', { href: '#/p/' + encodeURIComponent(p.id), 'aria-label': p.name }, pimg(p))),
    off ? h('span', { class: 'badge' }, off + '% OFF') : null,
    p.tag ? h('span', { class: 'tag' }, p.tag === 'bestseller' ? '★ Bestseller' : p.tag === 'shop' ? 'Loose' : p.tag) : null,
    h('div', { class: 'eta2' }, '⚡ ' + (p.ref ? 'Same-day' : `${SHOP.delivery.express_minutes} min*`)),
    h('h3', { title: p.name }, pn(p)),
    h('div', { class: 'size' }, p.size),
    r && r.n ? h('div', { class: 'stars', 'aria-label': `Rated ${r.avg} of 5 by ${r.n} customers` }, h('i', null, '★'), `${r.avg} (${r.n})`) : null,
    p.moq && wholesale ? h('div', { class: 'moq' }, p.moq) : null,
    window.GBX ? GBX.cardExtra(p) : null,
    h('div', { class: 'prow' }, h('div', { class: 'price' }, h('b', null, rs(p.price)), off ? h('s', null, rs(p.mrp)) : (p.note ? h('span', { class: 'size' }, '') : null)), stepper(p)));
}
let wholesale = false;
function list(filter) { return Array.from(P.values()).filter(filter || (() => true)); }

// ---------- search (instant, typo-tolerant-ish, Hinglish aliases) ----------
function norm(s) { return String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim(); }
function searchP(q) {
  q = norm(q); if (!q) return [];
  const al = CAT.aliases || {}, terms = q.split(' ').map(w => al[w] || w);
  const scored = [];
  for (const p of P.values()) {
    const hay = norm(`${p.name} ${p.name_hi || ''} ${p.cat} ${p.tag || ''} ${p.size}`);
    let s = 0;
    for (const w of terms) {
      if (hay.includes(w)) s += hay.startsWith(w) ? 3 : 2;
      else if (w.length > 3 && hay.split(' ').some(x => x.length > 3 && lev(x.slice(0, w.length), w) <= 1)) s += 1;
      else { s = 0; break; }
    }
    if (s) scored.push([s + (p.tag === 'bestseller' ? .5 : 0), p]);
  }
  return scored.sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
function lev(a, b) { const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
function hl(text, q) {
  const i = text.toLowerCase().indexOf(norm(q).split(' ')[0] || '\u0000');
  if (i < 0 || !q) return [text];
  const L = (norm(q).split(' ')[0]).length;
  return [text.slice(0, i), h('mark', null, text.slice(i, i + L)), text.slice(i + L)];
}
let sIdx = -1;
function suggest() {
  const q = $('#q').value, ul = $('#sugg'); ul.textContent = ''; sIdx = -1;
  if (!q.trim()) {
    const recent = store.get('recent', []);
    if (!recent.length) { ul.hidden = true; $('#q').setAttribute('aria-expanded', 'false'); return; }
    ul.append(h('li', { class: 'hd', role: 'presentation' }, 'Recent'), recent.map(r => h('li', { role: 'option', onmousedown: e => { e.preventDefault(); go('#/s/' + encodeURIComponent(r)); } }, '🕘 ', r)));
  } else {
    const res = searchP(q).slice(0, 7);
    const cats = CAT.categories.filter(c => norm(c.name + ' ' + c.name_hi).includes(norm(q))).slice(0, 2);
    cats.forEach(c => ul.append(h('li', { role: 'option', onmousedown: e => { e.preventDefault(); go('#/c/' + c.id); } }, h('img', { src: c.icon, alt: '' }), hl(cn(c), q), h('small', null, t('categories')))));
    res.forEach(p => ul.append(h('li', { role: 'option', 'data-id': p.id, onmousedown: e => { e.preventDefault(); go('#/s/' + encodeURIComponent(p.name)); } },
      h('img', { src: p.img, alt: '' }), h('span', null, hl(pn(p), q)), h('small', null, rs(p.price)))));
    if (!res.length && !cats.length) ul.append(h('li', { class: 'hd', role: 'presentation' }, t('noResults')));
  }
  ul.hidden = false; $('#q').setAttribute('aria-expanded', 'true');
}
function submitSearch(q) {
  q = clean(q, 40); if (!q) return;
  const r = store.get('recent', []).filter(x => x !== q); r.unshift(q); store.set('recent', r.slice(0, 6));
  go('#/s/' + encodeURIComponent(q));
}
$('#q').addEventListener('input', suggest);
$('#q').addEventListener('focus', suggest);
$('#q').addEventListener('blur', () => setTimeout(() => { $('#sugg').hidden = true; $('#q').setAttribute('aria-expanded', 'false'); }, 120));
$('#q').addEventListener('keydown', e => {
  const items = $$('#sugg li[role=option]');
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sIdx = (sIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((li, i) => li.setAttribute('aria-selected', i === sIdx)); }
  else if (e.key === 'Enter' && sIdx >= 0 && items[sIdx]) { e.preventDefault(); items[sIdx].dispatchEvent(new MouseEvent('mousedown')); }
  else if (e.key === 'Escape') $('#sugg').hidden = true;
});
$('#searchForm').addEventListener('submit', e => { e.preventDefault(); submitSearch($('#q').value); $('#q').blur(); });

// ---------- router ----------
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
window.addEventListener('hashchange', route);
function setNav(k) { $$('nav.dock a').forEach(a => a.toggleAttribute('aria-current', a.dataset.nav === k) || (a.dataset.nav === k && a.setAttribute('aria-current', 'page'))); $$('nav.dock a').forEach(a => { if (a.dataset.nav === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
function view(...kids) { const v = $('#view'); v.textContent = ''; v.append(...[pendingSyncEl(), ...kids].flat(9).filter(x => x != null && x !== false)); window.scrollTo(0, 0); renderCartBar(); }
function route() {
  if (!SHOP) return;
  const hsh = location.hash || '#/', parts = hsh.slice(2).split('/');
  const r = parts[0] || '';
  $('#sugg').hidden = true;
  if (r === '' ) { setNav('home'); renderHome(); }
  else if (r === 'c') { setNav('cat'); renderCat(parts[1] || CAT.categories[0].id); }
  else if (r === 's') { setNav('home'); renderSearch(decodeURIComponent(parts.slice(1).join('/'))); }
  else if (r === 'cart') { setNav('cart'); renderCart(); }
  else if (r === 'checkout') { setNav('cart'); renderCheckout(); }
  else if (r === 'track') { setNav('orders'); renderTrack(decodeURIComponent(parts[1] || '')); }
  else if (r === 'orders') { setNav('orders'); renderOrders(); }
  else if (r === 'offers') { setNav('home'); renderOffers(); }
  else if (r === 'help') { setNav('home'); renderHelp(); }
  else if (r === 'b2b') { setNav('home'); renderB2B(); }
  else if (r === 'account') { setNav('account'); renderAccount(); }
  else if (window.GBX && GBX.routes[r]) { setNav(GBX.nav[r] || 'home'); GBX.routes[r](parts.slice(1).map(decodeURIComponent)); }
  else { setNav('home'); renderHome(); }
  document.title = SHOP.name + ' · Siliguri · Since 1988';
}

// ---------- language ----------
function applyLang() {
  document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  $('#langBtn').textContent = lang === 'hi' ? 'English' : 'हिंदी';
  $('#q').placeholder = t('search');
  $('#bName').textContent = lang === 'hi' ? SHOP.name_hi : SHOP.name;
  $('#bTag').textContent = lang === 'hi' ? 'सिलीगुड़ी • 1988 से' : 'Siliguri • Since 1988';
  $('#etaPill').textContent = hoursState().open ? `⚡ ${SHOP.delivery.express_minutes} min*` : '🌙 ' + (lang === 'hi' ? 'कल सुबह' : 'Next slot');
  $$('[data-t]').forEach(el => el.textContent = t(el.dataset.t));
}
$('#langBtn').addEventListener('click', () => { lang = lang === 'hi' ? 'en' : 'hi'; store.set('lang', lang); applyLang(); route(); });

// ---------- WhatsApp ----------
function waLink(text) { return `https://wa.me/${encodeURIComponent(SHOP.whatsapp)}?text=${encodeURIComponent(text)}`; }
function openWA(text) {
  if (placeholder(SHOP.whatsapp)) { const d = $('#waDlg'); $('#waMsg').textContent = 'The shop WhatsApp number is not set yet. Copy this text and send it to the shop.'; $('#waText').value = text; d.showModal(); return; }
  const a = h('a', { href: waLink(text), target: '_blank', rel: 'noopener noreferrer' }); document.body.append(a); a.click(); a.remove();
}
$('#waCopy').addEventListener('click', () => copy($('#waText').value));
$('#waClose').addEventListener('click', () => $('#waDlg').close());
function copy(txt) { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Copied')).catch(() => toast('Could not copy. Long-press to copy.')); }
async function shareShop() {
  const url = location.origin + location.pathname.replace(/index\.html$/, '');
  const title = SHOP.short_name || SHOP.name;
  const text = lang === 'hi'
    ? `${SHOP.name_hi || SHOP.name}, सिलीगुड़ी (1988 से)। ऑनलाइन ऑर्डर करें:`
    : `${SHOP.name}, Siliguri (since ${SHOP.established}). Order groceries online:`;
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  copy(text + '\n' + url);
}

// ---------- sections ----------
function sec(title, link, ...kids) { return h('section', { class: 'sec' }, h('h2', null, h('span', null, title), link ? h('a', { href: link[1] }, link[0]) : null), ...kids); }
function activeFestive() {
  const n = ist(), md = String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
  return (SHOP.festive || []).find(f => f.from <= f.to ? md >= f.from && md <= f.to : md >= f.from || md <= f.to);
}
function comboTotal(c) { return c.items.reduce((s, [id, q]) => s + (P.get(id) ? P.get(id).price * q : 0), 0); }
function comboCard(c) {
  const ok = c.items.every(([id]) => P.get(id) && P.get(id).stock);
  return h('article', { class: 'combo fade-in' },
    h('span', { class: 'b' }, lang === 'hi' ? c.badge_hi : c.badge),
    h('div', { class: 'imgs' }, c.items.slice(0, 5).map(([id]) => P.get(id) ? h('img', { src: P.get(id).img, alt: '' }) : null)),
    h('h3', null, lang === 'hi' ? c.title_hi : c.title), h('p', null, c.desc),
    h('div', { class: 'ft' }, h('div', null, h('b', { class: 'green' }, rs(comboTotal(c))), h('div', { class: 'small muted' }, t('estTotal'))),
      h('button', { class: 'btn g', type: 'button', disabled: !ok, onclick: e => { c.items.forEach(([id, q]) => { if (P.get(id)) cart[id] = Math.min(MAXQ, (cart[id] || 0) + q); }); saveCart(); fly(e.currentTarget); toast('Pack added to cart'); route(); } }, t('addPack'))));
}
function heroEl() {
  const s = hoursState();
  return h('section', { class: 'hero', 'aria-label': 'Welcome' },
    h('picture', null, h('source', { srcset: 'img/photo/hero-720.webp 720w, img/photo/hero-1376.webp 1376w', sizes: '100vw', type: 'image/webp' }),
      h('img', { class: 'bg', src: 'img/photo/hero-720.webp', alt: 'Spices, dals, dry fruits and cooking oils at Ganesh Bhandar', fetchpriority: 'high' })),
    h('div', { class: 'shade' }),
    h('div', { class: 'pills' }, h('span', { class: 'pill o', 'data-hours': '' }), h('span', { class: 'pill s' }, `★ ${SHOP.google_rating} on Google (${SHOP.google_reviews} reviews)`), SHOP.gstin ? h('span', { class: 'pill c' }, '✓ GST verified') : null),
    h('span', { class: 'pill', style: null }, '🪔 ' + t('since')),
    h('h1', null, lang === 'hi' ? 'सिलीगुड़ी का भरोसेमंद थोक और खुदरा किराना, मसाले और ड्राई फ्रूट्स' : 'Wholesale & Retail Groceries, Pure Spices & Dry Fruits in Siliguri'),
    h('p', null, lang === 'hi' ? 'स्टेशन फीडर रोड, महानंदा पाड़ा (महाबीरस्थान) से 1988 से। घर बैठे ऑर्डर करें, डिलीवरी पर नकद या UPI।' : 'Serving Siliguri families, caterers, restaurants and trusts from Station Feeder Road, Mahananda Para since 1988. Order here, pay cash or UPI on delivery.'),
    h('div', { class: 'cta' }, h('a', { class: 'btn y', href: '#/c/' + CAT.categories[0].id }, lang === 'hi' ? 'अभी खरीदें' : 'Shop now'),
      h('button', { class: 'btn wa', type: 'button', onclick: () => openWA('Namaste Ganesh Bhandar! I would like to place a grocery order.') }, t('waOrder')),
      h('a', { class: 'btn w', href: '#/b2b' }, t('b2b'))),
    h('div', { class: 'qinfo' }, h('div', null, h('b', null, SHOP.hours.label.split(',')[0]), SHOP.hours.label.split(',')[1]), h('div', null, h('b', null, t('call')), SHOP.phone_display), h('div', null, h('b', null, 'Siliguri'), SHOP.address_short)));
}
function renderHome() {
  const fest = activeFestive();
  const best = list(p => p.tag === 'bestseller' || p.ref && /Staple|Pure/.test(p.tag)).slice(0, 12);
  const past = store.get('orders', []);
  const again = []; past.forEach(o => o.items.forEach(i => { if (P.get(i.id) && !again.includes(i.id)) again.push(i.id); }));
  const sections = [
    heroEl(),
    deferredInstall ? installCard() : null,
    window.GBX ? GBX.homeTop() : null,
    fest ? h('section', { class: 'sec' }, h('a', { class: 'festive fade-in', href: '#/c/' + fest.cats[0], style: null }, h('small', null, '🎉 ' + t('festive')), h('b', null, lang === 'hi' ? fest.title_hi : fest.title), h('p', null, lang === 'hi' ? fest.text_hi : fest.text))) : null,
    sec(t('shopByCat'), null, h('div', { class: 'cats' }, CAT.categories.map(c => h('a', { class: 'cat fade-in', href: '#/c/' + c.id },
      h('div', { class: 'ci' }, h('img', { src: c.icon, alt: '', loading: 'lazy', class: /\.webp$/.test(c.icon) ? 'photo' : '' })), h('span', null, cn(c)))))),
    again.length ? sec(t('buyAgain'), [t('orders'), '#/orders'], h('div', { class: 'strip' }, again.slice(0, 10).map(id => card(P.get(id))))) : null,
    sec(t('combos'), null, h('p', { class: 'small muted' }, t('combosSub')), h('div', { class: 'strip', style: null }, (CAT.combos || []).map(comboCard))),
    window.GBX ? GBX.homeMid() : null,
    sec(t('bestsellers'), [t('seeAll'), '#/c/staples'], h('div', { class: 'strip' }, best.map(card))),
    sec(t('offersT'), [t('seeAll'), '#/offers'], h('div', { class: 'strip' }, SHOP.coupons.map(offerCard))),
    ...CAT.categories.slice(0, 5).map(c => sec(cn(c), [t('seeAll'), '#/c/' + c.id], h('div', { class: 'strip' }, list(p => p.cat === c.id).slice(0, 10).map(card)))),
    deliverySec(),
    storySec(),
    sec(t('faq'), [t('seeAll'), '#/help'], faqList(4)),
    hoursSec(),
    footerEl()
  ];
  view(sections.filter(Boolean)); updateHours();
}
function offerCard(c) {
  return h('div', { class: 'offer fade-in' }, h('b', null, c.type === 'flat' ? `₹${c.value} OFF` : `${c.value}% OFF`), h('span', { class: 'small' }, lang === 'hi' ? c.desc_hi : c.desc), h('br'),
    h('button', { type: 'button', class: 'chip', onclick: () => { coupon = c.code; store.set('coupon', coupon); toast(`${c.code} will apply in your cart`); } }, h('code', null, c.code), ' · ' + t('apply')));
}
function deliverySec() {
  let sel = store.get('area', SHOP.delivery_areas[0].name);
  const info = h('div', { class: 'areainfo', 'aria-live': 'polite' });
  const show = () => { const a = SHOP.delivery_areas.find(x => x.name === sel) || SHOP.delivery_areas[0]; info.textContent = ''; info.append(h('b', null, `${a.name}: ${a.eta}`), h('br'), a.note); };
  const wrap = h('div', { class: 'areas', role: 'group', 'aria-label': t('tapArea') }, SHOP.delivery_areas.map(a => h('button', { type: 'button', class: 'area', 'aria-pressed': a.name === sel,
    onclick: e => { sel = a.name; store.set('area', sel); $$('.area', wrap).forEach(b => b.setAttribute('aria-pressed', b === e.currentTarget)); show(); } }, a.name)));
  show();
  return sec(t('delivery'), null, h('p', { class: 'small muted' }, t('deliverySub')),
    h('div', { class: 'steps3', style: null }, [['1', t('step1'), t('step1d')], ['2', t('step2'), t('step2d')], ['3', t('step3'), t('step3d')]].map(([n, a, b]) => h('div', null, h('em', null, n), h('b', null, a), b))),
    h('p', { class: 'small', style: null }, h('b', null, t('tapArea'))), wrap, info);
}
function storySec() {
  const yrs = ist().getFullYear() - SHOP.established;
  return h('section', { class: 'sec story' },
    h('div', null, h('h2', null, t('story')), h('h3', { class: 'small green' }, t('storyT')), h('p', { class: 'small', style: null }, t('storyP')), h('a', { class: 'btn o', href: '#/about' }, lang === 'hi' ? 'पूरी कहानी पढ़ें ›' : 'Read our story ›'),
      h('div', { class: 'yrs', style: null }, h('div', null, h('b', null, yrs + '+'), t('years')), h('div', null, h('b', null, P.size + '+'), t('skus')), h('div', null, h('b', null, '★ ' + SHOP.google_rating), t('rating')))),
    h('div', { class: 'storyimg' }, h('img', { src: 'img/photo/story-720.webp', alt: 'Dals, spices, oils and dry fruits on a wooden table', loading: 'lazy' }), h('span', null, 'EST. 1988 · SILIGURI')));
}
function faqList(n) { return h('div', null, SHOP.faqs.slice(0, n || 99).map(f => h('details', { class: 'faq' }, h('summary', null, f.q), h('p', null, f.a)))); }
function hoursSec() {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], today = ist().getDay();
  return h('section', { class: 'sec panel', id: 'hours' }, h('h2', null, t('hours')),
    h('p', { class: 'hours', 'data-hours': '' }),
    h('ul', { class: 'small', style: null }, days.map((d, i) => h('li', { class: i === today ? 'green' : '' }, `${d}${i === today ? ' (today)' : ''}: ${openDays().includes(i) ? clock(SHOP.hours.open) + ' – ' + clock(SHOP.hours.close) : 'Closed'}`))),
    h('p', { class: 'small', style: null }, SHOP.address),
    h('p', { class: 'small muted' }, `Mobile/WhatsApp ${SHOP.phone_display}${SHOP.alt_phone_display ? ' · Alt ' + SHOP.alt_phone_display : ''} · Landline ${SHOP.landline} · ${SHOP.email}`),
    h('div', { class: 'row', style: null }, h('a', { class: 'btn g', href: SHOP.maps_url, target: '_blank', rel: 'noopener noreferrer' }, t('mapsOpen')), h('button', { class: 'btn o', type: 'button', onclick: shareShop }, t('shareShop'))),
    h('div', { class: 'row', style: null }, h('a', { class: 'btn o', href: 'tel:+' + SHOP.phone }, t('call')), h('a', { class: 'btn o', href: '#/contact' }, lang === 'hi' ? 'नक्शा' : 'Map')));
}
function footerEl() {
  return h('footer', null, h('div', { class: 'wrap' },
    h('div', null, h('a', { href: 'privacy.html' }, t('privacy')), h('a', { href: 'terms.html' }, t('terms')), h('a', { href: 'refund.html' }, t('refund')), h('a', { href: 'credits.html' }, t('credits')), h('a', { href: '#/help' }, 'FAQ'), h('a', { href: '#/b2b' }, 'B2B')),
    h('p', null, `© ${ist().getFullYear()} ${SHOP.name}, Siliguri. Since ${SHOP.established}.`),
    SHOP.gstin ? h('p', null, `GSTIN: ${SHOP.gstin}${SHOP.gst_note ? ' (' + SHOP.gst_note + ')' : ''}`) : null,
    h('p', null, '📞 ', h('a', { href: 'tel:+' + SHOP.phone }, SHOP.phone_display), ' · ', h('a', { href: 'https://wa.me/' + SHOP.whatsapp, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'), ' · ', h('a', { href: '#/contact' }, lang === 'hi' ? 'संपर्क और नक्शा' : 'Contact & map')),
    h('p', null, h('a', { href: '#/about' }, lang === 'hi' ? 'हमारी विरासत: 1988 से' : 'Our heritage since 1988')),
    h('p', null, 'No card details are ever collected on this website. Payment is Cash or UPI on delivery.')));
}

// ---------- category / search ----------
let sortBy = 'f';
function sorted(arr) {
  const a = arr.slice();
  if (sortBy === 'lh') a.sort((x, y) => x.price - y.price); else if (sortBy === 'hl') a.sort((x, y) => y.price - x.price);
  else if (sortBy === 'd') a.sort((x, y) => (y.mrp - y.price) / y.mrp - (x.mrp - x.price) / x.mrp);
  else a.sort((x, y) => (y.tag === 'bestseller') - (x.tag === 'bestseller') || x.sort - y.sort);
  return a;
}
function sortSel(cb) { return h('select', { 'aria-label': 'Sort', onchange: e => { sortBy = e.target.value; cb(); } }, [['f', t('sortF')], ['lh', t('sortLH')], ['hl', t('sortHL')], ['d', t('sortD')]].map(([v, l]) => h('option', { value: v, selected: sortBy === v }, l))); }
function modeSeg(cb) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': 'Catalog mode' },
    h('button', { type: 'button', 'aria-pressed': !wholesale, onclick: () => { wholesale = false; cb(); } }, t('retail')),
    h('button', { type: 'button', 'aria-pressed': wholesale, onclick: () => { wholesale = true; cb(); } }, t('wholesale')));
}
function renderCat(id) {
  const c = CAT.categories.find(x => x.id === id) || CAT.categories[0];
  const rail = h('nav', { class: 'rail', 'aria-label': t('categories') }, CAT.categories.map(x => h('a', { href: '#/c/' + x.id, 'aria-current': x.id === c.id ? 'page' : null }, h('img', { src: x.icon, alt: '', loading: 'lazy', class: /\.webp$/.test(x.icon) ? 'photo' : '' }), cn(x))));
  const grid = h('div', { class: 'grid' }, sorted(list(p => p.cat === c.id)).map(card));
  view(h('div', { class: 'catlay' }, rail, h('div', null,
    h('div', { class: 'bar' }, h('h1', null, cn(c)), h('div', { class: 'row' }, modeSeg(() => renderCat(c.id)), sortSel(() => renderCat(c.id)))),
    wholesale ? h('p', { class: 'note' }, h('b', null, 'Wholesale mode: '), 'bulk reference rates and suggested MOQs are shown. Final bulk rates are confirmed on WhatsApp (daily mandi). ', h('a', { href: '#/b2b' }, t('b2b'))) : null,
    grid)));
  const a = $('.rail a[aria-current]'); if (a) a.scrollIntoView({ block: 'nearest' });
}
function renderSearch(q) {
  $('#q').value = q;
  const res = sorted(searchP(q));
  view(h('div', { class: 'bar', style: null }, h('h1', null, `${res.length} ${t('results')} “${clean(q, 40)}”`), sortSel(() => renderSearch(q))),
    res.length ? h('div', { class: 'grid' }, res.map(card)) : h('div', { class: 'empty' }, h('b', null, '🔍'), t('noResults'), h('div', { class: 'chips' }, ['atta', 'dal', 'ghee', 'masala', 'kaju', 'chai'].map(w => h('a', { class: 'chip', href: '#/s/' + w }, w)))));
}

// ---------- cart ----------
function slots() {
  const n = ist(), s = hoursState(), out = [], days = openDays();
  if (s.open) out.push({ id: 'express', l: '⚡ ' + t('express'), d: t('expressD', { m: SHOP.delivery.express_minutes }) });
  const openM = minsOf(SHOP.hours.open), closeM = minsOf(SHOP.hours.close);
  if (days.includes(n.getDay())) {
    let t0 = Math.ceil(Math.max(openM, n.getHours() * 60 + n.getMinutes() + 60) / 30) * 30;
    for (; t0 + 30 <= closeM && out.filter(x => String(x.id).startsWith('today')).length < 4; t0 += 120)
      out.push({ id: 'today-' + t0, l: lang === 'hi' ? 'आज' : 'Today', d: clockMins(t0) + ' – ' + clockMins(Math.min(t0 + 120, closeM)) });
  }
  let d = new Date(n); d.setDate(d.getDate() + 1); while (!days.includes(d.getDay())) d.setDate(d.getDate() + 1);
  const dl = d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  for (let t0 = openM; t0 < closeM; t0 += 180) {
    const end = Math.min(t0 + 180, closeM);
    if (end - t0 >= 60) out.push({ id: 'next-' + d.toISOString().slice(0, 10) + '-' + t0, l: dl, d: clockMins(t0) + ' – ' + clockMins(end) });
  }
  return out;
}
function closedNote() { const s = hoursState(); return lang === 'hi' ? `दुकान अभी बंद है। आपका ऑर्डर सेव हो जाएगा और ${s.nextDay} को ${clock(SHOP.hours.open)} पर खुलने के बाद पैक होगा।` : `The shop is closed right now. You can still order: it is saved and packed when we open (${s.nextDay}, ${clock(SHOP.hours.open)}).`; }
function slotLabel() { const s = slots().find(x => x.id === slot) || slots()[0]; slot = s.id; return `${s.l} ${s.d}`; }
function renderCart() {
  const tt = totals(), ids = Object.keys(cart).filter(id => P.get(id));
  if (!ids.length) return view(h('div', { class: 'empty fade-in' }, h('div', { style: null }, '🛒'), h('b', null, t('cartEmpty')), t('cartEmptyD') + rs(SHOP.delivery.free_above), h('br'), h('br'), h('a', { class: 'btn g', href: '#/' }, t('startShop'))),
    sec(t('combos'), null, h('div', { class: 'strip' }, (CAT.combos || []).map(comboCard))));
  const D = tt.rule, left = D.free_above - tt.item;
  const fbtIds = []; ids.forEach(id => ((CAT.pairs || {})[id] || []).forEach(x => { if (!cart[x] && !fbtIds.includes(x) && P.get(x)) fbtIds.push(x); }));
  if (fbtIds.length < 4) list(p => p.tag === 'bestseller' && !cart[p.id]).forEach(p => { if (fbtIds.length < 8 && !fbtIds.includes(p.id)) fbtIds.push(p.id); });
  const cIn = h('input', { class: 'inp', id: 'cpn', placeholder: t('couponPh'), maxlength: 15, value: coupon, autocapitalize: 'characters', 'aria-label': t('couponPh') });
  const sl = slots(); if (!sl.find(x => x.id === slot)) slot = sl[0].id;
  view(
    h('div', { class: 'panel fade-in' }, h('h2', null, `${t('cart')} · ${tt.n} ${tt.n > 1 ? t('items') : t('item')}`),
      left > 0 ? h('div', null, h('div', { class: 'small' }, '🚚 ' + t('addMoreFree', { x: rs(left) })), h('div', { class: 'prog' }, h('i', { style: null, 'data-w': Math.min(100, tt.item / D.free_above * 100) }))) : h('div', { class: 'save' }, '🎉 ' + t('freeUnlocked')),
      ids.map(id => { const p = P.get(id), q = cart[id]; return h('div', { class: 'line' }, pimg(p), h('div', { class: 'nm' }, pn(p), h('small', null, p.size + (p.stock ? '' : ' · Out of stock'))), stepper(p), h('b', { class: 'small' }, rs(unitFor(p, q) * q))); })),
    fbtIds.length ? sec(t('fbt'), null, h('div', { class: 'strip' }, fbtIds.slice(0, 8).map(id => card(P.get(id))))) : null,
    h('div', { class: 'panel' }, h('h2', null, t('slotT')), h('div', { class: 'slots', role: 'radiogroup', 'aria-label': t('slotT') }, sl.map(s => h('button', { type: 'button', class: 'slot', role: 'radio', 'aria-pressed': s.id === slot, 'aria-checked': s.id === slot,
      onclick: e => { slot = s.id; store.set('slot', slot); $$('.slot').forEach(b => { b.setAttribute('aria-pressed', b === e.currentTarget); b.setAttribute('aria-checked', b === e.currentTarget); }); } }, s.l, h('small', null, s.d)))),
      !hoursState().open ? h('p', { class: 'note' }, closedNote()) : null,
      h('p', { class: 'small muted', style: null }, '*Express ~' + D.express_minutes + ' min is for ' + D.express_areas.join(', ') + ' while the shop is open. Other areas: ' + SHOP.delivery_areas[4].eta + '.')),
    h('div', { class: 'panel' }, h('h2', null, t('offersT')),
      h('form', { class: 'row', onsubmit: e => { e.preventDefault(); const v = clean(cIn.value, 15).toUpperCase(); if (v && !SHOP.coupons.find(c => c.code === v)) { toast('This coupon is not valid'); return; } coupon = v; store.set('coupon', coupon); renderCart(); toast(v ? `${v} applied` : 'Coupon removed'); } }, cIn, h('button', { class: 'btn o', type: 'submit' }, t('apply'))),
      tt.cErr ? h('p', { class: 'err' }, tt.cErr) : null, h('div', { class: 'chips' }, SHOP.coupons.map(c => h('button', { type: 'button', class: 'chip', onclick: () => { coupon = c.code; store.set('coupon', coupon); renderCart(); } }, c.code)))),
    window.GBX ? GBX.cartTools(ids) : null,
    billEl(tt),
    h('a', { class: 'btn g full', href: '#/checkout', style: null, 'aria-disabled': tt.item < D.min_order, onclick: e => { if (tt.item < D.min_order) { e.preventDefault(); toast(`Minimum order is ${rs(D.min_order)}`); } } }, `${t('proceed')} · ${rs(tt.total)}`));
  $$('.prog i[data-w]').forEach(i => i.style.width = i.dataset.w + '%');
}
function billEl(tt) {
  return h('div', { class: 'panel bill' }, h('h2', null, t('bill')),
    h('div', null, h('span', null, t('itemTotal')), h('span', null, tt.mrp > tt.item ? h('s', { class: 'muted small' }, rs(tt.mrp)) : null, ' ', rs(tt.item))),
    h('div', null, h('span', null, t('deliveryFee')), h('span', { class: tt.fee ? '' : 'green' }, tt.fee ? rs(tt.fee) : (tt.item ? h('span', null, h('s', { class: 'muted small' }, rs(tt.rule.fee)), ' ' + t('free')) : rs(0)))),
    tt.kd ? h('div', { class: 'green' }, h('span', null, lang === 'hi' ? 'किट छूट' : 'Kit discount'), h('span', null, '−' + rs(tt.kd))) : null,
    tt.disc ? h('div', { class: 'green' }, h('span', null, `${t('couponOff')} (${coupon})`), h('span', null, '−' + rs(tt.disc))) : null,
    h('div', { class: 'tot' }, h('span', null, t('toPay')), h('span', null, rs(tt.total))),
    tt.save > 0 ? h('div', { class: 'save' }, `${t('saved')} ${rs(tt.save)} ${t('onThis')}`) : null);
}

// ---------- checkout ----------
function field(id, label, attrs) {
  return h('div', null, h('label', { class: 'f', for: id }, label), h(attrs && attrs.tag === 'textarea' ? 'textarea' : 'input', Object.assign({ id, class: 'inp' }, attrs, { tag: null })), h('div', { class: 'err', id: id + '-err', 'aria-live': 'polite' }));
}
const PHONE = /^[6-9]\d{9}$/, PIN = /^[1-9]\d{5}$/;
let placing = false;
async function renderCheckout() {
  const tt = totals();
  if (!tt.n) return go('#/cart');
  const a = store.get('addr', {});
  let saved = [];
  if (sb && user) { const { data } = await sb.from('addresses').select('*').order('is_default', { ascending: false }); saved = data || []; if (!profile) { const r = await sb.from('profiles').select('*').maybeSingle(); profile = r.data; } }
  const def = saved[0] || {};
  const pay = h('fieldset', { class: 'panel' }, h('legend', { class: 'sr' }, t('pay')), h('h2', null, t('pay')),
    payOpt('cod', t('cod'), t('codD'), true), payOpt('upi_on_delivery', t('upi'), t('upiD')), payBox(),
    h('label', { class: 'pay dis', 'aria-disabled': 'true' }, h('input', { type: 'radio', name: 'pay', value: 'online', disabled: true }), h('span', null, h('b', null, t('online')), h('span', null, t('onlineD')))));
  const form = h('form', { novalidate: true, onsubmit: e => { e.preventDefault(); placeOrder(form); } },
    h('div', { class: 'panel' }, h('h2', null, '📍 ' + (lang === 'hi' ? 'डिलीवरी का पता' : 'Delivery address')),
      saved.length ? h('div', { class: 'chips' }, saved.map(s => h('button', { type: 'button', class: 'chip', onclick: () => { $('#c-addr').value = s.line1; $('#c-lm').value = s.landmark; $('#c-pin').value = s.pincode; $('#c-area').value = s.area || ''; } }, s.label + ': ' + s.line1.slice(0, 24)))) : null,
      field('c-name', t('name'), { autocomplete: 'name', maxlength: 60, required: true, value: (profile && profile.full_name) || a.name || '' }),
      field('c-phone', t('phone'), { type: 'tel', inputmode: 'numeric', autocomplete: 'tel-national', maxlength: 10, pattern: '[6-9][0-9]{9}', required: true, value: (profile && profile.phone) || a.phone || '', placeholder: '98xxxxxxxx' }),
      field('c-addr', t('addr'), { autocomplete: 'street-address', maxlength: 160, required: true, value: def.line1 || a.line1 || '' }),
      h('div', null, h('label', { class: 'f', for: 'c-area' }, t('area')), h('select', { id: 'c-area', class: 'inp', onchange: e => { store.set('area', e.target.value); refreshBill(); } }, SHOP.delivery_areas.map(x => h('option', { selected: (def.area || a.area || store.get('area')) === x.name }, x.name)), h('option', null, 'Other (we will confirm)')), window.GBX && GBX.locBox ? GBX.locBox() : null),
      h('div', { class: 'row' }, h('div', { style: null }, field('c-lm', t('landmark'), { maxlength: 80, value: def.landmark || a.landmark || '' })), h('div', null, field('c-pin', t('pin'), { inputmode: 'numeric', maxlength: 6, required: true, value: def.pincode || a.pin || SHOP.pincode }))),
      field('c-notes', t('notes'), { tag: 'textarea', maxlength: 200, rows: 2, value: sessionStorage.getItem('gb_missing') ? 'Also need: ' + sessionStorage.getItem('gb_missing').slice(0, 180) : '', placeholder: lang === 'hi' ? 'जैसे: 500g पैक चाहिए, घंटी बजाएँ' : 'e.g. need 500g packs, ring the bell' }),
      !user ? h('label', { class: 'small', style: null }, h('input', { type: 'checkbox', id: 'c-save', checked: !!a.name }), ' ' + t('saveAddr')) : null),
    h('div', { class: 'panel small' }, '🕒 ' + t('slotT') + ': ', h('b', null, slotLabel()), ' · ', h('a', { href: '#/cart' }, lang === 'hi' ? 'बदलें' : 'Change')),
    pay, user && window.GBX ? GBX.pointsBox(tt) : null, h('div', { id: 'billWrap' }, billEl(tt)),
    !user ? h('p', { class: 'note' }, t('guestNote'), ' ', sb ? h('a', { href: '#/account' }, t('signIn') + (lang === 'hi' ? ' (वैकल्पिक)' : ' (optional)')) : null) : null,
    h('button', { class: 'btn g full', type: 'submit', id: 'placeBtn' }, t('place') + ' · ' + rs(tt.total)),
    h('p', { class: 'small muted', style: null }, 'By placing the order you agree to our ', h('a', { href: 'terms.html' }, 'terms'), ' and ', h('a', { href: 'refund.html' }, 'refund policy'), '. We never ask for card details.'));
  view(h('h1', { class: 'sec', style: null }, t('checkout')), form);
}
function refreshBill() {
  const w = $('#billWrap'); if (!w) return;
  const tt = totals(); w.textContent = ''; w.append(billEl(tt));
  const b = $('#placeBtn'); if (b && !b.disabled) b.textContent = t('place') + ' · ' + rs(tt.total);
  const u = $('#upiAppBtn'); if (u) u.href = upiLink(tt.total);
}
function upiLink(amt) {
  if (placeholder(SHOP.upi_id)) return '';
  const q = new URLSearchParams({ pa: SHOP.upi_id, pn: SHOP.pay_to || 'GANESH BHANDAR', cu: 'INR' });
  if (amt > 0) q.set('am', Number(amt).toFixed(2));
  q.set('tn', 'Ganesh Bhandar');
  return 'upi://pay?' + q.toString();
}
function payBox() {
  const payTo = SHOP.pay_to || 'GANESH BHANDAR';
  const hasQr = SHOP.upi_qr && !placeholder(SHOP.upi_qr);
  const vpa = placeholder(SHOP.upi_id) ? '' : SHOP.upi_id;
  const bankWrap = h('div', { id: 'bankBox', class: 'bankbox' });
  if (user && sb) loadBank(bankWrap);
  const box = h('div', { class: 'paybox', id: 'upiPayBox', hidden: true },
    h('p', { class: 'b' }, t('payTo') + ' ' + payTo),
    hasQr ? h('img', { class: 'upi-qr', src: SHOP.upi_qr, width: 220, height: 220, alt: 'UPI QR – ' + payTo, onerror: function () { this.hidden = true; } }) : null,
    vpa ? h('a', { class: 'btn g full', id: 'upiAppBtn', href: upiLink(totals().total) }, t('payApp')) : null,
    vpa ? h('p', { class: 'sm mut' }, 'UPI: ', h('b', null, vpa), ' ', h('button', { type: 'button', class: 'btn sm o', onclick: ev => { ev.preventDefault(); copy(vpa); } }, lang === 'hi' ? 'कॉपी' : 'Copy')) : null,
    bankWrap,
    field('c-utr', t('utr'), { maxlength: 22, autocapitalize: 'characters', placeholder: 'e.g. 123456789012' }),
    h('p', { class: 'sm mut' }, t('utrH')));
  queueMicrotask(() => {
    $$('input[name=pay]').forEach(r => r.addEventListener('change', () => { box.hidden = r.form.pay.value !== 'upi_on_delivery'; }));
  });
  return box;
}
async function loadBank(el) {
  try {
    const { data, error } = await sb.rpc('shop_bank');
    if (error || !data || !data.account_no) return;
    const row = (k, v) => v ? h('p', { class: 'bankline' }, h('span', null, k), h('b', null, v), h('button', { type: 'button', class: 'btn sm o', onclick: ev => { ev.preventDefault(); copy(v); } }, lang === 'hi' ? 'कॉपी' : 'Copy')) : null;
    el.append(h('p', { class: 'sm b' }, t('bankTransfer')), row(t('payTo'), data.pay_to || data.account_name), row(t('bankName'), data.bank_name), row(t('acNo'), data.account_no), row('IFSC', data.ifsc));
  } catch (e) {}
}
function payOpt(v, l, d, checked) { return h('label', { class: 'pay' }, h('input', { type: 'radio', name: 'pay', value: v, checked: !!checked }), h('span', null, h('b', null, l), h('span', null, d))); }
function err(id, msg) { const e = $('#' + id + '-err'); if (e) e.textContent = msg || ''; const i = $('#' + id); if (i) i.setAttribute('aria-invalid', msg ? 'true' : 'false'); return !msg; }

function normPhone(v) { let ph = String(v || '').replace(/\D/g, ''); if (ph.length === 12 && ph.startsWith('91')) ph = ph.slice(2); return ph; }
function pendingList() { return store.get('orders', []).filter(o => o && o.no && !o.live); }
function contactFor(o) {
  const a = store.get('addr', {}) || {}, ad = o.address || {};
  return {
    name: o.name || a.name || '',
    phone: normPhone(o.phone || a.phone || store.get('lastPhone', '')),
    line1: ad.line1 || a.line1 || '',
    landmark: ad.landmark || a.landmark || '',
    pin: String(ad.pincode || ad.pin || a.pin || '').replace(/\D/g, ''),
    area: ad.area || a.area || store.get('area') || '',
    notes: o.notes || '',
    payment: o.payment || 'cod',
    payment_ref: o.payment_ref || '',
    slot: o.slot || 'Express',
    coupon: o.coupon || ''
  };
}
function contactReady(c) { return (c.name || '').length >= 2 && PHONE.test(c.phone) && (c.line1 || '').length >= 5 && PIN.test(c.pin); }
function saveLocalOrder(order) {
  const orders = store.get('orders', []);
  const i = orders.findIndex(x => x.no === order.no || (order.prevNo && x.no === order.prevNo));
  if (i >= 0) orders[i] = Object.assign({}, orders[i], order);
  else orders.unshift(order);
  store.set('orders', orders.slice(0, 30));
}
async function rpcPlace(items, c, clientNo) {
  const { data, error } = await sb.rpc('place_order', {
    p_items: items, p_coupon: c.coupon || '', p_slot: c.slot || 'Express', p_payment: c.payment || 'cod',
    p_name: c.name, p_phone: c.phone, p_address: { line1: c.line1, landmark: c.landmark, pincode: c.pin, area: c.area },
    p_notes: c.notes || '', p_points: 0, p_payment_ref: c.payment_ref || '', p_kits: [], p_client_order_no: clientNo || ''
  });
  if (error) throw new Error(error.message);
  return data;
}
async function syncOnePending(o, c) {
  const items = (o.items || []).map(i => ({ id: i.id, qty: i.qty })).filter(i => i.id && i.qty > 0);
  if (!items.length || !sb) return null;
  const data = await rpcPlace(items, c, o.no);
  const next = {
    no: data.order_no, at: data.created_at || o.at,
    items: (data.items || o.items).map(i => ({ id: i.id, qty: i.qty, price: Number(i.price), name: i.name })),
    total: Number(data.total), live: true, payment: data.payment || c.payment, slot: data.slot || c.slot,
    name: data.name || c.name, phone: data.phone || c.phone, address: data.address || { line1: c.line1, landmark: c.landmark, pincode: c.pin, area: c.area },
    notes: data.notes || c.notes, coupon: data.coupon || c.coupon, prevNo: o.no !== data.order_no ? o.no : undefined
  };
  saveLocalOrder(next);
  if (next.phone) store.set('lastPhone', next.phone);
  return next;
}
async function syncPendingOrders() {
  if (!sb || syncPendingOrders.busy) return;
  const list = pendingList();
  if (!list.length) return;
  syncPendingOrders.busy = true;
  let sent = 0;
  try {
    for (const o of list) {
      const c = contactFor(o);
      if (!contactReady(c)) continue;
      try { await syncOnePending(o, c); sent++; } catch (e) { console.warn('sync pending', o.no, e.message); }
    }
  } finally { syncPendingOrders.busy = false; }
  if (sent) { toast(lang === 'hi' ? (sent + ' ऑर्डर दुकान तक भेज दिया गया।') : (sent + (sent === 1 ? ' order sent to the shop.' : ' orders sent to the shop.'))); if (location.hash.startsWith('#/')) route(); }
}
function pendingSyncEl() {
  const o = pendingList()[0];
  if (!o) return null;
  const c = contactFor(o);
  if (contactReady(c) && syncPendingOrders.busy) return h('div', { class: 'note' }, lang === 'hi' ? 'ऑर्डर दुकान तक भेजा जा रहा है…' : 'Sending your order to the shop…');
  if (contactReady(c)) return h('div', { class: 'note' }, lang === 'hi' ? `ऑर्डर ${o.no} अभी दुकान तक नहीं गया। कनेक्शन आने पर हम फिर कोशिश करेंगे।` : `Order ${o.no} is still on this phone. We will send it to the shop when we can.`);
  return h('form', { class: 'panel', style: 'border:2px solid #b45309', novalidate: true, onsubmit: e => { e.preventDefault(); sendPendingFromForm(o); } },
    h('h2', null, t('pendingSend')),
    h('p', { class: 'small' }, t('pendingNote') + ' · ' + o.no + ' · ' + rs(o.total)),
    field('pnd-name', t('name'), { maxlength: 60, required: true, value: c.name }),
    field('pnd-phone', t('phone'), { type: 'tel', inputmode: 'numeric', maxlength: 10, required: true, value: c.phone }),
    field('pnd-addr', t('addr'), { maxlength: 160, required: true, value: c.line1 }),
    h('div', { class: 'row' }, field('pnd-lm', t('landmark'), { maxlength: 80, value: c.landmark }), field('pnd-pin', t('pin'), { inputmode: 'numeric', maxlength: 6, required: true, value: c.pin || SHOP.pincode })),
    h('label', { class: 'f', for: 'pnd-area' }, t('area')),
    h('select', { id: 'pnd-area', class: 'inp' }, (SHOP.delivery_areas || []).map(x => h('option', { selected: c.area === x.name }, x.name))),
    h('button', { class: 'btn g full', type: 'submit', id: 'pndBtn' }, t('pendingSend')));
}
async function sendPendingFromForm(o) {
  const c = {
    name: clean($('#pnd-name').value, 60), phone: normPhone($('#pnd-phone').value), line1: clean($('#pnd-addr').value, 160),
    landmark: clean($('#pnd-lm').value, 80), pin: $('#pnd-pin').value.replace(/\D/g, ''), area: clean($('#pnd-area').value, 40),
    notes: o.notes || '', payment: o.payment || 'cod', payment_ref: o.payment_ref || '', slot: o.slot || 'Express', coupon: o.coupon || ''
  };
  if (!contactReady(c)) { toast(lang === 'hi' ? 'कृपया नाम, 10 अंकों का मोबाइल, पता और पिन भरें।' : 'Please enter your name, 10-digit mobile, address and PIN.'); return; }
  const btn = $('#pndBtn'); if (btn) { btn.disabled = true; btn.textContent = '…'; }
  try {
    store.set('addr', { name: c.name, phone: c.phone, line1: c.line1, landmark: c.landmark, pin: c.pin, area: c.area });
    const next = await syncOnePending(o, c);
    toast(lang === 'hi' ? 'ऑर्डर दुकान तक पहुँच गया।' : 'Order sent to the shop.');
    go('#/track/' + encodeURIComponent(next.no));
  } catch (e) {
    toast(e.message || 'Could not send. Try WhatsApp or try again.');
    if (btn) { btn.disabled = false; btn.textContent = t('pendingSend'); }
  }
}
async function fetchTracked(no, phone) {
  if (!sb || !no || !phone) return null;
  const { data, error } = await sb.rpc('track_order', { p_order_no: no, p_phone: phone });
  if (error || !data) return null;
  return data;
}
function findOrderBox() {
  const known = store.get('lastPhone', '') || (store.get('addr', {}) || {}).phone || '';
  return h('form', { class: 'panel', novalidate: true, onsubmit: e => { e.preventDefault(); lookupOrder(); } },
    h('h2', null, t('findOrder')),
    h('p', { class: 'small muted' }, t('findOrderD')),
    field('tr-no', lang === 'hi' ? 'ऑर्डर नंबर' : 'Order number', { maxlength: 16, placeholder: 'GB261201-XXXXX', value: '', autocapitalize: 'characters' }),
    field('tr-ph', t('phone'), { type: 'tel', inputmode: 'numeric', maxlength: 10, value: known }),
    h('button', { class: 'btn o full', type: 'submit' }, t('findOrderGo')));
}
async function lookupOrder() {
  const no = clean($('#tr-no').value, 16).toUpperCase(), phone = normPhone($('#tr-ph').value);
  if (!/^GB[0-9]{6}-[A-Z0-9]{5}$/.test(no) || !PHONE.test(phone)) { toast(lang === 'hi' ? 'सही ऑर्डर नंबर और 10 अंकों का मोबाइल लिखें।' : 'Enter a valid order number and 10-digit mobile.'); return; }
  try {
    const live = await fetchTracked(no, phone);
    if (!live) { toast(lang === 'hi' ? 'ऑर्डर नहीं मिला। नंबर और मोबाइल जाँचें।' : 'Order not found. Check the number and mobile.'); return; }
    store.set('lastPhone', phone);
    saveLocalOrder({ no: live.order_no, at: live.created_at, items: (live.items || []).map(i => ({ id: i.id, qty: i.qty, price: Number(i.price), name: i.name })), total: Number(live.total), live: true, payment: live.payment, slot: live.slot, name: live.name, phone: live.phone, address: live.address, notes: live.notes, status: live.status });
    go('#/track/' + encodeURIComponent(live.order_no));
  } catch (e) { toast(e.message || 'Could not look up this order.'); }
}

async function placeOrder(form) {
  if (placing) return;
  const last = store.get('lastOrderAt', 0);
  if (Date.now() - last < 20000) { toast('Please wait a few seconds before placing another order.'); return; }
  const name = clean($('#c-name').value, 60), phone = $('#c-phone').value.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''), line1 = clean($('#c-addr').value, 160),
    lm = clean($('#c-lm').value, 80), pin = $('#c-pin').value.replace(/\D/g, ''), notes = clean($('#c-notes').value, 200), area = clean($('#c-area').value, 40);
  const payment = (form.querySelector('input[name=pay]:checked') || {}).value || 'cod';
  let ok = err('c-name', name.length < 2 ? 'Please enter your name' : '');
  ok = err('c-phone', PHONE.test(phone) ? '' : 'Enter a valid 10-digit mobile number') && ok;
  ok = err('c-addr', line1.length < 5 ? 'Please enter your full address' : '') && ok;
  ok = err('c-pin', PIN.test(pin) ? '' : 'Enter a valid 6-digit PIN code') && ok;
  if (!ok) { const f = form.querySelector('[aria-invalid=true]'); if (f) f.focus(); return; }
  if (!['cod', 'upi_on_delivery'].includes(payment)) return;
  store.set('area', area);
  const tt = totals(), sLabel = slotLabel();
  if (tt.item < tt.rule.min_order) { toast(`Minimum order for ${area || 'your area'} is ${rs(tt.rule.min_order)}`); return; }
  const pref = payment === 'upi_on_delivery' ? (($('#c-utr') && $('#c-utr').value) || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase() : '';
  if (pref && (pref.length < 6 || pref.length > 22)) { err('c-utr', 'Enter a valid UTR (6–22 letters or digits), or leave it blank'); $('#c-utr').focus(); return; }
  if ($('#c-save') && $('#c-save').checked) store.set('addr', { name, phone, line1, landmark: lm, pin, area }); else if ($('#c-save')) store.del('addr');
  placing = true; const btn = $('#placeBtn'); btn.disabled = true; btn.textContent = '…';
  const items = Object.entries(cart).filter(([id]) => P.get(id)).map(([id, qty]) => ({ id, qty }));
  let order;
  const addr = { line1, landmark: lm, pincode: pin, area };
  const localItems = items.map(i => ({ id: i.id, qty: i.qty, price: P.get(i.id).price, name: P.get(i.id).name }));
  try {
    if (sb) {
      const { data, error } = await sb.rpc('place_order', { p_items: items, p_coupon: coupon || '', p_slot: sLabel, p_payment: payment, p_name: name, p_phone: phone, p_address: addr, p_notes: notes, p_points: (user && window.GBX) ? GBX.pointsToUse() : 0, p_payment_ref: pref, p_kits: window.GBX && GBX.kitIds ? GBX.kitIds(cart) : [] });
      if (error) throw new Error(error.message);
      order = { no: data.order_no, at: data.created_at, items: data.items.map(i => ({ id: i.id, qty: i.qty, price: Number(i.price), name: i.name })), total: Number(data.total), live: true, payment, slot: sLabel, name, phone, address: data.address || addr, notes, payment_ref: pref, coupon: coupon || '' };
    } else {
      const no = 'GB' + ist().toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 7).toUpperCase();
      order = { no, at: new Date().toISOString(), items: localItems, total: tt.total, live: false, payment, slot: sLabel, payment_ref: pref, name, phone, address: addr, notes, coupon: coupon || '' };
    }
  } catch (e) {
    placing = false; btn.disabled = false; btn.textContent = t('place');
    const msgFail = [`🛒 *New order (not yet on the shop system)* · ${SHOP.name}`, '',
      ...localItems.map((i, n) => `${n + 1}. ${i.name} (${P.get(i.id) ? P.get(i.id).size : ''}) x ${i.qty} = ${rs(i.price * i.qty)}`), '',
      `*To pay: ${rs(tt.total)}*`, `Name: ${name}`, `Phone: ${phone}`, `Address: ${line1}${lm ? ', ' + lm : ''}, ${area}, ${pin}`].join('\n');
    toast(e.message || 'Could not place order. You can still send it on WhatsApp.');
    const send = confirm((e.message || 'Could not reach the shop.') + '\n\nSend this order on WhatsApp instead?');
    if (send) openWA(msgFail);
    return;
  }
  const msg = [`🛒 *New order ${order.no}* · ${SHOP.name}`, '',
    ...order.items.map((i, n) => `${n + 1}. ${i.name} (${P.get(i.id) ? P.get(i.id).size : ''}) x ${i.qty} = ${rs(i.price * i.qty)}`), '',
    `Item total: ${rs(tt.item)}`, `Delivery: ${tt.fee ? rs(tt.fee) : 'FREE'}`, tt.disc ? `Coupon ${coupon}: -${rs(tt.disc)}` : null, `*To pay: ${rs(order.total)}*`,
    `Payment: ${payment === 'cod' ? 'Cash on Delivery' : 'UPI'}`, pref ? `UTR / UPI ref: ${pref}` : (payment === 'upi_on_delivery' ? 'UTR: (will pay at the door or send later)' : null), `Slot: ${sLabel}`, '',
    `Name: ${name}`, `Phone: ${phone}`, `Address: ${line1}${lm ? ', ' + lm : ''}, ${area}, ${pin}`, notes ? `Note: ${notes}` : null].filter(x => x != null).join('\n');
  const orders = store.get('orders', []); orders.unshift(order); store.set('orders', orders.slice(0, 30));
  store.set('lastOrderAt', Date.now());
  cart = {}; coupon = ''; store.set('coupon', ''); if (window.GBX && GBX.clearKits) GBX.clearKits(); saveCart(); placing = false;
  store.set('lastPhone', phone);
  if (!order.live) {
    toast(lang === 'hi' ? 'ऑर्डर इस फ़ोन पर सेव है। दुकान तक भेजने के लिए व्हाट्सऐप का इस्तेमाल करें।' : 'Saved on this phone. Send it to the shop on WhatsApp, or we will retry when the connection is back.');
    openWA(msg);
  } else toast(lang === 'hi' ? 'ऑर्डर लग गया! दुकान अब इसे देख सकती है।' : 'Order placed! The shop can see it now.');
  sessionStorage.setItem('gb_lastmsg', msg);
  go('#/track/' + encodeURIComponent(order.no));
}

// ---------- tracking ----------
const STEPS = ['placed', 'confirmed', 'packed', 'out_for_delivery', 'delivered'];
const STMAP = { placed: 0, confirmed: 1, packed: 2, out_for_delivery: 3, delivered: 4, cancelled: -1 };
let trackTimer;
async function renderTrack(no) {
  clearInterval(trackTimer);
  let o = store.get('orders', []).find(x => x.no === no || x.prevNo === no), live = null;
  const phone = normPhone((o && o.phone) || store.get('lastPhone', '') || (store.get('addr', {}) || {}).phone || '');
  if (sb && no) {
    if (user) {
      const { data } = await sb.from('orders').select('*').eq('order_no', no).maybeSingle();
      if (data) live = data;
    }
    if (!live && phone) live = await fetchTracked(no, phone);
  }
  if (live) {
    o = {
      no: live.order_no, at: live.created_at, items: (live.items || []).map(i => ({ id: i.id, qty: i.qty, price: Number(i.price), name: i.name })),
      total: Number(live.total), live: true, payment: live.payment, slot: live.slot, name: live.name, phone: live.phone,
      address: live.address, notes: live.notes, status: live.status
    };
    saveLocalOrder(o);
    if (live.phone) store.set('lastPhone', live.phone);
  }
  if (!o && !live) {
    return view(h('div', { class: 'empty' }, h('b', null, 'Order not found'), h('p', { class: 'small muted' }, t('findOrderD')), findOrderBox(), h('a', { href: '#/orders' }, t('orders'))));
  }
  let cur, times = {};
  if (live) {
    cur = STMAP.hasOwnProperty(live.status) ? STMAP[live.status] : 0;
    (live.status_log || []).forEach(x => times[x.s] = x.at);
  } else {
    cur = 0;
  }
  const labels = { placed: t('orderPlaced'), confirmed: t('confirmed'), packed: t('packed'), out_for_delivery: t('ofd'), delivered: t('delivered') };
  const at = new Date((live && live.created_at) || o.at);
  const eta = new Date(at.getTime() + SHOP.delivery.express_minutes * 60000);
  const items = live ? live.items.map(i => ({ id: i.id, qty: i.qty, price: Number(i.price), name: i.name })) : o.items;
  const canCancel = live && live.status === 'placed';
  view(
    h('div', { class: 'panel fade-in' },
      h('div', { class: 'bar' }, h('h1', null, `${t('track')} · ${no}`), live && cur >= 0 && cur < 4 ? h('span', { class: 'live' }, 'LIVE') : null),
      h('p', { class: 'small muted' }, live ? t('liveStatus') : t('estStatus')),
      cur === -1 ? h('p', { class: 'note' }, '❌ ' + t('cancelled')) : h('div', null,
        h('div', { class: 'map', 'aria-hidden': 'true' }, mapSvg(cur)),
        live && cur >= 0 && cur < 4 ? h('p', null, h('b', null, (lang === 'hi' ? 'अनुमानित पहुँच: ' : 'Estimated arrival: ') + eta.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST*')) : null,
        h('ol', { class: 'timeline', style: null }, STEPS.map((step, i) => h('li', { class: i < cur || cur === 4 ? 'done' : i === cur ? 'now' : '' }, h('i'), h('b', null, labels[step]),
          h('small', null, times[step] ? new Date(times[step]).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST' : i === 0 ? at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST' : ''))))),
    ),
    h('div', { class: 'panel' }, h('h2', null, `${items.length} ${t('items')} · ${rs(live ? live.total : o.total)}`), items.map(i => h('div', { class: 'small' }, `${i.name} × ${i.qty}`)),
      live && live.rider && cur > 0 && cur < 4 ? h('p', { class: 'small' }, '🛵 ' + (lang === 'hi' ? 'डिलीवरी: ' : 'Delivery by ') + live.rider) : null,
      h('div', { class: 'row', style: null }, h('button', { class: 'btn o', type: 'button', onclick: () => reorder(items) }, '↻ ' + t('reorder')),
        window.GBX ? GBX.shareStatusBtn(no, cur, labels, STEPS, live ? live.total : o.total) : null,
        h('button', { class: 'btn wa', type: 'button', onclick: () => openWA(sessionStorage.getItem('gb_lastmsg') || `Hi, about my order ${no}`) }, 'WhatsApp'),
        canCancel ? h('button', { class: 'btn o', type: 'button', onclick: async () => { const { error } = await sb.rpc('cancel_order', { p_order_no: no, p_phone: phone || live.phone || '' }); toast(error ? error.message : (lang === 'hi' ? 'ऑर्डर रद्द हो गया' : 'Order cancelled')); renderTrack(no); } }, t('cancel')) : null)),
    live && live.status === 'delivered' ? (window.GBX && GBX.rateOrder ? GBX.rateOrder(live) : null) : null,
    live && live.status === 'delivered' && user ? rateBox(items) : null,
    h('p', { class: 'small muted' }, '*Estimate. Delivery times depend on your area and traffic; the shop confirms on WhatsApp.'));
  if (live && cur >= 0 && cur < 4) trackTimer = setInterval(() => { if (location.hash.startsWith('#/track/')) renderTrack(no); else clearInterval(trackTimer); }, 20000);
}
function mapSvg(cur) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 360 170'); svg.setAttribute('preserveAspectRatio', 'none');
  const mk = (tag, at) => { const e = document.createElementNS(ns, tag); for (const k in at) e.setAttribute(k, at[k]); svg.append(e); return e; };
  for (let i = 0; i < 8; i++) mk('rect', { x: 10 + i * 46, y: 10 + (i % 3) * 18, width: 36, height: 26, rx: 4, fill: '#00000010' });
  mk('path', { d: 'M30 140 C 90 120, 120 60, 200 70 S 300 40, 330 30', stroke: '#16653455', 'stroke-width': 8, fill: 'none', 'stroke-linecap': 'round' });
  mk('path', { d: 'M30 140 C 90 120, 120 60, 200 70 S 300 40, 330 30', stroke: '#166534', 'stroke-width': 3, fill: 'none', 'stroke-dasharray': '6 6' });
  mk('circle', { cx: 30, cy: 140, r: 9, fill: '#f59e0b' }); mk('circle', { cx: 330, cy: 30, r: 9, fill: '#166534' });
  const tx = (x, y, s) => { const e = mk('text', { x, y, 'font-size': 11, 'font-weight': 700, fill: 'currentColor' }); e.textContent = s; };
  tx(16, 162, 'Shop'); tx(300, 54, 'You');
  if (cur === 3) { const g = mk('text', { 'font-size': 20, class: 'rider' }); g.textContent = '🛵'; }
  return svg;
}
function rateBox(items) {
  return h('div', { class: 'panel' }, h('h2', null, '⭐ ' + t('rateIt')), items.map(i => h('div', { class: 'line' }, h('div', { class: 'nm' }, i.name),
    h('div', { class: 'rate', role: 'group', 'aria-label': 'Rate ' + i.name }, [1, 2, 3, 4, 5].map(n => h('button', { type: 'button', 'aria-label': n + ' stars', onclick: async e => {
      const { error } = await sb.rpc('submit_review', { p_sku: i.id, p_stars: n }); if (error) return toast(error.message);
      $$('button', e.currentTarget.parentNode).forEach((b, k) => b.classList.toggle('on', k < n)); toast('Thanks for rating!'); } }, '★'))))));
}
function reorder(items) { let n = 0; items.forEach(i => { const p = P.get(i.id); if (p && p.stock) { cart[i.id] = Math.min(MAXQ, (cart[i.id] || 0) + i.qty); n++; } }); saveCart(); toast(n ? 'Added to cart' : 'These items are not available right now'); go('#/cart'); }

// ---------- orders ----------
async function renderOrders() {
  let orders = store.get('orders', []);
  if (sb && user) {
    const { data } = await sb.from('orders').select('order_no,created_at,items,total,status,phone,name').order('created_at', { ascending: false }).limit(50);
    if (data) {
      const live = data.map(o => ({ no: o.order_no, at: o.created_at, items: o.items.map(i => ({ id: i.id, qty: i.qty, price: Number(i.price), name: i.name })), total: Number(o.total), status: o.status, live: true, phone: o.phone, name: o.name }));
      const extra = orders.filter(o => !live.some(x => x.no === o.no));
      orders = live.concat(extra);
    }
  }
  const body = [];
  body.push(findOrderBox());
  if (!orders.length) body.push(h('div', { class: 'empty' }, h('div', null, '🧾'), h('b', null, t('noOrders')), t('noOrdersD'), h('br'), h('br'), h('a', { class: 'btn g', href: '#/' }, t('startShop'))));
  else body.push(h('h1', { class: 'sec' }, t('orders')), ...orders.map(o => h('div', { class: 'panel fade-in' },
    h('div', { class: 'bar' }, h('b', null, o.no), h('span', { class: 'small muted' }, new Date(o.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) + ' IST')),
    h('div', { class: 'small' }, o.items.map(i => `${i.name} × ${i.qty}`).join(', ')),
    h('div', { class: 'bar', style: null }, h('b', null, rs(o.total) + (o.status ? ' · ' + o.status.replace(/_/g, ' ') : (o.live ? '' : (lang === 'hi' ? ' · दुकान तक नहीं गया' : ' · not yet at the shop')))),
      h('div', { class: 'row' }, h('a', { class: 'btn o', href: '#/track/' + encodeURIComponent(o.no) }, t('track')), h('button', { class: 'btn g', type: 'button', onclick: () => reorder(o.items) }, '↻ ' + t('reorder')))))));
  view(...body);
}
function renderOffers() { view(h('h1', { class: 'sec' }, t('offersT')), activeFestive() ? h('div', { class: 'festive' }, h('b', null, activeFestive().title), h('p', null, activeFestive().text)) : null, h('div', { class: 'grid', style: null }, SHOP.coupons.map(offerCard)), sec(t('combos'), null, h('div', { class: 'strip' }, (CAT.combos || []).map(comboCard)))); }
function renderHelp() { view(h('h1', { class: 'sec' }, t('faq')), faqList(), hoursSec(), footerEl()); updateHours(); }
function renderB2B() {
  const cats = ['Caterer / Event Planner', 'Restaurant / Cafe / Kitchen', 'Charitable Trust / Institution', 'Hostel / School / Office', 'Retailer / Kirana Store'];
  const f = h('form', { class: 'panel', novalidate: true, onsubmit: e => {
    e.preventDefault();
    const org = clean($('#b-org').value, 80), ph = $('#b-ph').value.replace(/\D/g, '').slice(-10), req = clean($('#b-req').value, 600), cat = clean($('#b-cat').value, 40);
    let ok = err('b-org', org.length < 2 ? 'Required' : ''); ok = err('b-ph', PHONE.test(ph) ? '' : 'Enter a valid 10-digit mobile') && ok; ok = err('b-req', req.length < 5 ? 'Please describe what you need' : '') && ok;
    if (!ok) return;
    openWA(`🏢 *B2B Wholesale Inquiry* · ${SHOP.name}\n\nOrganization: ${org}\nCategory: ${cat}\nContact: ${ph}\n\nRequirement:\n${req}\n\nPlease share an itemized Bill of Supply quotation.`);
  } },
    h('h2', null, t('b2bT')), h('p', { class: 'small muted' }, t('b2bP')),
    field('b-org', t('org') + ' *', { maxlength: 80, required: true }),
    h('label', { class: 'f', for: 'b-cat' }, t('buyer')), h('select', { id: 'b-cat', class: 'inp' }, cats.map(c => h('option', null, c))),
    field('b-ph', t('phone') + ' *', { type: 'tel', inputmode: 'numeric', maxlength: 13, required: true }),
    field('b-req', t('req') + ' *', { tag: 'textarea', rows: 4, maxlength: 600, placeholder: 'e.g. 20 L mustard oil, 25 kg moong dal, 5 kg ghee tin, monthly' }),
    h('button', { class: 'btn wa full', type: 'submit' }, t('sendB2b')),
    h('ul', { class: 'small muted', style: null }, h('li', null, 'Itemized B2B quotations within 24 hours'), SHOP.gstin ? h('li', null, `GST registered: ${SHOP.gstin}`) : null, h('li', null, 'Commercial 5 kg ghee tins, 5 L oil jars, 25–50 kg dal & atta sacks, whole & ground spices')));
  view(f);
}

// ---------- account ----------
async function renderAccount() {
  if (!sb) return view(h('div', { class: 'panel' }, h('h1', null, t('account')), h('p', { class: 'note' }, t('noBackend')), h('a', { class: 'btn g', href: '#/orders' }, t('orders'))), footerEl());
  if (!user) {
    let mode = 'in';
    const box = h('div');
    const draw = () => {
      box.textContent = '';
      const f = h('form', { class: 'panel', novalidate: true, onsubmit: e => { e.preventDefault(); auth(mode); } },
        h('div', { class: 'seg', role: 'group' }, h('button', { type: 'button', 'aria-pressed': mode === 'in', onclick: () => { mode = 'in'; draw(); } }, t('signIn')), h('button', { type: 'button', 'aria-pressed': mode === 'up', onclick: () => { mode = 'up'; draw(); } }, t('register'))),
        h('p', { class: 'small muted', style: null }, t('accNote')),
        mode === 'up' ? field('a-name', t('name'), { maxlength: 60, autocomplete: 'name' }) : null,
        mode === 'up' ? field('a-phone', t('phone'), { type: 'tel', inputmode: 'numeric', maxlength: 10, autocomplete: 'tel-national' }) : null,
        field('a-email', t('email'), { type: 'email', maxlength: 120, autocomplete: 'email' }),
        field('a-pass', t('password'), { type: 'password', minlength: 8, maxlength: 72, autocomplete: mode === 'up' ? 'new-password' : 'current-password' }),
        h('button', { class: 'btn g full', type: 'submit', id: 'authBtn' }, mode === 'up' ? t('register') : t('signIn')),
        mode === 'in' ? h('button', { class: 'btn o full', type: 'button', style: null, onclick: async () => { const em = clean($('#a-email').value, 120); if (!/^\S+@\S+\.\S+$/.test(em)) return err('a-email', 'Enter your email first'); const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname + '#/account' }); toast(error ? error.message : 'Password reset link sent to your email'); } }, 'Forgot password?') : null);
      box.append(f);
    };
    draw();
    return view(h('h1', { class: 'sec' }, t('account')), box);
  }
  if (!profile) { const r = await sb.from('profiles').select('*').maybeSingle(); profile = r.data; }
  const { data: addrs } = await sb.from('addresses').select('*').order('created_at');
  const af = h('form', { class: 'panel', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    const line1 = clean($('#n-l1').value, 160), pin = $('#n-pin').value.replace(/\D/g, ''), label = clean($('#n-lb').value, 20) || 'Home';
    if (!err('n-l1', line1.length < 5 ? 'Enter full address' : '') | !err('n-pin', PIN.test(pin) ? '' : '6-digit PIN')) return;
    const { error } = await sb.from('addresses').insert({ label, line1, landmark: clean($('#n-lm').value, 80), pincode: pin, area: clean($('#n-ar').value, 40), is_default: !(addrs || []).length });
    toast(error ? error.message : 'Address saved'); renderAccount();
  } }, h('h2', null, t('addAddr')), field('n-lb', 'Label (Home / Shop)', { maxlength: 20 }), field('n-l1', t('addr'), { maxlength: 160 }),
    h('label', { class: 'f', for: 'n-ar' }, t('area')), h('select', { id: 'n-ar', class: 'inp' }, SHOP.delivery_areas.map(x => h('option', null, x.name))),
    field('n-lm', t('landmark'), { maxlength: 80 }), field('n-pin', t('pin'), { inputmode: 'numeric', maxlength: 6, value: SHOP.pincode }), h('button', { class: 'btn g', type: 'submit' }, t('addAddr')));
  view(h('div', { class: 'panel' }, h('h1', null, '👋 ' + ((profile && profile.full_name) || user.email)), h('p', { class: 'small muted' }, `${user.email} · ${(profile && profile.phone) || ''}`),
      h('div', { class: 'row', style: null }, h('a', { class: 'btn o', href: '#/orders' }, t('orders')), h('button', { class: 'btn o', type: 'button', onclick: async () => { await sb.auth.signOut(); toast('Signed out'); } }, t('signOut')))),
    h('div', { class: 'panel' }, h('h2', null, t('myAddr')), (addrs || []).length ? addrs.map(a => h('div', { class: 'line' }, h('div', { class: 'nm' }, `${a.label}${a.is_default ? ' ★' : ''}`, h('small', null, `${a.line1}, ${a.area} ${a.pincode}`)),
      h('button', { class: 'chip', type: 'button', onclick: async () => { await sb.from('addresses').delete().eq('id', a.id); renderAccount(); } }, 'Delete'))) : h('p', { class: 'small muted' }, '—')),
    window.GBX ? GBX.accountLinks() : null,
    af);
}
let authBusy = 0;
async function auth(mode) {
  if (Date.now() - authBusy < 3000) return; authBusy = Date.now();
  const email = clean($('#a-email').value, 120).toLowerCase(), pass = $('#a-pass').value;
  let ok = err('a-email', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? '' : 'Enter a valid email');
  ok = err('a-pass', pass.length >= 8 ? '' : 'At least 8 characters') && ok;
  let name = '', phone = '';
  if (mode === 'up') { name = clean($('#a-name').value, 60); phone = $('#a-phone').value.replace(/\D/g, ''); ok = err('a-name', name.length < 2 ? 'Enter your name' : '') && ok; ok = err('a-phone', PHONE.test(phone) ? '' : 'Enter a valid 10-digit mobile') && ok; }
  if (!ok) return;
  const btn = $('#authBtn'); btn.disabled = true;
  const r = mode === 'up' ? await sb.auth.signUp({ email, password: pass, options: { data: { full_name: name, phone, ref: store.get('ref', '') }, emailRedirectTo: location.origin + location.pathname + '#/account' } })
    : await sb.auth.signInWithPassword({ email, password: pass });
  btn.disabled = false;
  if (r.error) return toast(r.error.message);
  if (mode === 'up' && !r.data.session) toast('Check your email to confirm your account, then sign in.'); else toast('Welcome!');
}

// ---------- install (PWA) ----------
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if ((location.hash || '#/') === '#/') route(); });
function installCard() { return h('div', { class: 'install fade-in' }, h('img', { src: 'icon-192.png', alt: '' }), h('div', null, h('b', null, t('installT')), t('installD')), h('button', { class: 'btn g', type: 'button', onclick: async () => { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; route(); } }, t('install'))); }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// shared helpers for features.js (same page, same origin; no secrets here)
window.GBS = { h, $, $$, rs, clean, store, toast, t, pn, ist, go, view, sec, card, pimg, isPhoto, catPlaceholder, comboCard, comboTotal, searchP, setQty, saveCart, openWA, copy, shareShop, field, err, reorder, route, placeholder, submitSearch, refreshBill, hoursState, openDays, clock, unitFor, closedNote, applyLang, upiLink, setCart: v => { cart = v; },
  get SHOP() { return SHOP; }, get CAT() { return CAT; }, get P() { return P; }, get cart() { return cart; }, set cart(v) { cart = v; }, get sb() { return sb; }, get user() { return user; },
  get profile() { return profile; }, get lang() { return lang; }, MAXQ, PHONE, PIN };
init().catch(e => { console.error(e); $('#view').textContent = 'Could not load the shop. Please check your internet and refresh.'; });
})();
