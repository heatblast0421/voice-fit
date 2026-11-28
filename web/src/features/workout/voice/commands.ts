import type { ExerciseId } from '../events';

export type Command = 'START' | 'PAUSE' | 'NEXT' | 'EASIER' | 'DONE' | 'MENU';

export interface Parsed {
  command: Command | null;
  exercise: ExerciseId | null;
}

// Chrome's Hindi recognizer may return Devanagari or Roman script for the same
// word, so every entry lists both.
const COMMAND_WORDS: Record<Command, string[]> = {
  MENU: ['menu', 'main menu', 'go back', 'go home', 'home screen', 'back to menu', 'wapas', 'peeche jao', 'वापस', 'मेन्यू', 'मेनू'],
  DONE: ['finish', 'finished', 'done', 'end workout', 'quit', "that's it", 'bas', 'khatam', 'बस', 'खत्म', 'ख़त्म', 'फिनिश'],
  PAUSE: ['pause', 'stop', 'wait', 'hold on', 'ruko', 'ruk', 'ruk jao', 'रुको', 'रुक', 'रुक जाओ', 'स्टॉप', 'पॉज़', 'पॉज'],
  NEXT: ['next', 'skip', 'agla', 'agle', 'aage', 'अगला', 'अगले', 'आगे', 'नेक्स्ट', 'स्किप'],
  EASIER: ['easier', 'easy', 'make it easier', 'beginner', 'aasan', 'asaan', 'halka', 'आसान', 'हल्का', 'इज़ी', 'ईज़ी', 'ईजी'],
  START: ['start', 'begin', 'resume', 'continue', "let's go", 'lets go', 'shuru', 'chalo', 'शुरू', 'चलो', 'स्टार्ट', 'रिज़्यूम', 'बिगिन'],
};

const EXERCISE_WORDS: Record<ExerciseId, string[]> = {
  squat: ['squat', 'squats', 'स्क्वाट', 'स्क्वैट', 'स्क्वॉट', 'स्क्वाट्स', 'स्क्वैट्स', 'उठक बैठक'],
  pushup: ['push up', 'push ups', 'pushup', 'pushups', 'पुश अप', 'पुश अप्स', 'पुशअप', 'पुशअप्स', 'डंड'],
  lunge: ['lunge', 'lunges', 'लंज', 'लन्ज', 'लंजेस', 'लंजिस'],
  jumping_jack: ['jumping jack', 'jumping jacks', 'jacks', 'jack', 'जंपिंग जैक', 'जंपिंग जैक्स', 'जैक्स', 'जैक'],
  plank: ['plank', 'planks', 'प्लैंक', 'प्लांक', 'प्लेंक'],
};

// Checked in this order, so "ruko" wins over "chalo" if both appear.
const PRIORITY: Command[] = ['MENU', 'DONE', 'PAUSE', 'NEXT', 'EASIER', 'START'];

function normalize(s: string): string {
  return ' ' + s.toLowerCase().replace(/[.,!?।"'“”‘’\-]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
}

function hasWord(text: string, word: string): boolean {
  // Clean the phrase exactly like the transcript, so "can't" and "let's" match.
  return text.includes(normalize(word));
}

export function parseUtterance(raw: string): Parsed {
  const text = normalize(raw);
  let exercise: ExerciseId | null = null;
  for (const [id, words] of Object.entries(EXERCISE_WORDS) as [ExerciseId, string[]][]) {
    if (words.some((w) => hasWord(text, w))) {
      exercise = id;
      break;
    }
  }
  let command: Command | null = null;
  for (const c of PRIORITY) {
    if (COMMAND_WORDS[c].some((w) => hasWord(text, w))) {
      command = c;
      break;
    }
  }
  return { command, exercise };
}

// Warning signs to stop exercising at once (American Heart Association list):
// chest discomfort, dizziness, unusual breathlessness, racing or uneven heartbeat.
const RED_FLAG_WORDS = [
  'chest pain', 'chest hurts', 'chest is hurting', 'chest tight', 'chest pressure', 'seene mein dard', 'seene me dard',
  'chhati mein dard', 'सीने में दर्द', 'छाती में दर्द', 'dizzy', 'dizziness', 'lightheaded', 'light headed', 'faint',
  'chakkar', 'chakkar aa raha', 'चक्कर', 'behosh', 'बेहोश', "can't breathe", 'cannot breathe', 'can not breathe',
  'saans nahi', 'saans nahin', 'saans phool', 'साँस नहीं', 'सांस नहीं', 'साँस फूल', 'सांस फूल', 'heart racing',
  'heart is racing', 'palpitations', 'dil tez', 'दिल तेज़', 'दिल तेज',
];
const PAIN_WORDS = ['pain', 'hurts', 'hurting', 'it hurts', 'injured', 'injury', 'pulled', 'dard', 'दर्द', 'takleef', 'तकलीफ़', 'moch', 'मोच'];

/** Did the user report a symptom? Red flags are checked first. */
export function parseSymptom(raw: string): 'red_flag' | 'pain' | null {
  const text = normalize(raw);
  if (RED_FLAG_WORDS.some((w) => hasWord(text, w))) return 'red_flag';
  if (PAIN_WORDS.some((w) => hasWord(text, w))) return 'pain';
  return null;
}

/** "Speak Hinglish" / "Hindi mein bolo" / "switch to English" -> the coach language ("hi" = Hinglish). */
export function parseLanguageSwitch(raw: string): 'en' | 'hi' | null {
  const text = normalize(raw);
  const asks = /\s(speak|talk|switch|change|bolo|boliye|mein|me|में|बोलो|बोलिए)\s/.test(text);
  if (!asks) return null;
  if (/\s(hinglish|hindi|हिंग्लिश|हिंदी|हिन्दी)\s/.test(text)) return 'hi';
  if (/\s(english|angrezi|इंग्लिश|अंग्रेज़ी|अंग्रेजी)\s/.test(text)) return 'en';
  return null;
}

/** Try every alternative the recognizer offered; first one with a match wins. */
export function parseAlternatives(alternatives: string[]): Parsed & { heard: string } {
  for (const a of alternatives) {
    const p = parseUtterance(a);
    if (p.command || p.exercise) return { ...p, heard: a };
  }
  return { command: null, exercise: null, heard: alternatives[0] ?? '' };
}

/**
 * "My weight is 72" / "weight 72 kg" / "main 72 kilo ka hoon" / "mera wajan 72 hai"
 * -> 72, or null. Accepts only 30-200 kg, so a stray number never becomes a weight.
 */
export function parseWeight(raw: string): number | null {
  const text = normalize(raw);
  const mentions = /\s(weight|wajan|vajan|vazan|kilo|kilos|kg|kgs|kilogram|kilograms|वज़न|वजन|किलो|केजी)\s/.test(text);
  if (!mentions) return null;
  // "45 minute weight training workout" is a workout request, not a body weight.
  if (/\s(minute|minutes|min|mins|mint|मिनट|workout|reps|sets)\s/.test(text)) return null;
  const m = text.match(/\s(\d{2,3})(?:\s|$)/) ?? text.match(/\s(\d{2,3})(?:kg|kgs)\s/);
  if (!m) return null;
  const kg = Number(m[1]);
  return kg >= 30 && kg <= 200 ? kg : null;
}
