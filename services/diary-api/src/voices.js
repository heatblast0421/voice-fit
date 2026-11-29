// A short, curated list of Sarvam voices for the picker (the full catalogue has 200+ ids).
// Only ids in this list are ever sent to Sarvam, so the browser cannot pick an arbitrary one.
// `lang` is the coach language the voice is offered for: 'hi' = Hinglish, 'en' = English.
const HINGLISH = [
  ['ritu_hi_conversation', 'Ritu', 'Hindi, conversational'],
  ['simran_hi_assistant', 'Simran', 'Hindi, assistant'],
  ['ishita_hi_numbers', 'Ishita', 'Hindi, reads numbers'],
  ['ritu_hi_medical', 'Ritu', 'Hindi, health'],
  ['roopa_hi_companion', 'Roopa', 'Hindi, companion'],
  ['shalini_hi_companion', 'Shalini', 'Hindi, companion'],
  ['sanchita_hi_assistant', 'Sanchita', 'Hindi, assistant'],
  ['kavya_hi_conversational', 'Kavya', 'Hindi, conversational'],
  ['rahul_hi_conversational', 'Rahul', 'Hindi, conversational'],
  ['amit_hi_conversational', 'Amit', 'Hindi, conversational'],
  ['kabir_hi_conversational', 'Kabir', 'Hindi, conversational'],
  ['shubh_enhi_companion', 'Shubh', 'Hinglish, companion'],
  ['ishita_enhi_companion', 'Ishita', 'Hinglish, companion'],
];
const ENGLISH = [
  ['ritu_en_medical', 'Ritu', 'English, health'],
  ['ritu_en_edtech', 'Ritu', 'English, teacher'],
  ['simran_en_conversation', 'Simran', 'English, conversational'],
  ['sanchita_en_companion', 'Sanchita', 'English, companion'],
  ['shalini_en_companion', 'Shalini', 'English, companion'],
  ['ishita_en_customer', 'Ishita', 'English, assistant'],
  ['amelia_en_conversational', 'Amelia', 'English, conversational'],
  ['sophia_en_conversational', 'Sophia', 'English, conversational'],
  ['dev_en_conversational', 'Dev', 'English, conversational'],
  ['deven_en_conversation', 'Deven', 'English, conversational'],
  ['shubh_en_narration_gentle', 'Shubh', 'English, calm'],
];
export const VOICES = [
  ...HINGLISH.map(([id, label, description]) => ({ id, label, description, lang: 'hi' })),
  ...ENGLISH.map(([id, label, description]) => ({ id, label, description, lang: 'en' })),
];
/** The voice each coach language starts with: Ritu in both. */
export const DEFAULT_VOICE = { hi: 'ritu_hi_conversation', en: 'ritu_en_medical' };

const IDS = new Set(VOICES.map((v) => v.id));

// Plain speaker names that the older bulbul:v3 model accepts.
const V3 = new Set([
  'aditya', 'ritu', 'ashutosh', 'priya', 'neha', 'rahul', 'pooja', 'rohan', 'simran', 'kavya', 'amit', 'dev', 'ishita',
  'shreya', 'ratan', 'varun', 'manan', 'sumit', 'roopa', 'kabir', 'aayan', 'shubh', 'advait', 'anand', 'tanya', 'tarun',
  'sunny', 'mani', 'gokul', 'vijay', 'shruti', 'suhani', 'mohit', 'kavitha', 'rehan', 'soham', 'rupali',
]);

/** Speaking speed for Sarvam: the request, else SARVAM_PACE, else 1.2 (its default of 1.0 sounded slow). Kept in a sane range. */
export function paceFor(requested, env = process.env) {
  const n = Number(requested) || Number(env.SARVAM_PACE) || 1.2;
  return Math.min(1.6, Math.max(0.7, Math.round(n * 100) / 100));
}

/**
 * The speaker to send for this model, or undefined to let Sarvam choose.
 * A requested id wins, then the SARVAM_SPEAKER default, and anything not on the list is ignored.
 * The older v3 model uses plain names ("ritu"), so a v4 id is reduced to its name when v3 knows it.
 */
export function speakerFor(model, requested, env = process.env) {
  const id = IDS.has(requested) ? requested : IDS.has(env.SARVAM_SPEAKER) ? env.SARVAM_SPEAKER : undefined;
  if (!id) return undefined;
  if (model === 'bulbul:v3') {
    const name = id.split('_')[0];
    return V3.has(name) ? name : undefined;
  }
  return id;
}
