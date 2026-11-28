import { useEffect, useState } from 'react';
import { api } from '../diary/api';
import { voice } from '../voice';

const SAMPLE_HI = 'नमस्ते! मैं आपकी बोलो फिट कोच हूँ। आज आपने दो रोटी और एक कटोरी दाल खाई, कुल तीन सौ चालीस कैलोरी।';
const SAMPLE_MIX = 'Namaste! Main aapki Bolo Fit coach hoon. Aaj aapne do roti aur ek katori dal khayi, total 340 calories.';
const SPEEDS = [['1', 'Normal'], ['1.2', 'Thoda tez'], ['1.4', 'Tez']] as const;

// Choose the Sarvam voice, speed and how numbers are read. Each change plays a short sample.
export default function VoicePicker() {
  const [voices, setVoices] = useState<{ id: string; label: string; description: string }[]>([]);
  const [speaker, setSpeaker] = useState('');
  const [pace, setPace] = useState(String(voice.getPace()));
  const [numbers, setNumbers] = useState(voice.getNumbers());

  useEffect(() => {
    api.voices().then((r) => {
      setVoices(r.voices);
      const cur = voice.getSpeaker() || r.default || r.voices[0]?.id || '';
      setSpeaker(cur);
      if (!voice.getSpeaker() && cur) voice.setSpeaker(cur);
    }).catch(() => setVoices([]));
  }, []);

  const preview = (id = speaker) => { voice.stopSpeaking(); void voice.say(id.includes('enhi') ? SAMPLE_MIX : SAMPLE_HI); };

  if (!voices.length) return <p className="muted">Awaazein load ho rahi hain…</p>;
  return (
    <div className="voicepick">
      <label className="field">
        <span>Awaaz</span>
        <select value={speaker} onChange={(e) => { setSpeaker(e.target.value); voice.setSpeaker(e.target.value); preview(e.target.value); }}>
          {voices.map((v) => <option key={v.id} value={v.id}>{v.label} · {v.description}</option>)}
        </select>
      </label>
      <div className="field">
        <span>Raftaar</span>
        <div className="seg" role="group" aria-label="Raftaar">
          {SPEEDS.map(([v, l]) => (
            <button key={v} className={pace === v ? 'on' : ''} onClick={() => { setPace(v); voice.setPace(Number(v)); preview(); }}>{l}</button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Number kaise bole</span>
        <div className="seg" role="group" aria-label="Number">
          <button className={numbers === 'en' ? 'on' : ''} onClick={() => { setNumbers('en'); voice.setNumbers('en'); preview(); }}>English (ninety)</button>
          <button className={numbers === 'hi' ? 'on' : ''} onClick={() => { setNumbers('hi'); voice.setNumbers('hi'); preview(); }}>Hindi (nabbe)</button>
        </div>
      </div>
      <button className="btn btn-soft sm" onClick={() => preview()}>▶ Sunkar dekhein</button>
    </div>
  );
}
