// Word lists and generators for drills.
import { shuffle } from './ui.js';

export const COMMON = 'the of and to in is that for it as was with be by on not he this are or his from at which but have an they you were her she there one all we their has been would will more if no when what so can who said about up out them some into time other than then these could two its only may first new very also after any work most made over did many such where years way even our must through back much before go good well should because each those people how too little state between both under last never another while same might great old year off come since against place again around however home small found thought went say part once general high upon school every does got united left number course war until always away something fact though water less public put think almost hand enough far took head yet government system better set told nothing night end why called didn\'t eyes find going look asked later knew point next program city business give group toward young days let room president side social given present several order national possible rather second face per among form important often things looked early white case john become large big need four within felt along children saw best church ever least power development light thought'.split(' ');

export const SSC_VOCAB = ['Government', 'Ministry', 'Department', 'administration', 'Parliament', 'Constitution', 'committee', 'commission', 'notification', 'recruitment', 'examination', 'candidate', 'eligibility', 'reservation', 'implementation', 'infrastructure', 'development', 'expenditure', 'revenue', 'allocation', 'scheme', 'beneficiaries', 'subsidy', 'agriculture', 'irrigation', 'cooperative', 'federalism', 'legislature', 'judiciary', 'executive', 'amendment', 'ordinance', 'jurisdiction', 'accountability', 'transparency', 'governance', 'municipal', 'panchayat', 'district', 'Collector', 'Secretariat', 'officer', 'inspection', 'grievance', 'redressal', 'procurement', 'tender', 'budget', 'fiscal', 'monetary', 'inflation', 'economy', 'investment', 'employment', 'welfare', 'pension', 'insurance', 'healthcare', 'education', 'literacy', 'sanitation', 'environment', 'conservation', 'renewable', 'disaster', 'mitigation', 'preparedness', 'telecommunication', 'digital', 'cyber', 'security', 'defence', 'sovereignty', 'citizens', 'rights', 'duties', 'policy', 'regulation', 'compliance', 'audit', 'Comptroller', 'Auditor', 'statutory', 'autonomous', 'constitutional', 'Union', 'States', 'Territory', 'Lok Sabha', 'Rajya Sabha', 'President', 'Governor', 'Chief Minister', 'Supreme Court', 'High Court', 'Reserve Bank', 'per cent', 'crore', 'lakh', 'kilometres', 'approximately', 'respectively', 'consequently', 'nevertheless', 'furthermore', 'therefore', 'significant', 'substantial'];

export const HINDI_COMMON = 'और के में की है यह से को पर भी नहीं एक कि लिए था हैं जो कर गया तो रहा हो इस किया करने दिया उन्होंने साथ अपने जा द्वारा बाद सकता लेकिन वह कहा इसके होने वाले सरकार देश भारत राज्य योजना विकास नागरिक समाज शिक्षा स्वास्थ्य किसान गाँव शहर पानी जल कार्य अधिकार कर्तव्य संविधान न्याय समिति आयोग मंत्रालय विभाग अधिकारी कर्मचारी परीक्षा अभ्यर्थी प्रक्रिया व्यवस्था सुविधा प्रबंधन संरक्षण पर्यावरण आर्थिक सामाजिक राजनीतिक राष्ट्रीय अंतरराष्ट्रीय प्रशासन प्रतिशत करोड़ लाख महत्वपूर्ण आवश्यक'.split(' ');

const ROW_KEYS = {
  home: 'asdfghjkl;',
  top: 'qwertyuiop',
  bottom: 'zxcvbnm,./',
};

function pick(list, n) {
  const out = [];
  while (out.length < n) out.push(...shuffle(list));
  return out.slice(0, n);
}

function pseudoWords(keys, n) {
  const words = [];
  for (let i = 0; i < n; i++) {
    const len = 2 + Math.floor(Math.random() * 4);
    let w = '';
    for (let j = 0; j < len; j++) w += keys[Math.floor(Math.random() * keys.length)];
    words.push(w);
  }
  return words;
}

/** Real words that use mostly the given keys, padded with pseudo-words. */
function wordsUsing(keys, n) {
  const set = new Set(keys);
  const real = COMMON.filter((w) => [...w].every((c) => set.has(c)));
  const list = real.length >= 8 ? real : real.concat(pseudoWords(keys, 20));
  return pick(list, n);
}

function numbersText(n) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const r = Math.random();
    if (r < 0.3) parts.push(String(Math.floor(Math.random() * 9000) + 100));
    else if (r < 0.5) parts.push(`${Math.floor(Math.random() * 99) + 1} per cent`);
    else if (r < 0.65) parts.push(`Rs. ${(Math.floor(Math.random() * 900) + 10).toLocaleString('en-IN')} crore`);
    else if (r < 0.8) parts.push(`${Math.floor(Math.random() * 28) + 1}/${Math.floor(Math.random() * 12) + 1}/20${10 + Math.floor(Math.random() * 16)}`);
    else parts.push(`(${Math.floor(Math.random() * 50) + 1})`);
  }
  return parts;
}

function punctuationText(n) {
  const marks = [',', '.', ';', ':', '?', '!'];
  const ws = pick(COMMON, n);
  return ws.map((w, i) => (i % 3 === 2 ? w + marks[Math.floor(Math.random() * marks.length)] : w)).map((w, i, a) => (i > 0 && /[.?!]$/.test(a[i - 1]) ? w[0].toUpperCase() + w.slice(1) : w));
}

function capitalsText(n) {
  return pick(COMMON.concat(SSC_VOCAB), n).map((w, i) => (i % 2 === 0 ? w[0].toUpperCase() + w.slice(1) : w));
}

export const DRILLS = Object.freeze([
  { id: 'home', title: 'Home row', desc: 'a s d f g h j k l ; — anchor your fingers here.', lang: 'en', gen: (n) => wordsUsing(ROW_KEYS.home, n) },
  { id: 'top', title: 'Top row', desc: 'q w e r t y u i o p with home-row support.', lang: 'en', gen: (n) => wordsUsing(ROW_KEYS.top + ROW_KEYS.home, n) },
  { id: 'bottom', title: 'Bottom row', desc: 'z x c v b n m , . / — the row most candidates neglect.', lang: 'en', gen: (n) => wordsUsing(ROW_KEYS.bottom + ROW_KEYS.home, n) },
  { id: 'numbers', title: 'Numbers & figures', desc: 'Years, per cent, crore and dates as they appear in SSC passages.', lang: 'en', gen: (n) => numbersText(Math.ceil(n / 2)) },
  { id: 'caps', title: 'Capitals & Shift', desc: 'Capitalisation errors are half mistakes — they add up fast.', lang: 'en', gen: capitalsText },
  { id: 'punct', title: 'Punctuation', desc: 'Commas, full stops and colons placed exactly.', lang: 'en', gen: punctuationText },
  { id: 'common', title: 'Top 200 words', desc: 'The words that make up half of any passage.', lang: 'en', gen: (n) => pick(COMMON, n) },
  { id: 'vocab', title: 'SSC vocabulary', desc: 'Long government and economy words that cause spelling slips.', lang: 'en', gen: (n) => pick(SSC_VOCAB, n) },
  { id: 'hindi', title: 'हिन्दी शब्द', desc: 'Frequent Hindi words for Mangal/Unicode typing.', lang: 'hi', gen: (n) => pick(HINDI_COMMON, n) },
]);

/** Personalised drill from weak keys and previously mistyped words. */
export function personalDrill(weakKeyList, weakWordList, n) {
  const keys = weakKeyList.map((k) => k.key).filter((k) => /^[a-z]$/.test(k));
  const fromKeys = keys.length ? COMMON.concat(SSC_VOCAB).filter((w) => keys.some((k) => w.toLowerCase().includes(k))) : [];
  const pool = [...weakWordList, ...weakWordList, ...fromKeys];
  return pool.length ? pick(pool, n) : pick(COMMON, n);
}
