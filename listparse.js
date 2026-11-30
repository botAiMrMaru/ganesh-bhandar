/* Ganesh Bhandar: shopping-list speech cleanup, split/parse, and catalog matching.
   Pure functions: works in the browser (window.GBList) and in Node (module.exports). No DOM, no secrets. */
(function (root) {
'use strict';

const NUM_WORDS = {
  'एक': 1, 'एक्': 1, 'ek': 1, 'ekk': 1, 'one': 1, 'wan': 1,
  'दो': 2, 'do': 2, 'two': 2, 'doo': 2,
  'तीन': 3, 'teen': 3, 'tin': 3, 'three': 3,
  'चार': 4, 'char': 4, 'chaar': 4, 'four': 4,
  'पांच': 5, 'पाँच': 5, 'paanch': 5, 'panch': 5, 'five': 5,
  'छह': 6, 'छः': 6, 'छे': 6, 'chhe': 6, 'chhah': 6, 'cheh': 6, 'six': 6,
  'सात': 7, 'saat': 7, 'seven': 7,
  'आठ': 8, 'aath': 8, 'aat': 8, 'eight': 8,
  'नौ': 9, 'nau': 9, 'nine': 9,
  'दस': 10, 'das': 10, 'dus': 10, 'ten': 10,
  'ग्यारह': 11, 'gyarah': 11, 'gyaara': 11, 'eleven': 11,
  'बारह': 12, 'barah': 12, 'baara': 12, 'twelve': 12,
  'पंद्रह': 15, 'पन्ध्रह': 15, 'pandrah': 15, 'fifteen': 15,
  'बीस': 20, 'bees': 20, 'bis': 20, 'twenty': 20,
  'पच्चीस': 25, 'pachees': 25, 'pachis': 25, 'twentyfive': 25,
  'तीस': 30, 'tees': 30, 'thirty': 30,
  'पचास': 50, 'pachaas': 50, 'pachas': 50, 'fifty': 50,
  'सौ': 100, 'sau': 100, 'hundred': 100,
  'आधा': 0.5, 'आधे': 0.5, 'aadha': 0.5, 'adha': 0.5, 'adhaa': 0.5, 'half': 0.5,
  'सवा': 1.25, 'sawa': 1.25, 'sava': 1.25,
  'डेढ़': 1.5, 'डेढ': 1.5, 'dedh': 1.5, 'deidh': 1.5, 'derh': 1.5,
  'ढाई': 2.5, 'dhai': 2.5, 'dhaai': 2.5, 'adhai': 2.5,
  'पौन': 0.75, 'paun': 0.75, 'pauna': 0.75
};

const UNIT_CANON = {
  'किलो': 'kg', 'किलोग्राम': 'kg', 'kilo': 'kg', 'kilos': 'kg', 'kg': 'kg', 'kgs': 'kg',
  'kilogram': 'kg', 'kilograms': 'kg',
  'ग्राम': 'g', 'ग्राम्स': 'g', 'gram': 'g', 'grams': 'g', 'gm': 'g', 'gms': 'g', 'g': 'g',
  'लीटर': 'L', 'liter': 'L', 'litre': 'L', 'liters': 'L', 'litres': 'L', 'ltr': 'L', 'ltrs': 'L',
  'lt': 'L', 'l': 'L',
  'मिली': 'ml', 'मिलीलिटर': 'ml', 'ml': 'ml', 'millilitre': 'ml', 'milliliter': 'ml', 'mls': 'ml',
  'पैकेट': 'pc', 'packet': 'pc', 'packets': 'pc', 'pkt': 'pc', 'pkts': 'pc', 'pack': 'pc', 'packs': 'pc', 'पैक': 'pc',
  'पीस': 'pc', 'piece': 'pc', 'pieces': 'pc', 'pc': 'pc', 'pcs': 'pc', 'pcs.': 'pc',
  'दर्जन': 'dozen', 'dozen': 'dozen', 'dozens': 'dozen', 'doz': 'dozen',
  'बोतल': 'bottle', 'bottle': 'bottle', 'bottles': 'bottle',
  'डिब्बा': 'pc', 'tin': 'pc', 'टिन': 'pc', 'box': 'pc'
};

const FILLERS = new Set([
  'please', 'plese', 'pls', 'plz', 'thanks', 'thank', 'you', 'me', 'my', 'some', 'of', 'the', 'a', 'an',
  'want', 'give', 'gimme', 'need', 'get', 'bring', 'take', 'add', 'put',
  'chahiye', 'chahie', 'chahiyeh', 'dena', 'dijiye', 'dijie', 'dijiye', 'lajao', 'lao', 'lana', 'lani',
  'bhaiya', 'bhaiyya', 'bhai', 'uncle', 'didi',
  'mujhe', 'mujhko', 'hume', 'humein', 'humko', 'hamko', 'apna', 'apni',
  'chahiye', 'चाहिए', 'चाहिये', 'दीजिए', 'दीजिये', 'देना', 'दे', 'लाओ', 'लाओगे', 'लाना',
  'मुझे', 'मुझको', 'हमें', 'हमको', 'भैया', 'भाई', 'प्लीज', 'प्लीज़',
  'ka', 'ki', 'ke', 'का', 'की', 'के', 'wala', 'wali', 'wale', 'वाला', 'वाली', 'वाले',
  'um', 'uh', 'aa', 'aha', 'ok', 'okay', 'and-then', 'then', 'also', 'bas', 'sirf'
]);

/* Spoken word → concept id. Concepts carry catalog search keys, default prefers and avoids. */
const CONCEPTS = {
  oil: { keys: ['oil'], prefer: ['mustard', 'sarso', 'sarson'], avoid: ['hair', 'amla', 'puja', 'olive', 'coconut', 'parachute', 'baby', 'til'], cat: 'oil', fluid: true },
  mustard_oil: { keys: ['mustard', 'oil'], prefer: ['mustard', 'sarso', 'fortune'], avoid: ['hair', 'amla', 'puja', 'olive'], cat: 'oil', fluid: true },
  sunflower_oil: { keys: ['sunflower'], prefer: ['sunflower'], avoid: ['seed'], cat: 'oil', fluid: true },
  soya_oil: { keys: ['soya'], prefer: ['soya', 'soyabean'], avoid: ['bari', 'sauce'], cat: 'oil', fluid: true },
  groundnut_oil: { keys: ['groundnut', 'oil'], prefer: ['groundnut'], avoid: [], cat: 'oil', fluid: true },
  coconut_oil: { keys: ['coconut', 'oil'], prefer: ['coconut', 'parachute'], avoid: [], cat: 'personal', fluid: true },
  atta: { keys: ['atta'], prefer: ['ganesh', 'aashirvaad', 'aashirwad', 'fortune'], avoid: ['bajra', 'jowar', 'ragi', 'makki', 'chawal', 'singara', 'oats', 'moth', 'fafad', 'rajgira', 'jo atta'], cat: 'staples' },
  rice: { keys: ['rice'], prefer: ['usna', 'miniket', 'ratna', 'loose', 'chawal'], avoid: ['atta', 'sattu', 'doodh', 'malai', 'flour'], cat: 'staples' },
  basmati: { keys: ['basmati', 'rice'], prefer: ['basmati'], avoid: ['atta'], cat: 'staples' },
  sugar: { keys: ['sugar'], prefer: ['sugar'], avoid: ['dalchini', 'kabab', 'sugarfree', 'sugarlite', 'brown', 'free'], cat: 'staples' },
  salt: { keys: ['salt'], prefer: ['tata', 'salt'], avoid: ['black', 'sendha', 'lite', 'saaltu'], cat: 'staples' },
  dal: { keys: ['dal'], prefer: ['moong', 'rehad', 'masoor', 'chana'], avoid: ['dalchini', 'dalda', 'dalchini'], cat: 'dals' },
  moong: { keys: ['moong'], prefer: ['moong'], avoid: [], cat: 'dals' },
  masoor: { keys: ['masoor'], prefer: ['masoor'], avoid: [], cat: 'dals' },
  toor: { keys: ['rehad', 'toor', 'arhar'], prefer: ['rehad'], avoid: [], cat: 'dals' },
  chana: { keys: ['chana'], prefer: ['chana'], avoid: ['papad'], cat: 'dals' },
  rajma: { keys: ['rajma'], prefer: ['rajma'], avoid: [], cat: 'dals' },
  ghee: { keys: ['ghee'], prefer: ['amul', 'anik', 'govardhan'], avoid: [], cat: 'oil', fluid: true },
  haldi: { keys: ['haldi'], prefer: ['powder'], avoid: ['soap', 'chandan', 'gota', 'vicco'], cat: 'spices' },
  mirchi: { keys: ['mirchi'], prefer: ['powder'], avoid: ['achar', 'gota', 'sauce', 'flakes', 'hara'], cat: 'spices' },
  dhania: { keys: ['dhania'], prefer: ['powder', 'gota'], avoid: [], cat: 'spices' },
  jeera: { keys: ['jeera'], prefer: ['gota', 'jeera'], avoid: ['jaljeera', 'jal'], cat: 'spices' },
  tea: { keys: ['tea'], prefer: ['tata', 'gold', 'tea'], avoid: ['green', 'chain', 'cup', 'bag'], cat: 'beverages' },
  milk: { keys: ['milk'], prefer: ['everyday', 'milk'], avoid: ['biscuit', 'bikis', 'creme', 'malai', 'cut'], cat: 'dairy' },
  maida: { keys: ['maida'], prefer: ['maida', 'ganesh'], avoid: [], cat: 'staples' },
  sooji: { keys: ['sooji'], prefer: ['sooji'], avoid: ['besan'], cat: 'staples' },
  besan: { keys: ['besan'], prefer: ['besan'], avoid: ['sooji'], cat: 'staples' },
  soap: { keys: ['soap'], prefer: ['soap', 'dettol', 'dove', 'cinthol'], avoid: ['shampoo'], cat: 'personal' },
  peanut: { keys: ['moongfali'], prefer: ['moongfali', 'groundnut'], avoid: ['oil'], cat: 'dryfruits' },
  gur: { keys: ['gur', 'jaggery'], prefer: ['gur', 'jaggery'], avoid: ['guruji'], cat: 'staples' },
  poha: { keys: ['poha', 'chiwda'], prefer: ['poha'], avoid: [], cat: 'staples' },
  papad: { keys: ['papad'], prefer: ['lijjat', 'papad'], avoid: [], cat: 'snacks' },
  achar: { keys: ['achar'], prefer: ['achar'], avoid: ['masala'], cat: 'grocery' },
  honey: { keys: ['honey'], prefer: ['dabur', 'honey'], avoid: [], cat: 'grocery' },
  coffee: { keys: ['coffee'], prefer: ['coffee'], avoid: [], cat: 'beverages' },
  shampoo: { keys: ['shampoo'], prefer: ['shampoo'], avoid: [], cat: 'personal' },
  paste: { keys: ['paste', 'toothpaste'], prefer: ['colgate', 'paste', 'dant'], avoid: ['garlic', 'ginger'], cat: 'personal' },
  surf: { keys: ['surf'], prefer: ['surf', 'wheel', 'nirma', 'ariel'], avoid: [], cat: 'household' },
  biscuit: { keys: ['biscuit'], prefer: ['biscuit'], avoid: ['chura'], cat: 'snacks' },
  agarbatti: { keys: ['agarbatti'], prefer: ['agarbatti'], avoid: ['macchar'], cat: 'pooja' },
  namkeen: { keys: ['namkeen'], prefer: ['namkeen'], avoid: [], cat: 'snacks' },
  elaichi: { keys: ['elaichi'], prefer: ['elaichi'], avoid: [], cat: 'spices' },
  kaju: { keys: ['kaju'], prefer: ['kaju'], avoid: [], cat: 'dryfruits' },
  badam: { keys: ['badam'], prefer: ['badam'], avoid: ['syrup'], cat: 'dryfruits' },
  kapur: { keys: ['kapur'], prefer: ['kapur'], avoid: [], cat: 'pooja' },
  sindoor: { keys: ['sindoor'], prefer: ['sindoor'], avoid: [], cat: 'pooja' },
  roli: { keys: ['roli'], prefer: ['roli'], avoid: [], cat: 'pooja' },
  dhoop: { keys: ['dhoop'], prefer: ['dhoop'], avoid: [], cat: 'pooja' },
  masala: { keys: ['masala'], prefer: ['masala'], avoid: ['achar'], cat: 'spices' },
  ajwain: { keys: ['ajwain'], prefer: ['ajwain'], avoid: [], cat: 'spices' },
  saunf: { keys: ['saunf'], prefer: ['saunf'], avoid: [], cat: 'spices' },
  rai: { keys: ['rai'], prefer: ['rai'], avoid: [], cat: 'spices' },
  methi: { keys: ['methi'], prefer: ['methi'], avoid: [], cat: 'spices' },
  lavang: { keys: ['lavang', 'clove'], prefer: ['lavang'], avoid: [], cat: 'spices' },
  dalchini: { keys: ['dalchini'], prefer: ['dalchini'], avoid: [], cat: 'spices' },
  imli: { keys: ['imli'], prefer: ['imli'], avoid: [], cat: 'grocery' },
  pooja: { keys: ['puja'], prefer: ['puja'], avoid: [], cat: 'pooja' },
  machis: { keys: ['machis', 'match'], prefer: ['machis'], avoid: [], cat: 'household' },
  butter: { keys: ['butter'], prefer: ['amul', 'butter'], avoid: [], cat: 'dairy' },
  curd: { keys: ['curd', 'dahi'], prefer: ['dahi', 'curd'], avoid: [], cat: 'dairy' },
  paneer: { keys: ['paneer'], prefer: ['paneer'], avoid: [], cat: 'dairy' },
  wheat: { keys: ['atta'], prefer: ['ganesh', 'aashirvaad'], avoid: ['bajra'], cat: 'staples' }
};

const WORD_TO_CONCEPT = {};
function addWords(id, words) { words.forEach(w => { WORD_TO_CONCEPT[w.toLowerCase()] = id; }); }

addWords('oil', ['तेल', 'तेल', 'तैल', 'tel', 'tail', 'oil', 'cookingoil']);
addWords('mustard_oil', ['सरसों', 'सरसो', 'सर्षों', 'sarso', 'sarson', 'sarsonka', 'mustard']);
addWords('sunflower_oil', ['सूरजमुखी', 'सूरजमुखीतेल', 'sunflower', 'sunflow']);
addWords('soya_oil', ['सोयाबीन', 'सोयातेल', 'soyabean', 'soyaoil']);
addWords('groundnut_oil', ['मूंगफलीतेल', 'groundnutoil', 'peanutoil']);
addWords('coconut_oil', ['नारियल', 'नारियलतेल', 'coconut', 'nariyal', 'parachute']);
addWords('atta', ['आटा', 'आटे', 'atta', 'aata', 'aatta', 'aataa', 'ata', 'wheatflour']);
addWords('rice', ['चावल', 'चांवल', 'चवल', 'chawal', 'chaawal', 'chaval', 'chaaval', 'rice']);
addWords('basmati', ['बासमती', 'basmati', 'basmatti']);
addWords('sugar', ['चीनी', 'चिनी', 'शक्कर', 'शकर', 'cheeni', 'chini', 'chinni', 'cheeni', 'shakkar', 'shakar', 'sugar']);
addWords('salt', ['नमक', 'namak', 'salt', 'namak']);
addWords('dal', ['दाल', 'दालें', 'dal', 'daal', 'dahl']);
addWords('moong', ['मूंग', 'मुंग', 'moong', 'mung', 'moongdal', 'moongdaal']);
addWords('masoor', ['मसूर', 'masoor', 'masurdal', 'masoor dal']);
addWords('toor', ['अरहर', 'तूर', 'तुअर', 'रहर', 'arhar', 'toor', 'toordal', 'tuvar', 'rehad', 'rehaddal']);
addWords('chana', ['चना', 'चनादाल', 'chana', 'chanadal', 'channadal', 'gramdal']);
addWords('rajma', ['राजमा', 'rajma', 'kidneybean']);
addWords('ghee', ['घी', 'घृत', 'ghee', 'ghi', 'ghrt']);
addWords('haldi', ['हल्दी', 'हलदी', 'haldi', 'haldee', 'turmeric']);
addWords('mirchi', ['मिर्च', 'मिर्ची', 'mirch', 'mirchi', 'mirchee', 'chilli', 'chili', 'lanka', 'लंक']);
addWords('dhania', ['धनिया', 'धुनिया', 'dhania', 'dhaniya', 'coriander']);
addWords('jeera', ['जीरा', 'जीरे', 'jeera', 'jira', 'jeera', 'cumin']);
addWords('tea', ['चाय', 'चायपत्ती', 'chai', 'chay', 'tea', 'chaipatti', 'patti']);
addWords('milk', ['दूध', 'दुध', 'doodh', 'dudh', 'dood', 'milk']);
addWords('maida', ['मैदा', 'maida', 'mayda']);
addWords('sooji', ['सूजी', 'सुजी', 'रवा', 'sooji', 'suji', 'sooji', 'rava', 'rawa', 'ravai']);
addWords('besan', ['बेसन', 'besan', 'besen', 'gramflour']);
addWords('soap', ['साबुन', 'साबून', 'sabun', 'saboon', 'soap', 'saaban']);
addWords('peanut', ['मूंगफली', 'मुंगफली', 'moongfali', 'mungfali', 'moongphali', 'groundnut', 'peanut', 'shengdana', 'शेंगदाना']);
addWords('gur', ['गुड़', 'गुड', 'गुड़', 'gur', 'gud', 'gudh', 'jaggery']);
addWords('poha', ['पोहा', 'चिवड़ा', 'poha', 'pohaa', 'chiwda', 'chivda', 'chirwa', 'beatenrice']);
addWords('papad', ['पापड़', 'पापड', 'papad', 'paapad', 'appalam']);
addWords('achar', ['अचार', 'achaar', 'achar', 'pickle']);
addWords('honey', ['शहद', 'शहद्', 'shahad', 'honey']);
addWords('coffee', ['कॉफी', 'काफी', 'coffee', 'koffee']);
addWords('shampoo', ['शैम्पू', 'शैंपू', 'shampoo', 'shampu']);
addWords('paste', ['मंजन', 'टूथपेस्ट', 'toothpaste', 'manjan', 'paste', 'colgate']);
addWords('surf', ['सर्फ', 'डिटर्जेंट', 'surf', 'detergent']);
addWords('biscuit', ['बिस्कुट', 'बिस्किट', 'biscuit', 'biskut', 'biscut', 'cookie']);
addWords('agarbatti', ['अगरबत्ती', 'अगरबत्ति', 'agarbatti', 'agarbati', 'incense']);
addWords('namkeen', ['नमकीन', 'भुजिया', 'namkeen', 'namkin', 'bhujia', 'bhuja']);
addWords('elaichi', ['इलायची', 'इलाइची', 'elaichi', 'elachi', 'cardamom']);
addWords('kaju', ['काजू', 'kaju', 'cashew', 'cashewnut']);
addWords('badam', ['बादाम', 'badam', 'almond']);
addWords('kapur', ['कपूर', 'kapur', 'kapoor', 'camphor']);
addWords('sindoor', ['सिंदूर', 'सिन्दूर', 'sindoor', 'sindur']);
addWords('roli', ['रोली', 'roli', 'rolee']);
addWords('dhoop', ['धूप', 'dhoop', 'dhup']);
addWords('masala', ['मसाला', 'masala', 'masaala']);
addWords('ajwain', ['अजवाइन', 'अजवायन', 'ajwain', 'ajvain', 'carom']);
addWords('saunf', ['सौंफ', 'सौफ', 'saunf', 'sauf', 'fennel']);
addWords('rai', ['राई', 'rai', 'raya', 'mustardseed']);
addWords('methi', ['मेथी', 'methi', 'fenugreek']);
addWords('lavang', ['लवंग', 'लौंग', 'lavang', 'laung', 'clove', 'cloves']);
addWords('dalchini', ['दालचीनी', 'dalchini', 'cinnamon']);
addWords('imli', ['इमली', 'imli', 'tamarind']);
addWords('pooja', ['पूजा', 'puja', 'pooja', 'poojasamagri']);
addWords('machis', ['माचिस', 'machis', 'match', 'matchbox', 'matches']);
addWords('butter', ['मक्खन', 'बटर', 'makhan', 'butter']);
addWords('curd', ['दही', 'दही', 'dahi', 'curd', 'yogurt', 'yoghurt']);
addWords('paneer', ['पनीर', 'paneer', 'panir']);

/* Extra one-word catalog aliases (Hinglish / typo / English). */
const EXTRA_ALIAS = {
  aata: 'atta', chaawal: 'rice', daal: 'dal', cheeni: 'sugar', chini: 'sugar', shakkar: 'sugar',
  namak: 'salt', mirch: 'mirchi', dhaniya: 'dhania', jira: 'jeera', chai: 'tea', sabun: 'soap',
  kapoor: 'kapur', camphor: 'kapur', biskut: 'biscuit', suji: 'sooji', sooji: 'sooji', sarso: 'mustard',
  sarson: 'mustard', detergent: 'surf', toothpaste: 'paste', gud: 'gur', jaggery: 'gur',
  aashirwad: 'aashirvaad', ashirwad: 'aashirvaad', ashirvad: 'aashirvaad', aashirvad: 'aashirvaad',
  patti: 'tea', chaipatti: 'tea', 'चायपत्ती': 'tea', 'पत्ती': 'tea', doodh: 'milk',
  rawa: 'sooji', rava: 'sooji', turmeric: 'haldi', cumin: 'jeera', coriander: 'dhania',
  jaggery: 'gur', mustard: 'mustard', wheat: 'atta', flour: 'atta'
};

const SEP_RE = /(?:\s*(?:,|;|\||\n|\r)+\s*|\s+(?:aur|and|or|phir|then|&|और|एवं|तथा|या|फिर)\s+)/i;

function normKey(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0901\u0902\u0903\u093c]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

function tokenize(s) {
  // Include \\p{M} so Devanagari matras stay attached (किलो, दो, आटा…); \\p{L} alone splits them.
  const raw = String(s || '').replace(/[•*_–—]+/g, ' ').replace(/(\d+(?:\.\d+)?)([^\d\s.,])/g, '$1 $2');
  const out = [];
  raw.replace(/[\p{L}\p{M}\p{N}.]+/gu, t => { if (t && t !== '.') out.push(t); });
  return out;
}

function isNumWord(t) { return Object.prototype.hasOwnProperty.call(NUM_WORDS, t.toLowerCase()); }
function numValue(t) {
  const x = t.toLowerCase().replace(/,/g, '');
  if (NUM_WORDS[x] != null) return NUM_WORDS[x];
  if (/^\d+(?:\.\d+)?$/.test(x)) return Number(x);
  return null;
}
function isUnit(t) { return !!UNIT_CANON[t.toLowerCase()]; }
function unitOf(t) { return UNIT_CANON[t.toLowerCase()] || ''; }

function isFiller(t) { return FILLERS.has(t.toLowerCase()); }

/* --- Speech: replace, don't append; drop repeated trailing phrases --- */
function cleanSpeech(text) {
  let s = String(text == null ? '' : text).replace(/[\u0000-\u001f<>"`]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/\s*,\s*/g, ', ').replace(/^(,|\s)+|(,|\s)+$/g, '');
  // Drop comma-separated tails that already appear at the end of an earlier segment
  const parts = s.split(/\s*,\s*/).map(x => x.trim()).filter(Boolean);
  if (parts.length > 1) {
    const kept = [parts[0]];
    let head = parts[0];
    for (let i = 1; i < parts.length; i++) {
      const p = parts[i];
      if (!p) continue;
      if (head.endsWith(p) || head.includes(' ' + p) || p.startsWith(head) || isPrefixOfWords(p, head) || isSuffixOfWords(p, head)) continue;
      kept.push(p);
      head += ' ' + p;
    }
    s = kept.join(', ');
  }
  s = dropTrailingRepeats(s);
  return s.replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').trim();
}

function wordsOf(s) { return s.split(/[,\s]+/).filter(Boolean); }

function isSuffixOfWords(part, head) {
  const a = wordsOf(part), b = wordsOf(head);
  if (!a.length || a.length > b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[b.length - a.length + i]) return false;
  return true;
}
function isPrefixOfWords(part, head) {
  const a = wordsOf(part), b = wordsOf(head);
  if (!a.length || a.length > b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function dropTrailingRepeats(s) {
  let w = wordsOf(s);
  let guard = 0;
  const cutOnce = () => {
    // Full adjacent n-gram repeat at the end: "... 10 kg atta 10 kg atta"
    for (let k = Math.floor(w.length / 2); k >= 1; k--) {
      if (w.slice(-2 * k, -k).join(' ') === w.slice(-k).join(' ')) {
        w = w.slice(0, -k);
        return true;
      }
    }
    // Incomplete last repeat: "... 10 kg atta 10 kg". Only when the tail starts with a quantity,
    // so a later "1 kg" is not trimmed just because an earlier "10 kg" also ends with "kg".
    for (let k = 1; k <= Math.min(8, w.length - 1); k++) {
      if (numValue(w[w.length - k]) == null) continue;
      const tail = w.slice(-k).join(' ');
      for (let m = k; m <= Math.min(k + 6, w.length - k); m++) {
        const prev = w.slice(-k - m, -k);
        if (prev.slice(0, k).join(' ') === tail) {
          w = w.slice(0, -k);
          return true;
        }
      }
    }
    return false;
  };
  while (w.length >= 2 && guard++ < 20 && cutOnce()) { /* keep trimming */ }
  return w.join(' ');
}

/* --- Split a spoken/typed list into {said, qty, unit, name} items --- */
function parseList(text) {
  const cleaned = cleanSpeech(text);
  if (!cleaned) return [];
  const chunks = cleaned.split(SEP_RE).map(x => x.trim()).filter(Boolean);
  const items = [];
  chunks.forEach(ch => splitChunk(ch).forEach(it => items.push(it)));
  return items.filter(it => it.name || it.qty).slice(0, 60);
}

function splitChunk(chunk) {
  const toks = tokenize(chunk).filter(t => !isFiller(t) || isNumWord(t) || isUnit(t));
  if (!toks.length) return [];
  const marks = [];
  for (let i = 0; i < toks.length; i++) {
    const q = numValue(toks[i]);
    if (q == null) continue;
    if (i + 1 < toks.length && isUnit(toks[i + 1])) {
      marks.push({ i, j: i + 1, qty: q, unit: unitOf(toks[i + 1]) });
      i++;
    } else if (!isUnit(toks[i])) {
      marks.push({ i, j: i, qty: q, unit: '' });
    }
  }
  if (!marks.length) {
    const name = toks.join(' ').trim();
    return name ? [{ said: chunk, name, qty: 1, unit: '' }] : [];
  }
  // "50-50 biscuit": bare numbers sitting inside a name, not quantities
  const onlyBareMid = marks.every(m => !m.unit) && marks[0].i > 0 && marks.length <= 2;
  if (onlyBareMid && toks.length - marks.length >= 1) {
    return [{ said: chunk, name: toks.join(' '), qty: 1, unit: '' }];
  }
  // Gaps: tokens before the first qty, between qty/unit groups, and after the last.
  // If the chunk starts with a name ("चावल 2 किलो तेल 1 लीटर") mid-gaps belong to the NEXT item.
  // If it starts with a quantity ("1 किलो तेल 2 किलो चावल") mid-gaps belong to the PREVIOUS item.
  const gaps = [];
  gaps.push(toks.slice(0, marks[0].i));
  for (let k = 0; k < marks.length; k++) {
    const from = marks[k].j + 1;
    const to = k + 1 < marks.length ? marks[k + 1].i : toks.length;
    gaps.push(toks.slice(from, to));
  }
  const nameQtyMode = gaps[0].length > 0;
  const items = [];
  for (let k = 0; k < marks.length; k++) {
    const m = marks[k];
    const nameToks = nameQtyMode ? gaps[k] : gaps[k + 1];
    const name = nameToks.join(' ').trim();
    if (!name && !m.unit && k > 0) continue;
    const saidToks = nameQtyMode ? nameToks.concat(toks.slice(m.i, m.j + 1)) : toks.slice(m.i, m.j + 1).concat(nameToks);
    items.push({ said: saidToks.join(' ') || chunk, name: name || chunk, qty: m.qty, unit: m.unit });
  }
  if (items.length === 1 && !items[0].name) {
    items[0].name = toks.filter((_, i) => !(i >= marks[0].i && i <= marks[0].j)).join(' ');
  }
  return items.filter(it => String(it.name || '').trim());
}

function parseSize(size) {
  const s = String(size || '').toLowerCase().replace(/,/g, ' ').trim();
  if (!s) return null;
  const m = s.match(/(\d+(?:\.\d+)?)\s*(kgs?|kilograms?|kilos?|grams?|gms?|g|litres?|liters?|ltrs?|ltr|lt|l|mls?|ml)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  const uRaw = m[2];
  let unit = 'pc';
  if (/^kg|^kilo/.test(uRaw)) unit = 'kg';
  else if (/^g/.test(uRaw)) unit = 'g';
  else if (/^ml/.test(uRaw)) unit = 'ml';
  else if (/^l/.test(uRaw)) unit = 'L';
  return { n, unit, base: toBase(n, unit) };
}

function toBase(n, unit) {
  if (unit === 'g') return { n: n / 1000, unit: 'kg' };
  if (unit === 'ml') return { n: n / 1000, unit: 'L' };
  if (unit === 'dozen') return { n: n * 12, unit: 'pc' };
  if (unit === 'bottle') return { n: n, unit: 'pc' };
  if (unit === 'kg' || unit === 'L' || unit === 'pc') return { n, unit };
  return { n, unit: unit || 'pc' };
}

function unitsCompatible(a, b, fluid) {
  if (!a || !b) return false;
  if (a === b) return true;
  if ((a === 'kg' && b === 'g') || (a === 'g' && b === 'kg')) return true;
  if ((a === 'L' && b === 'ml') || (a === 'ml' && b === 'L')) return true;
  if (fluid && ((a === 'kg' && b === 'L') || (a === 'L' && b === 'kg') || (a === 'g' && b === 'ml') || (a === 'ml' && b === 'g'))) return true;
  return false;
}

function nearly(a, b) { return Math.abs(a - b) < 0.051 || Math.abs(a - b) / Math.max(a, b, 0.001) < 0.03; }

function isLoose(p) {
  const sz = String(p.size || '').trim();
  if (!sz) return true;
  if (/loose/i.test(p.name || '') || /loose/i.test(sz)) return true;
  return false;
}

function hayOf(p) {
  return normKey([p.name, p.name_hi, p.hi, p.cat, p.tag, p.size, p.id].filter(Boolean).join(' '));
}

function lev(a, b) {
  a = String(a); b = String(b);
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  if (Math.abs(m - n) > 2) return 9;
  const d = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

function expandItem(it, aliases) {
  const rawToks = tokenize(it.name);
  const aliasesAll = Object.assign({}, EXTRA_ALIAS, aliases || {});
  let concept = null, extras = [];
  const search = [];
  rawToks.forEach(t => {
    const k = t.toLowerCase();
    if (isFiller(t) || isUnit(t) || numValue(t) != null) return;
    const cid = WORD_TO_CONCEPT[k] || WORD_TO_CONCEPT[normKey(t)];
    if (cid) {
      if (!concept) concept = cid;
      else if (cid !== concept) {
        // "sarso tel" → mustard_oil overrides oil; "sunflower oil" similarly
        const moreSpecific = (CONCEPTS[cid] && CONCEPTS[cid].keys.length >= (CONCEPTS[concept] ? CONCEPTS[concept].keys.length : 0)
          && cid !== 'oil') || /_oil$/.test(cid);
        if (moreSpecific) concept = cid;
      }
    } else {
      const al = aliasesAll[k] || aliasesAll[normKey(t)] || k;
      extras.push(al);
      search.push(al);
    }
  });
  // If the only tokens mapped to a concept, use it
  if (!concept && rawToks.length) {
    // try joined words e.g. chaipatti already in map; also try each
  }
  const c = concept ? CONCEPTS[concept] : null;
  const keys = (c ? c.keys.slice() : []).concat(search);
  const uniq = [];
  keys.forEach(k => { k = String(k).toLowerCase(); if (k && !uniq.includes(k)) uniq.push(k); });
  if (!uniq.length) rawToks.forEach(t => { const k = t.toLowerCase(); if (!isFiller(t) && numValue(t) == null && !isUnit(t) && !uniq.includes(k)) uniq.push(k); });
  return {
    concept,
    keys: uniq,
    prefer: (c && c.prefer) || [],
    avoid: (c && c.avoid) || [],
    cat: (c && c.cat) || '',
    fluid: !!(c && c.fluid)
  };
}

function wantedAmount(it, meta) {
  if (it.qty == null) return null;
  const unit = it.unit || (meta.fluid ? 'L' : (it.qty < 20 ? '' : ''));
  if (!it.unit) return { n: it.qty, unit: 'pc', packable: false };
  return Object.assign({ packable: true }, toBase(it.qty, it.unit));
}

function scoreProduct(p, meta, want) {
  const hay = hayOf(p);
  if (!hay) return 0;
  let s = 0, hits = 0;
  const hayWords = hay.split(' ').filter(Boolean);
  const wordHit = t => {
    if (!t || t.length < 2) return 0;
    if (hayWords.includes(t)) return 4;
    if (hayWords.some(w => w.startsWith(t) && t.length >= 3 && w.length - t.length <= 3)) return 3;
    if (hayWords.some(w => Math.abs(w.length - t.length) <= 1 && t.length >= 3 && lev(w, t) <= 1)) return 2;
    if (t.length >= 4 && hay.includes(t)) return 3;
    if (t.length > 3 && hayWords.some(x => x.length > 3 && lev(x.slice(0, t.length), t) <= 1)) return 1.5;
    return 0;
  };
  for (const t of meta.keys) {
    const h = wordHit(t);
    if (h) { s += h; hits++; }
    else s -= 1;
  }
  if (!hits) {
    // last-chance fuzzy on the whole name
    const name = normKey(p.name);
    const q = meta.keys.join(' ');
    if (q.length >= 3 && (name.includes(q) || q.includes(name.split(' ')[0]))) s = 1.2;
    else return 0;
  }
  if (meta.cat && p.cat === meta.cat) s += 2;
  else if (meta.cat && p.cat && p.cat !== meta.cat) s -= 0.5;
  meta.prefer.forEach(pr => { if (pr && hay.includes(pr)) s += 3; });
  meta.avoid.forEach(av => { if (av && hay.includes(av)) s -= 5; });
  if (p.tag === 'bestseller') s += 1.6;
  if (p.stock === false) s -= 6;
  // shop's own brand
  if (/\bganesh\b/.test(hay) && (meta.concept === 'atta' || meta.concept === 'maida')) s += 2;

  const psz = parseSize(p.size);
  const loose = isLoose(p);
  if (want && want.packable) {
    if (psz && unitsCompatible(psz.base.unit, want.unit, meta.fluid) || (psz && meta.fluid && (psz.base.unit === 'kg' || psz.base.unit === 'L') && (want.unit === 'kg' || want.unit === 'L'))) {
      const pn = (meta.fluid && want.unit !== psz.base.unit)
        ? psz.base.n /* 1 L ≈ 1 kg for cooking oil/ghee */
        : psz.base.n;
      const wn = want.n;
      const pbase = psz.base.n;
      const sameFamily = unitsCompatible(psz.base.unit, want.unit, meta.fluid) || (meta.fluid && ((psz.base.unit === 'kg' || psz.base.unit === 'L') && (want.unit === 'kg' || want.unit === 'L')));
      if (sameFamily && nearly(pbase, wn)) s += 8;
      else if (sameFamily && pbase > 0 && wn >= pbase && nearly(wn / pbase, Math.round(wn / pbase)) && (wn / pbase) <= 20) s += 4;
      else if (sameFamily && pbase > wn && pbase <= wn * 1.2) s += 2;
      else if (sameFamily && pbase > wn * 1.2) s -= 6;
    } else if (loose && (want.unit === 'kg' || want.unit === 'L' || (meta.fluid && (want.unit === 'kg' || want.unit === 'L')))) {
      s += 4.2;
    }
  }
  return s;
}

function packQty(p, want, meta, maxQ) {
  maxQ = maxQ || 20;
  const psz = parseSize(p.size);
  const loose = isLoose(p);
  if (!want) return 1;
  if (!want.packable || want.unit === 'pc' || want.unit === 'dozen' || want.unit === 'bottle') {
    let q = want.n || 1;
    if (want.unit === 'dozen') q = (want.n || 1) * 12;
    if (q <= 0) return 1;
    if (q < 1) return Math.round(q * 100) / 100;
    return Math.min(maxQ, Number.isInteger(q) ? q : Math.round(q * 100) / 100);
  }
  if (psz && (unitsCompatible(psz.base.unit, want.unit, meta.fluid) || (meta.fluid && (psz.base.unit === 'kg' || psz.base.unit === 'L') && (want.unit === 'kg' || want.unit === 'L')))) {
    if (nearly(psz.base.n, want.n)) return 1;
    const ratio = want.n / psz.base.n;
    if (ratio >= 0.95 && ratio <= 20 && nearly(ratio, Math.round(ratio))) return Math.min(maxQ, Math.round(ratio));
    if (ratio < 1 && ratio >= 0.4) return 1; // closest larger pack
  }
  if (loose) {
    const q = want.n;
    if (q <= 0) return 1;
    if (q <= maxQ) return Number.isInteger(q) ? q : Math.round(q * 100) / 100;
    return maxQ;
  }
  return 1;
}

function matchItem(it, products, aliases, maxQ) {
  const meta = expandItem(it, aliases);
  const want = wantedAmount(it, meta);
  const scored = [];
  for (let i = 0; i < products.length; i++) {
    const p = products[i];
    const s = scoreProduct(p, meta, want);
    if (s > 0) scored.push([s, p]);
  }
  scored.sort((a, b) => b[0] - a[0] || (a[1].price || 0) - (b[1].price || 0));
  const cands = scored.slice(0, 8).map(x => x[1]);
  const bestScore = scored.length ? scored[0][0] : 0;
  const pick = cands[0] || null;
  const qty = pick ? packQty(pick, want, meta, maxQ) : (it.qty || 1);
  const confidence = bestScore >= 6 ? 'high' : bestScore >= 2.5 ? 'mid' : bestScore > 0 ? 'low' : 'none';
  return {
    said: it.said || it.name,
    name: it.name,
    q: meta.keys.join(' '),
    qty: qty || 1,
    unit: it.unit || '',
    wantQty: it.qty,
    wantUnit: it.unit,
    cands,
    pick,
    confidence,
    score: bestScore,
    concept: meta.concept || ''
  };
}

function matchList(text, products, aliases, maxQ) {
  const items = parseList(text);
  return items.map(it => matchItem(it, products || [], aliases || {}, maxQ || 20));
}

function parseLine(line, products, aliases, maxQ) {
  const rows = matchList(line, products || [], aliases || {}, maxQ || 20);
  return rows[0] || null;
}

const api = { cleanSpeech, parseList, matchList, parseLine, parseSize, tokenize, NUM_WORDS, UNIT_CANON, CONCEPTS, WORD_TO_CONCEPT };
if (typeof module === 'object' && module.exports) module.exports = api;
root.GBList = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
