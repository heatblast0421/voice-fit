import type { ExerciseId } from '../events';
import { LM } from '../pose/geometry';
import { line } from '../coach/lines';
import { JumpingJackAnalyzer } from './jumpingJack';
import { LungeAnalyzer } from './lunge';
import { PlankAnalyzer } from './plank';
import { PushupAnalyzer } from './pushup';
import { SquatAnalyzer } from './squat';
import type { Analyzer, ExerciseInfo } from './types';

const BODY = [LM.lShoulder, LM.rShoulder, LM.lHip, LM.rHip, LM.lKnee, LM.rKnee, LM.lAnkle, LM.rAnkle];

export const EXERCISES: Record<ExerciseId, ExerciseInfo> = {
  squat: {
    id: 'squat',
    name: 'Squats',
    view: 'side',
    kind: 'reps',
    blurb: 'Legs and glutes',
    setupText: 'Place the phone side-on, about 2 m away. Whole body in view.',
    setupHint: line(
      'Place your phone to your side, about two meters away, so I can see your whole body.',
      'Phone ko side mein rakho, 2 meter door. Poora body dikhna chahiye.',
      'फ़ोन को साइड में रखो, दो मीटर दूर। पूरा बॉडी दिखना चाहिए।',
    ),
    required: BODY,
    points: ['Feet about shoulder-width apart', 'Sit back as if onto a chair, chest up', 'Stand all the way up to finish each rep'],
    easierName: 'Chair squats',
  },
  pushup: {
    id: 'pushup',
    name: 'Push-ups',
    view: 'side',
    kind: 'reps',
    blurb: 'Chest, arms and core',
    setupText: 'Put the phone on the floor, side-on, about 2 m away.',
    setupHint: line(
      'Put your phone on the floor to your side, about two meters away, so I can see you from head to feet.',
      'Phone zameen pe side mein rakho, 2 meter door. Sir se pair tak dikhna chahiye.',
      'फ़ोन ज़मीन पे साइड में रखो, दो मीटर दूर। सिर से पैर तक दिखना चाहिए।',
    ),
    required: [LM.lShoulder, LM.rShoulder, LM.lElbow, LM.rElbow, LM.lWrist, LM.rWrist, LM.lHip, LM.rHip, LM.lAnkle, LM.rAnkle],
    points: ['Hands just wider than your shoulders', 'Body in one straight line, glutes tight', 'Chest to about a fist from the floor, then push all the way up'],
    easierName: 'Knee push-ups',
  },
  lunge: {
    id: 'lunge',
    name: 'Lunges',
    view: 'side',
    kind: 'reps',
    blurb: 'Legs and balance',
    setupText: 'Stand side-on, about 2 m away. One foot forward, one back.',
    setupHint: line(
      'Stand side-on, about two meters away. One foot forward, one foot back.',
      'Side mein khade ho jao, 2 meter door. Ek pair aage, ek peeche.',
      'साइड में खड़े हो जाओ, दो मीटर दूर। एक पैर आगे, एक पीछे।',
    ),
    required: BODY,
    points: ['Take a big step, one foot forward, one back', 'Lower your back knee toward the floor, stand tall', 'Push back up to standing between reps'],
    easierName: 'Short lunges',
  },
  jumping_jack: {
    id: 'jumping_jack',
    name: 'Jumping jacks',
    view: 'front',
    kind: 'reps',
    blurb: 'Cardio warm-up',
    setupText: 'Face the camera, about 2 m away. Arms and feet in view.',
    setupHint: line(
      'Face the camera, about two meters away, with your arms and feet in view.',
      'Camera ki taraf mooh karo, 2 meter door. Haath aur pair dikhne chahiye.',
      'कैमरा की तरफ़ मुँह करो, दो मीटर दूर। हाथ और पैर दिखने चाहिए।',
    ),
    required: [...BODY, LM.lWrist, LM.rWrist, LM.nose],
    points: ['Reach your hands all the way overhead', 'Land with feet just past your shoulders', 'Land softly on the balls of your feet'],
    easierName: 'Step jacks',
  },
  plank: {
    id: 'plank',
    name: 'Plank',
    view: 'side',
    kind: 'hold',
    blurb: 'Core strength',
    setupText: 'Put the phone on the floor, side-on. Head to feet in view.',
    setupHint: line(
      'Put your phone on the floor to your side, so I can see you from head to feet.',
      'Phone zameen pe side mein rakho. Sir se pair tak dikhna chahiye.',
      'फ़ोन ज़मीन पे साइड में रखो। सिर से पैर तक दिखना चाहिए।',
    ),
    required: [LM.lShoulder, LM.rShoulder, LM.lHip, LM.rHip, LM.lAnkle, LM.rAnkle],
    points: ['Elbows under your shoulders', 'One straight line from head to heels', 'Squeeze your glutes and keep breathing'],
    easierName: 'Short plank',
  },
};

/** Order used when the user says "next" in single-exercise mode. */
export const ORDER: ExerciseId[] = ['squat', 'pushup', 'lunge', 'jumping_jack', 'plank'];

export function nextExercise(id: ExerciseId): ExerciseId {
  return ORDER[(ORDER.indexOf(id) + 1) % ORDER.length];
}

export function createAnalyzer(id: ExerciseId): Analyzer {
  switch (id) {
    case 'squat':
      return new SquatAnalyzer();
    case 'pushup':
      return new PushupAnalyzer();
    case 'lunge':
      return new LungeAnalyzer();
    case 'jumping_jack':
      return new JumpingJackAnalyzer();
    case 'plank':
      return new PlankAnalyzer();
  }
}
