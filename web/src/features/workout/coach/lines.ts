import type { FramingHint } from '../events';

// Everything the coach SAYS, in English (default) and Hinglish.
// Hinglish = everyday Hindi-English mix, never formal Hindi. `roman` is the
// Hinglish in Latin letters (shown on screen / for non-Hindi voices); `dev` is
// the same Hinglish in Devanagari, which the Hindi voice pronounces naturally.
// Coach lines avoid the command words (start, pause, next...) where possible;
// the echo filter removes the rest.
export interface Line {
  en: string;
  roman: string;
  dev: string;
}

export const line = (en: string, roman: string, dev: string): Line => ({ en, roman, dev });

export const FRAMING_LINES: Record<FramingHint, Line> = {
  no_person: line('Step in front of the camera.', 'Camera ke saamne aao.', 'कैमरा के सामने आओ।'),
  step_back: line('Step back so I can see your whole body.', 'Thoda peeche jao, poora body dikhna chahiye.', 'थोड़ा पीछे जाओ, पूरा बॉडी दिखना चाहिए।'),
  turn_side: line('Turn sideways to the camera.', 'Side mein ghoom jao.', 'साइड में घूम जाओ।'),
  face_camera: line('Face the camera.', 'Camera ki taraf mooh karo.', 'कैमरा की तरफ़ मुँह करो।'),
};

export const LINES = {
  welcome: line(
    "Hi, I'm your Bolo Fit coach. Tell me what workout you want.",
    'Hi, main aapka Bolo Fit coach hoon. Batao, aaj kaunsa workout karna hai?',
    'हाय, मैं आपका बोलो फ़िट कोच हूँ। बताओ, आज कौनसा वर्कआउट करना है?',
  ),
  ready: line("You're in frame. Let's go!", 'Badhiya, aap frame mein ho. Chaliye!', 'बढ़िया, आप फ़्रेम में हो। चलिए!'),
  paused: line('Paused. Say resume when you are ready.', 'Ruk gaye. Jab tayyar ho, resume bolo.', 'रुक गए। जब तैयार हो, रिज़्यूम बोलो।'),
  resumed: line('Back to it.', 'Phir se karte hain.', 'फिर से करते हैं।'),
  easier: line("Okay, I'll make it easier.", 'Theek hai, aasan version.', 'ठीक है, आसान वर्ज़न।'),
  plankDone: line('Great hold! Plank complete.', 'Shabaash! Plank poora hua.', 'शाबाश! प्लैंक पूरा हुआ।'),
  good: line('Good rep.', 'Badhiya.', 'बढ़िया।'),
  langSwitched: line("Okay, I'll speak English.", 'Theek hai, ab main Hinglish mein bolunga.', 'ठीक है, अब मैं हिंग्लिश में बोलूँगा।'),
  // Safety lines: wording follows the American Heart Association stop list and
  // "coach, not a medical device" language (docs/coaching-rules.md, section S).
  redFlag: line(
    "Stop now and sit down somewhere safe. If chest pain, pressure or dizziness doesn't settle in a few minutes, or comes with sweating, nausea or breathlessness, call 112 right away. Please don't exercise again today.",
    'Abhi ruk jaiye aur kahin safe baith jaiye. Agar chest pain, pressure ya chakkar kuch minute mein theek na ho, ya saath mein paseena, ulti jaisa ya saans phoolna ho, to turant 112 call kijiye. Aaj aur exercise mat kijiye.',
    'अभी रुक जाइए और कहीं सेफ़ बैठ जाइए। अगर चेस्ट पेन, प्रेशर या चक्कर कुछ मिनट में ठीक न हो, या साथ में पसीना, उल्टी जैसा या साँस फूलना हो, तो तुरंत 112 कॉल कीजिए। आज और एक्सरसाइज़ मत कीजिए।',
  ),
  pain: line(
    'Stopping this exercise. A mild muscle burn is normal, but anything sharp or in a joint is not. Say easier for a gentler version, or finish to stop.',
    'Yeh exercise rok rahe hain. Muscles mein halki jalan normal hai, par joint mein ya tez chubhan theek nahi. Gentle version ke liye easier boliye, ya finish boliye.',
    'ये एक्सरसाइज़ रोक रहे हैं। मसल्स में हल्की जलन नॉर्मल है, पर जॉइंट में या तेज़ चुभन ठीक नहीं। जेंटल वर्ज़न के लिए ईज़ियर बोलिए, या फ़िनिश बोलिए।',
  ),
  preCheck: line(
    "Quick check: if you have a heart condition, or a doctor has told you to limit exercise, check with them first. If anything feels wrong, just tell me and I'll stop.",
    'Ek quick check: agar heart ki problem hai, ya doctor ne exercise limit karne ko kaha hai, to pehle doctor se poochiye. Kuch bhi theek na lage to mujhe batao, main rok dunga.',
    'एक क्विक चेक: अगर हार्ट की प्रॉब्लम है, या डॉक्टर ने एक्सरसाइज़ लिमिट करने को कहा है, तो पहले डॉक्टर से पूछिए। कुछ भी ठीक न लगे तो मुझे बताओ, मैं रोक दूँगा।',
  ),
  leaveAsk: line(
    'Leave this workout? Say resume to keep going, or finish to leave.',
    'Workout chhodna hai? Jaari rakhne ke liye resume boliye, ya chhodne ke liye finish.',
    'वर्कआउट छोड़ना है? जारी रखने के लिए रिज़्यूम बोलिए, या छोड़ने के लिए फ़िनिश।',
  ),
  planReady: line('Say begin when you are ready.', 'Tayyar ho to begin bolo.', 'तैयार हो तो बिगिन बोलो।'),
} satisfies Record<string, Line>;
