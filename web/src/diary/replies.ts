import { MEALS, type Diary, type Entry, type Meal, type Parsed, type ParsedItem } from './api';

// What the coach says back, in the user's chosen coach language.
//  'en' = English (the default).
//  'hl' = Hinglish in Latin letters (typed or said in Latin script); an Indian-English voice reads it well.
//  'hi' = Hinglish in Devanagari (said in Hindi script); a Hindi voice reads it properly.
// Pure functions, so all the wording lives here.
export type Lang = 'en' | 'hl' | 'hi';
/** Hinglish reply script for a sentence: Devanagari if the user used it, else Latin. */
export const langOf = (text: string): Lang => (/[ऀ-ॿ]/.test(text) ? 'hi' : 'hl');

const QTY: Record<Lang, Record<number, string>> = {
  en: { 0.5: 'half', 1.5: 'one and a half', 2.5: 'two and a half' },
  hl: { 0.5: 'aadha', 1.5: 'dedh', 2.5: 'dhai' },
  hi: { 0.5: 'आधा', 1.5: 'डेढ़', 2.5: 'ढाई' },
};
export const qtyWord = (n: number, lang: Lang = 'en') => QTY[lang][n] ?? String(n);

const UNIT_HI: Record<string, string> = {
  katori: 'कटोरी', glass: 'गिलास', cup: 'कप', plate: 'प्लेट', tbsp: 'चम्मच', tsp: 'छोटा चम्मच',
  scoop: 'स्कूप', handful: 'मुट्ठी', g: 'ग्राम', ml: 'मिली', l: 'लीटर', bottle: 'बोतल',
};
const UNIT_EN: Record<string, string> = { katori: 'bowl', tbsp: 'tablespoon', tsp: 'teaspoon' };
const unitWord = (unit: string, lang: Lang) => (lang === 'hi' ? UNIT_HI[unit] ?? unit : lang === 'en' ? UNIT_EN[unit] ?? unit : unit);
const MEAL: Record<Lang, Record<string, string>> = {
  en: { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snacks: 'snacks' },
  hl: { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snacks: 'snacks' },
  hi: { breakfast: 'नाश्ते', lunch: 'दोपहर के खाने', dinner: 'रात के खाने', snacks: 'स्नैक्स' },
};
const MOVE_HI: Record<string, string> = {
  walk: 'वॉक', run: 'दौड़', cycling: 'साइकिलिंग', swim: 'तैराकी', yoga: 'योग', gym: 'जिम',
  pushup: 'पुशअप', squat: 'स्क्वाट', pullup: 'पुलअप', curl: 'कर्ल', press: 'प्रेस', lunge: 'लंज', plank: 'प्लैंक', situp: 'सिटअप',
};

const t3 = (lang: Lang, en: string, hl: string, hi: string) => (lang === 'en' ? en : lang === 'hl' ? hl : hi);

export const PHRASE = {
  cancel: { en: 'Okay, cancelled.', hl: 'Theek hai, cancel kar diya.', hi: 'ठीक है, रद्द कर दिया।' },
  undo: { en: 'Removed the last entry.', hl: 'Last entry hata di.', hi: 'आखिरी एंट्री हटा दी।' },
  bye: { en: 'No problem! Just speak up whenever you need me.', hl: 'Koi baat nahi! Jab zarurat ho, bas bol dena.', hi: 'कोई बात नहीं! जब ज़रूरत हो, बस बोल देना।' },
  unknown: {
    en: 'I didn\'t catch that. Try something like: "2 rotis and a bowl of dal".',
    hl: 'Samajh nahi aaya. Jaise bolein: "2 roti aur ek katori dal".',
    hi: 'समझ नहीं आया। ऐसे बोलिए: "दो रोटी और एक कटोरी दाल"।',
  },
  error: { en: 'Something went wrong. Please try again.', hl: 'Kuch gadbad ho gayi, dobara try karein.', hi: 'कुछ गड़बड़ हो गई, दोबारा कोशिश कीजिए।' },
} as const;

const itemText = (i: ParsedItem, lang: Lang) => {
  const q = qtyWord(i.qty ?? 1, lang);
  const unit = i.unit && i.unit !== 'piece' ? ` ${unitWord(i.unit, lang)}` : '';
  return `${q}${unit} ${lang === 'hi' ? i.nameHi ?? i.name : i.name}`;
};

export function confirmText(p: Extract<Parsed, { intent: 'log_food' }>, lang: Lang): string {
  const kcal = Math.round(p.items.reduce((s, i) => s + (i.kcal ?? 0), 0));
  const list = p.items.map((i) => itemText(i, lang)).join(lang === 'hi' ? ' और ' : ', ');
  const meal = MEAL[lang][p.meal];
  return t3(lang,
    `${list}. That's ${kcal} calories. Add it to ${meal}? Say yes or no.`,
    `${list}. Total ${kcal} calories. ${meal} mein add kar du? Haan ya nahi bolein.`,
    `${list}। कुल ${kcal} कैलोरी। ${meal} में जोड़ दूँ? हाँ या नहीं बोलिए।`);
}

export function askAgainText(i: ParsedItem, lang: Lang): string {
  const [a, b] = i.alternatives;
  if (!i.foodId) return t3(lang, `I couldn't find "${i.raw}" in my food list. Please say it again.`, `"${i.raw}" mere database mein nahi mila. Dobara bolein.`, `"${i.raw}" मुझे डेटाबेस में नहीं मिला। दोबारा बोलिए।`);
  const name = (x: { id: string; name: string }) => x.name;
  if (b) return t3(lang, `I'm not sure about "${i.raw}". ${name(a)} or ${name(b)}? Please say it again.`, `Mujhe "${i.raw}" pakka samajh nahi aaya. ${name(a)} ya ${name(b)}? Dobara bolein.`, `मुझे "${i.raw}" पक्का समझ नहीं आया। ${name(a)} या ${name(b)}? दोबारा बोलिए।`);
  return t3(lang, `Did you mean ${name(a)}? Please say the full name again.`, `Kya aap ${name(a)} keh rahe hain? Dobara poora naam bolein.`, `क्या आप ${name(a)} कह रहे हैं? पूरा नाम दोबारा बोलिए।`);
}

/** Foods that were not understood, said before the confirmation for the ones that were. */
export function skippedText(bad: ParsedItem[], lang: Lang): string {
  const names = bad.map((b) => `"${b.raw}"`).join(', ');
  return t3(lang, `I couldn't find ${names} in my food list, so I'm skipping it.`, `${names} mere database mein nahi mila, usse chhod raha hu.`, `${names} मेरे डेटाबेस में नहीं मिला, इसे छोड़ रहा हूँ।`);
}

const entryText = (e: Entry, lang: Lang) => {
  const unit = e.unit !== 'piece' ? ` ${unitWord(e.unit, lang)}` : '';
  return `${qtyWord(e.qty, lang)}${unit} ${lang === 'hi' ? e.nameHi ?? e.name : e.name}`;
};

/** "What did I eat?": read straight from the log, for one meal if named, else the whole day. Nothing is guessed. */
export function diaryText(d: Diary, meal: Meal | undefined, lang: Lang): string {
  const meals = (meal ? [meal] : MEALS).filter((m) => d.meals[m].length);
  if (!meals.length) {
    if (!meal) return t3(lang, 'Nothing logged yet today.', 'Aaj abhi tak kuch log nahi hua.', 'आज अभी तक कुछ दर्ज नहीं हुआ।');
    return t3(lang, `Nothing logged for ${MEAL.en[meal]} yet today.`, `Aaj ${MEAL.hl[meal]} mein abhi tak kuch log nahi hua.`, `आज ${MEAL.hi[meal]} में अभी तक कुछ दर्ज नहीं हुआ।`);
  }
  const label = (m: Meal) => t3(lang, `For ${MEAL.en[m]}`, `${MEAL.hl[m]} mein`, `${MEAL.hi[m]} में`);
  const parts = meals.map((m) => `${label(m)}: ${d.meals[m].map((e) => entryText(e, lang)).join(', ')}`);
  const kcal = Math.round(meals.reduce((s, m) => s + d.meals[m].reduce((a, e) => a + e.kcal, 0), 0));
  return `${parts.join(lang === 'hi' ? '। ' : '. ')}${t3(lang, `. ${kcal} calories in total.`, `. Total ${kcal} calories.`, `। कुल ${kcal} कैलोरी।`)}`;
}

export function remainingText(d: Diary, lang: Lang): string {
  const k = Math.round(d.remaining.kcal);
  const p = Math.round(d.remaining.protein);
  if (lang === 'hi') {
    const cal = k >= 0 ? `आज ${k} कैलोरी बची हैं` : `आप सीमा से ${-k} कैलोरी ऊपर हैं`;
    return `${cal}। प्रोटीन ${p >= 0 ? `${p} ग्राम बाकी है` : `${-p} ग्राम ज़्यादा हो गया`}।`;
  }
  if (lang === 'hl') {
    const cal = k >= 0 ? `Aaj ${k} calories bachi hain` : `Aap limit se ${-k} calories upar hain`;
    return `${cal}. Protein ${p >= 0 ? `${p} gram baaki hai` : `${-p} gram zyada ho gaya`}.`;
  }
  const cal = k >= 0 ? `You have ${k} calories left today` : `You're ${-k} calories over your target`;
  return `${cal}. Protein: ${p >= 0 ? `${p} grams to go` : `${-p} grams over`}.`;
}

export function loggedText(p: Parsed, d: Diary, lang: Lang): string {
  switch (p.intent) {
    case 'log_water':
      return t3(lang, `Added ${p.ml} ml of water. ${d.water_ml} ml so far today.`, `${p.ml} ml paani add kar diya. Aaj ka total ${d.water_ml} ml.`, `${p.ml} मिली पानी जोड़ दिया। आज कुल ${d.water_ml} मिली।`);
    case 'log_exercise':
      if (p.kind === 'cardio') {
        return t3(lang,
          `Logged ${p.name}, ${p.minutes} minutes, about ${p.kcal} calories burned.`,
          `${p.name} ${p.minutes} minute, lagbhag ${p.kcal} calories burn. Add kar diya.`,
          `${MOVE_HI[p.name] ?? p.name} ${p.minutes} मिनट, लगभग ${p.kcal} कैलोरी जलीं। जोड़ दिया।`);
      }
      return t3(lang, `Logged ${p.name}: ${p.sets} sets of ${p.reps} reps.`, `${p.name}: ${p.sets} set, ${p.reps} reps add kar diye.`, `${MOVE_HI[p.name] ?? p.name}: ${p.sets} सेट, ${p.reps} रेप्स जोड़ दिए।`);
    default:
      return `${t3(lang, 'Added.', 'Add kar diya.', 'जोड़ दिया।')} ${remainingText(d, lang)}`;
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

/** The AI's estimate for a food that is not in the list, read back before it is added (haan / nahi). */
export function estimateOfferText(f: { name: string; unit: string; grams: number; kcal: number; protein: number; carbs: number; fat: number }, lang: Lang): string {
  const per = `1 ${f.unit} (${Math.round(f.grams)} g)`;
  const nums = `${Math.round(f.kcal)} kcal, ${Math.round(f.protein)} g protein, ${Math.round(f.carbs)} g carbs, ${Math.round(f.fat)} g fat`;
  return t3(lang,
    `I don't have ${f.name} in my food list. My estimate for ${per}: ${nums}. Add it to your foods and log it? Say yes or no.`,
    `${f.name} mere food list mein nahi hai. Mera andaza, ${per}: ${nums}. Ise apne foods mein jodkar log kar doon? Haan ya nahi boliye.`,
    `${f.name} मेरी फूड लिस्ट में नहीं है। मेरा अंदाज़ा, ${per}: ${nums}। इसे आपके फूड्स में जोड़कर लॉग कर दूँ? हाँ या नहीं बोलिए।`);
}

export function foodSkippedText(lang: Lang): string {
  return t3(lang, "Okay, I won't add it. You can add foods by hand in the Foods tab.", 'Theek hai, nahi jodunga. Foods tab mein aap khud bhi jod sakte hain.', 'ठीक है, नहीं जोड़ूँगा। Foods टैब में आप खुद भी जोड़ सकते हैं।');
}

export function bodyFatSavedText(bf: number, t: { ffmi: number; ffmi_normalized: number; lean_mass_kg: number } | null, lang: Lang): string {
  const more = t
    ? t3(lang, ` Your FFMI is ${t.ffmi} (normalised ${t.ffmi_normalized}) and lean mass ${t.lean_mass_kg} kg, now from your number instead of an estimate.`,
        ` Aapka FFMI ${t.ffmi} (normalised ${t.ffmi_normalized}) aur lean mass ${t.lean_mass_kg} kilo hai, ab aapke number se, andaze se nahi.`,
        ` आपका FFMI ${t.ffmi} (normalised ${t.ffmi_normalized}) और lean mass ${t.lean_mass_kg} किलो है, अब आपके नंबर से, अंदाज़े से नहीं।`)
    : t3(lang, ' It will be used once your setup is complete.', ' Setup poora hone par ye use hoga.', ' सेटअप पूरा होने पर यह इस्तेमाल होगा।');
  return t3(lang, `Saved: body fat ${bf}%.${more}`, `Save kar liya: body fat ${bf}%.${more}`, `सेव कर लिया: बॉडी फैट ${bf}%।${more}`);
}
