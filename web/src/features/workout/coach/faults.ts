import type { ExerciseId, FaultId } from '../events';
import { line, type Line } from './lines';

// What the coach says about each fault, per exercise. Sources and the full
// reasoning are in docs/coaching-rules.md. In short:
// - cue: 2-7 words, external focus where possible ("push the floor away"),
//   because external-focus cues beat body-part cues (Chua et al. 2021 meta-analysis).
// - why: one plain sentence on what goes wrong and why it matters; spoken only
//   when the fault persists after the first cue (escalation), and shown on screen.
// - severity: 'safety' faults are voiced on the first confident rep; 'form'
//   faults need 2 of the last 3 reps (persistence gating, to avoid false alarms).
// We deliberately never voice "knees past toes" (a myth, Fry 2003), lower-back
// rounding (no spine points, weak evidence), knee cave or elbow flare from a
// side view (not measurable in 2D from that angle), or landing force.

export type Severity = 'safety' | 'form';

export interface FaultCopy {
  severity: Severity;
  cue: Line;
  why: Line;
  screen: string; // short English text for the on-screen cue
  screenWhy: string; // English explanation shown under it
}

const C = (
  severity: Severity,
  screen: string,
  screenWhy: string,
  cue: Line,
  why: Line,
): FaultCopy => ({ severity, screen, screenWhy, cue, why });

type Table = Partial<Record<FaultId, FaultCopy>>;

const SQUAT: Table = {
  shallow: C(
    'form',
    'Sit a little lower',
    'Going deeper works your legs through their full range.',
    line('Sit a little lower.', 'Thoda aur neeche baitho.', 'थोड़ा और नीचे बैठो।'),
    line(
      "You're stopping a bit high. Reach back as if sitting on a chair, it works your legs through their full range.",
      'Aap thoda upar ruk rahe ho. Jaise chair pe baith rahe ho, waise peeche jao, isse legs ki full range kaam karti hai.',
      'आप थोड़ा ऊपर रुक रहे हो। जैसे चेयर पे बैठ रहे हो, वैसे पीछे जाओ, इससे लेग्स की फ़ुल रेंज काम करती है।',
    ),
  ),
  torso_lean: C(
    'form',
    'Chest up',
    'Leaning far forward shifts the work away from your legs.',
    line('Chest up, show me your shirt.', 'Chest upar, shirt dikhao.', 'चेस्ट ऊपर, शर्ट दिखाओ।'),
    line(
      "You're folding forward a lot. Keep your chest proud, as if showing the logo on your shirt, so your legs do the work.",
      'Aap bahut aage jhuk rahe ho. Chest upar rakho, jaise shirt ka logo dikha rahe ho, taaki kaam legs karein.',
      'आप बहुत आगे झुक रहे हो। चेस्ट ऊपर रखो, जैसे शर्ट का लोगो दिखा रहे हो, ताकि काम लेग्स करें।',
    ),
  ),
  no_lockout: C(
    'form',
    'Stand all the way up',
    'A rep only counts when you finish standing tall.',
    line('Stand all the way up.', 'Poora seedha khade ho jao.', 'पूरा सीधा खड़े हो जाओ।'),
    line(
      'That one did not count. Push the floor away until you are standing tall, then go down again.',
      'Woh rep count nahi hua. Zameen ko push karke poora seedha khade ho, phir neeche jao.',
      'वो रेप काउंट नहीं हुआ। ज़मीन को पुश करके पूरा सीधा खड़े हो, फिर नीचे जाओ।',
    ),
  ),
};

const PUSHUP: Table = {
  hips_sag: C(
    'form',
    'Hips up: one straight line',
    'When the hips drop, your core switches off and your lower back takes over.',
    line('Squeeze your glutes, straight line.', 'Glutes tight, body seedhi line mein.', 'ग्लूट्स टाइट, बॉडी सीधी लाइन में।'),
    line(
      'Your hips are dropping, so your core switches off and your lower back takes over. Squeeze your glutes and keep one line from head to heels.',
      'Aapke hips neeche gir rahe hain, isse core kaam nahi karta aur lower back pe load aata hai. Glutes tight karo, sir se edi tak ek seedhi line.',
      'आपके हिप्स नीचे गिर रहे हैं, इससे कोर काम नहीं करता और लोअर बैक पे लोड आता है। ग्लूट्स टाइट करो, सिर से एड़ी तक एक सीधी लाइन।',
    ),
  ),
  hips_pike: C(
    'form',
    'Hips down into a line',
    'Hips up high takes work away from your chest and arms.',
    line('Hips down, one straight line.', 'Hips neeche, ek seedhi line.', 'हिप्स नीचे, एक सीधी लाइन।'),
    line(
      'Your hips are up high, which takes work away from your chest and arms. Bring them down into one straight line.',
      'Aapke hips upar hain, isse chest aur arms ka kaam kam ho jaata hai. Hips neeche laake seedhi line banao.',
      'आपके हिप्स ऊपर हैं, इससे चेस्ट और आर्म्स का काम कम हो जाता है। हिप्स नीचे लाके सीधी लाइन बनाओ।',
    ),
  ),
  shallow: C(
    'form',
    'Lower your chest more',
    'Going lower works your chest through its full range.',
    line('Chest closer to the floor.', 'Chest zameen ke paas lao.', 'चेस्ट ज़मीन के पास लाओ।'),
    line(
      "You're stopping a bit high. Lower until your chest is about a fist from the floor, it works your chest much more.",
      'Aap thoda upar ruk rahe ho. Chest ko zameen se ek mutthi tak neeche lao, isse chest zyada kaam karti hai.',
      'आप थोड़ा ऊपर रुक रहे हो। चेस्ट को ज़मीन से एक मुट्ठी तक नीचे लाओ, इससे चेस्ट ज़्यादा काम करती है।',
    ),
  ),
  no_lockout: C(
    'form',
    'Push all the way up',
    'A rep only counts when your arms are straight at the top.',
    line('Push the floor all the way away.', 'Zameen ko poora push karo.', 'ज़मीन को पूरा पुश करो।'),
    line(
      'That one did not count. Push the floor all the way away until your arms are straight, then go down again.',
      'Woh rep count nahi hua. Zameen ko tab tak push karo jab tak arms seedhe na ho jaayein, phir neeche jao.',
      'वो रेप काउंट नहीं हुआ। ज़मीन को तब तक पुश करो जब तक आर्म्स सीधे न हो जाएँ, फिर नीचे जाओ।',
    ),
  ),
};

const LUNGE: Table = {
  shallow: C(
    'form',
    'Sink a bit lower',
    'Lowering the back knee works the front leg through its full range.',
    line('Back knee toward the floor.', 'Peeche wala knee zameen ki taraf.', 'पीछे वाला नी ज़मीन की तरफ़।'),
    line(
      "You're not going very deep. Sink until your back knee is close to the floor, it works your legs through their full range.",
      'Aap zyada neeche nahi ja rahe. Peeche wala knee zameen ke paas tak lao, isse legs ki full range kaam karti hai.',
      'आप ज़्यादा नीचे नहीं जा रहे। पीछे वाला नी ज़मीन के पास तक लाओ, इससे लेग्स की फ़ुल रेंज काम करती है।',
    ),
  ),
  torso_lean: C(
    'form',
    'Stand tall through the chest',
    'Folding forward a lot makes balance harder and shifts the work.',
    line('Head up to the ceiling.', 'Sir upar ki taraf, seedhe raho.', 'सिर ऊपर की तरफ़, सीधे रहो।'),
    line(
      "You're folding forward a lot. Stand tall, think of your head reaching to the ceiling, it helps your balance.",
      'Aap bahut aage jhuk rahe ho. Seedhe raho, jaise sir chhat ko chhoo raha ho, isse balance better hota hai.',
      'आप बहुत आगे झुक रहे हो। सीधे रहो, जैसे सिर छत को छू रहा हो, इससे बैलेंस बेहतर होता है।',
    ),
  ),
  no_lockout: C(
    'form',
    'Come all the way up',
    'A rep only counts when you return to standing.',
    line('Come all the way up.', 'Poora upar aao.', 'पूरा ऊपर आओ।'),
    line(
      'That one did not count. Push back up until you are standing tall between reps.',
      'Woh rep count nahi hua. Har rep ke beech poora seedha khade ho jao.',
      'वो रेप काउंट नहीं हुआ। हर रेप के बीच पूरा सीधा खड़े हो जाओ।',
    ),
  ),
};

const JACK: Table = {
  one_leg: C(
    'form',
    'Jump both feet out',
    'Only one foot moved, so that rep did not count.',
    line('Both feet out together.', 'Dono pair saath mein bahar.', 'दोनों पैर साथ में बाहर।'),
    line(
      'Only one foot is moving, so that does not count. Jump both feet out at the same time and swing both arms up.',
      'Sirf ek pair hil raha hai, isliye rep count nahi hua. Dono pair ek saath bahar kudao aur dono haath upar le jao.',
      'सिर्फ़ एक पैर हिल रहा है, इसलिए रेप काउंट नहीं हुआ। दोनों पैर एक साथ बाहर कुदाओ और दोनों हाथ ऊपर ले जाओ।',
    ),
  ),
  arms_low: C(
    'form',
    'Hands all the way up',
    'Reaching fully overhead gets more of your body working.',
    line('Hands meet overhead.', 'Haath upar milao.', 'हाथ ऊपर मिलाओ।'),
    line(
      'Your arms are stopping low. Reach all the way up so your hands nearly meet overhead, it gets more of your body working.',
      'Aapke haath neeche ruk rahe hain. Poora upar le jao, haath sir ke upar milne chahiye, isse poori body kaam karti hai.',
      'आपके हाथ नीचे रुक रहे हैं। पूरा ऊपर ले जाओ, हाथ सिर के ऊपर मिलने चाहिए, इससे पूरी बॉडी काम करती है।',
    ),
  ),
  legs_narrow: C(
    'form',
    'Feet a bit wider',
    'A wider jump raises your heart rate more.',
    line('Feet past your shoulders.', 'Pair thode aur chaude.', 'पैर थोड़े और चौड़े।'),
    line(
      'Your feet are staying close together. Jump them out just past shoulder width, it raises your heart rate more.',
      'Aapke pair zyada nahi khul rahe. Kandhon se thoda zyada chauda kholo, isse heart rate zyada badhti hai.',
      'आपके पैर ज़्यादा नहीं खुल रहे। कंधों से थोड़ा ज़्यादा चौड़ा खोलो, इससे हार्ट रेट ज़्यादा बढ़ती है।',
    ),
  ),
};

const PLANK: Table = {
  hips_sag: C(
    'form',
    'Hips up: one straight line',
    'Sagging hips put the work on your lower back instead of your core.',
    line('Squeeze your glutes, ribs down.', 'Glutes tight, pet andar.', 'ग्लूट्स टाइट, पेट अंदर।'),
    line(
      'Your hips are sinking, which puts the work on your lower back instead of your abs. Squeeze your glutes and pull your belly in.',
      'Aapke hips neeche ja rahe hain, isse abs ki jagah lower back pe load aata hai. Glutes tight karo aur pet andar khincho.',
      'आपके हिप्स नीचे जा रहे हैं, इससे एब्स की जगह लोअर बैक पे लोड आता है। ग्लूट्स टाइट करो और पेट अंदर खींचो।',
    ),
  ),
  hips_pike: C(
    'form',
    'Hips down into a line',
    'Hips up high makes the plank easier than it should be.',
    line('Hips down, one straight line.', 'Hips neeche, seedhi line.', 'हिप्स नीचे, सीधी लाइन।'),
    line(
      'Your hips are a bit high, which makes the plank easier than it should be. Lower them into one straight line.',
      'Aapke hips thode upar hain, isse plank aasan ho jaata hai. Unhe neeche laake seedhi line banao.',
      'आपके हिप्स थोड़े ऊपर हैं, इससे प्लैंक आसान हो जाता है। उन्हें नीचे लाके सीधी लाइन बनाओ।',
    ),
  ),
};

const TABLES: Record<ExerciseId, Table> = {
  squat: SQUAT,
  pushup: PUSHUP,
  lunge: LUNGE,
  jumping_jack: JACK,
  plank: PLANK,
};

/** Copy for a fault on an exercise; falls back to generic copy if missing. */
export function faultCopy(exercise: ExerciseId, fault: FaultId): FaultCopy {
  const c = TABLES[exercise][fault];
  if (c) return c;
  return C(
    'form',
    'Check your form',
    'Something in that rep looked off.',
    line('Check your form.', 'Form check karo.', 'फ़ॉर्म चेक करो।'),
    line('Something in that rep looked off. Slow down and follow the setup.', 'Woh rep thoda off tha. Dheere karo.', 'वो रेप थोड़ा ऑफ़ था। धीरे करो।'),
  );
}

/** Order to pick between faults seen together: safety first, then the root cause. */
export const FAULT_PRIORITY: FaultId[] = ['hips_sag', 'hips_pike', 'torso_lean', 'shallow', 'no_lockout', 'one_leg', 'arms_low', 'legs_narrow'];

/** Pre-set cue for things the camera cannot measure (said once per set). */
export const PRESET_CUES: Partial<Record<ExerciseId, Line>> = {
  jumping_jack: line(
    'Land quietly on the balls of your feet, with soft knees.',
    'Pairon ke aage wale hisse pe halke se land karo, knees thode mode rakho.',
    'पैरों के आगे वाले हिस्से पे हल्के से लैंड करो, नीज़ थोड़े मोड़ के रखो।',
  ),
  plank: line(
    'Elbows under shoulders, squeeze your glutes, and keep breathing.',
    'Elbows kandhon ke neeche, glutes tight, aur saans lete raho.',
    'एल्बोज़ कंधों के नीचे, ग्लूट्स टाइट, और साँस लेते रहो।',
  ),
  pushup: line(
    'Hands just wider than shoulders, body in one straight line.',
    'Haath kandhon se thode chaude, body ek seedhi line mein.',
    'हाथ कंधों से थोड़े चौड़े, बॉडी एक सीधी लाइन में।',
  ),
};
