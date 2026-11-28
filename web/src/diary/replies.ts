import { MEALS, type Diary, type Entry, type Meal, type Parsed, type ParsedItem } from './api';

// What the coach says back. If you spoke Hindi (Devanagari) it answers in Devanagari, which a Hindi
// voice reads properly. If you typed or said Latin Hinglish it answers in Latin Hinglish, which an
// Indian-English voice reads properly. Pure functions, so all the wording lives here.
export type Lang = 'hi' | 'en';
export const langOf = (text: string): Lang => (/[ऀ-ॿ]/.test(text) ? 'hi' : 'en');

const QTY: Record<Lang, Record<number, string>> = {
  en: { 0.5: 'aadha', 1.5: 'dedh', 2.5: 'dhai' },
  hi: { 0.5: 'आधा', 1.5: 'डेढ़', 2.5: 'ढाई' },
};
export const qtyWord = (n: number, lang: Lang = 'en') => QTY[lang][n] ?? String(n);

const UNIT_HI: Record<string, string> = {
  katori: 'कटोरी', glass: 'गिलास', cup: 'कप', plate: 'प्लेट', tbsp: 'चम्मच', tsp: 'छोटा चम्मच',
  scoop: 'स्कूप', handful: 'मुट्ठी', g: 'ग्राम', ml: 'मिली', l: 'लीटर', bottle: 'बोतल',
};
const MEAL: Record<Lang, Record<string, string>> = {
  en: { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snacks: 'snacks' },
  hi: { breakfast: 'नाश्ते', lunch: 'दोपहर के खाने', dinner: 'रात के खाने', snacks: 'स्नैक्स' },
};
const MOVE_HI: Record<string, string> = {
  walk: 'वॉक', run: 'दौड़', cycling: 'साइकिलिंग', swim: 'तैराकी', yoga: 'योग', gym: 'जिम',
  pushup: 'पुशअप', squat: 'स्क्वाट', pullup: 'पुलअप', curl: 'कर्ल', press: 'प्रेस', lunge: 'लंज', plank: 'प्लैंक', situp: 'सिटअप',
};

export const PHRASE = {
  cancel: { en: 'Theek hai, cancel kar diya.', hi: 'ठीक है, रद्द कर दिया।' },
  undo: { en: 'Last entry hata di.', hi: 'आखिरी एंट्री हटा दी।' },
  bye: { en: 'Koi baat nahi! Jab zarurat ho, bas bol dena.', hi: 'कोई बात नहीं! जब ज़रूरत हो, बस बोल देना।' },
  unknown: {
    en: 'Samajh nahi aaya. Jaise bolein: "2 roti aur ek katori dal".',
    hi: 'समझ नहीं आया। ऐसे बोलिए: "दो रोटी और एक कटोरी दाल"।',
  },
  error: { en: 'Kuch gadbad ho gayi, dobara try karein.', hi: 'कुछ गड़बड़ हो गई, दोबारा कोशिश कीजिए।' },
} as const;

const itemText = (i: ParsedItem, lang: Lang) => {
  const q = qtyWord(i.qty ?? 1, lang);
  if (lang === 'hi') {
    const unit = i.unit && i.unit !== 'piece' ? ` ${UNIT_HI[i.unit] ?? i.unit}` : '';
    return `${q}${unit} ${i.nameHi ?? i.name}`;
  }
  return `${q}${i.unit && i.unit !== 'piece' ? ` ${i.unit}` : ''} ${i.name}`;
};

export function confirmText(p: Extract<Parsed, { intent: 'log_food' }>, lang: Lang): string {
  const kcal = Math.round(p.items.reduce((s, i) => s + (i.kcal ?? 0), 0));
  const list = p.items.map((i) => itemText(i, lang)).join(lang === 'hi' ? ' और ' : ', ');
  const meal = MEAL[lang][p.meal];
  return lang === 'hi'
    ? `${list}। कुल ${kcal} कैलोरी। ${meal} में जोड़ दूँ? हाँ या नहीं बोलिए।`
    : `${list}. Total ${kcal} calories. ${meal} mein add kar du? Haan ya nahi bolein.`;
}

export function askAgainText(i: ParsedItem, lang: Lang): string {
  const [a, b] = i.alternatives;
  const hi = lang === 'hi';
  if (!i.foodId) return hi ? `"${i.raw}" मुझे डेटाबेस में नहीं मिला। दोबारा बोलिए।` : `"${i.raw}" mere database mein nahi mila. Dobara bolein.`;
  const name = (x: { id: string; name: string }) => x.name;
  if (b) return hi ? `मुझे "${i.raw}" पक्का समझ नहीं आया। ${name(a)} या ${name(b)}? दोबारा बोलिए।` : `Mujhe "${i.raw}" pakka samajh nahi aaya. ${name(a)} ya ${name(b)}? Dobara bolein.`;
  return hi ? `क्या आप ${name(a)} कह रहे हैं? पूरा नाम दोबारा बोलिए।` : `Kya aap ${name(a)} keh rahe hain? Dobara poora naam bolein.`;
}

/** Foods that were not understood, said before the confirmation for the ones that were. */
export function skippedText(bad: ParsedItem[], lang: Lang): string {
  const names = bad.map((b) => `"${b.raw}"`).join(', ');
  return lang === 'hi'
    ? `${names} मेरे डेटाबेस में नहीं मिला, इसे छोड़ रहा हूँ।`
    : `${names} mere database mein nahi mila, usse chhod raha hu.`;
}

const entryText = (e: Entry, lang: Lang) => {
  const unit = e.unit !== 'piece' ? ` ${lang === 'hi' ? UNIT_HI[e.unit] ?? e.unit : e.unit}` : '';
  return `${qtyWord(e.qty, lang)}${unit} ${lang === 'hi' ? e.nameHi ?? e.name : e.name}`;
};

/** "What did I eat?": read straight from the log, for one meal if named, else the whole day. Nothing is guessed. */
export function diaryText(d: Diary, meal: Meal | undefined, lang: Lang): string {
  const hi = lang === 'hi';
  const meals = (meal ? [meal] : MEALS).filter((m) => d.meals[m].length);
  if (!meals.length) {
    if (!meal) return hi ? 'आज अभी तक कुछ दर्ज नहीं हुआ।' : 'Aaj abhi tak kuch log nahi hua.';
    return hi ? `आज ${MEAL.hi[meal]} में अभी तक कुछ दर्ज नहीं हुआ।` : `Aaj ${MEAL.en[meal]} mein abhi tak kuch log nahi hua.`;
  }
  const parts = meals.map((m) => `${hi ? `${MEAL.hi[m]} में` : `${MEAL.en[m]} mein`}: ${d.meals[m].map((e) => entryText(e, lang)).join(', ')}`);
  const kcal = Math.round(meals.reduce((s, m) => s + d.meals[m].reduce((a, e) => a + e.kcal, 0), 0));
  return `${parts.join('। ')}${hi ? `। कुल ${kcal} कैलोरी।` : `. Total ${kcal} calories.`}`;
}

export function remainingText(d: Diary, lang: Lang): string {
  const k = Math.round(d.remaining.kcal);
  const p = Math.round(d.remaining.protein);
  if (lang === 'hi') {
    const cal = k >= 0 ? `आज ${k} कैलोरी बची हैं` : `आप सीमा से ${-k} कैलोरी ऊपर हैं`;
    return `${cal}। प्रोटीन ${p >= 0 ? `${p} ग्राम बाकी है` : `${-p} ग्राम ज़्यादा हो गया`}।`;
  }
  const cal = k >= 0 ? `Aaj ${k} calories bachi hain` : `Aap limit se ${-k} calories upar hain`;
  return `${cal}. Protein ${p >= 0 ? `${p} gram baaki hai` : `${-p} gram zyada ho gaya`}.`;
}

export function loggedText(p: Parsed, d: Diary, lang: Lang): string {
  const hi = lang === 'hi';
  switch (p.intent) {
    case 'log_water':
      return hi ? `${p.ml} मिली पानी जोड़ दिया। आज कुल ${d.water_ml} मिली।` : `${p.ml} ml paani add kar diya. Aaj ka total ${d.water_ml} ml.`;
    case 'log_exercise':
      if (p.kind === 'cardio') {
        return hi
          ? `${MOVE_HI[p.name] ?? p.name} ${p.minutes} मिनट, लगभग ${p.kcal} कैलोरी जलीं। जोड़ दिया।`
          : `${p.name} ${p.minutes} minute, lagbhag ${p.kcal} calories burn. Add kar diya.`;
      }
      return hi
        ? `${MOVE_HI[p.name] ?? p.name}: ${p.sets} सेट, ${p.reps} रेप्स जोड़ दिए।`
        : `${p.name}: ${p.sets} set, ${p.reps} reps add kar diye.`;
    default:
      return `${hi ? 'जोड़ दिया।' : 'Add kar diya.'} ${remainingText(d, lang)}`;
  }
}

// \b does not work next to Devanagari, so word edges are spaces. Chrome hi-IN writes "हाँ" / "नहीं".
export const YES = new RegExp(
  '(?:^|\\s)(?:haan|han|haa|ha|yes|yeah|yep|sure|theek|thik|sahi|ok|okay|done|pakka|chalega|kar do|kar de|kar lo|karo|add|' +
    'हाँ|हां|हा|जी|जी हाँ|जी हां|ठीक|सही|ओके|ओके|पक्का|चलेगा|चलो|बिल्कुल|करो|कर दो|कर दे|कर दें|कर लो|कर दीजिए|कर दीजिये|एड|ऐड|यस|हो गया)(?=\\s|$)',
  'i',
);
export const NO = /(?:^|\s)(?:nahi|nahin|nope|no|cancel|mat|galat|ruko|नहीं|नही|ना|मत|गलत|रुको|कैंसल|रद्द)(?=\s|$)/i;

/** Punctuation out, so "हाँ।" or "yes," still count: speech-to-text adds a full stop right after a word. */
export const plain = (t: string) => t.replace(/[.,!?।॥"'“”‘’:;]/g, ' ').replace(/\s+/g, ' ').trim();

/** "ek gram dal nahi, ek katori dal" -> the part after the last "no": "ek katori dal". */
export function correctionOf(text: string): string {
  const re = new RegExp(NO.source, 'gi');
  let last: RegExpExecArray | null = null;
  for (let m = re.exec(text); m; m = re.exec(text)) last = m;
  return last ? text.slice(last.index + last[0].length).trim() : '';
}
