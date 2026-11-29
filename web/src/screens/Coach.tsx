import { useEffect, useRef, useState } from 'react';
import { useConversation } from '../engine/conversation';
import { Icon, micLabel, Orb } from '../ui/kit';
import ChatHistory from './ChatHistory';

const CHIPS = [
  'How many calories are left today?',
  'What exercise after a meal?',
  'What should I eat for dinner?',
  'What should I eat for 40 g of protein?',
  'Can I have a samosa?',
  'How long should I walk to burn a samosa?',
];

const TAG_LABEL: Record<string, string> = { diary: 'Diary', coach: 'AI coach', safety: 'Safety', setup: 'Setup', 'yaad rakha': 'Remembered' };

export default function Coach() {
  const c = useConversation();
  const [typed, setTyped] = useState('');
  const [history, setHistory] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [c.log, c.thinking]);

  const status = micLabel(c.vstate, c.handsFree, c.thinking, c.notice);
  const submit = (e: React.FormEvent) => { e.preventDefault(); c.send(typed); setTyped(''); };

  return (
    <div className="page coach-page">
      <header className="page-head row">
        <div>
          <span className="eyebrow">AI coach · food, calories, exercise</span>
          <h1 className="display">Coach</h1>
        </div>
        <div className="head-actions">
          <button className="btn btn-ghost sm" onClick={() => setHistory((h) => !h)} aria-expanded={history}>{Icon.history} History</button>
          {c.log.length > 0 && <button className="btn btn-ghost sm" onClick={() => void c.clearChat()}>New chat</button>}
        </div>
      </header>

      {history ? (
        <ChatHistory currentId={c.chatId} onClose={() => setHistory(false)} />
      ) : (
        <section className="stream" aria-live="polite" aria-label="Conversation">
          {c.log.length === 0 && (
            <div className="stream-empty">
              <div className="stream-empty-orb" aria-hidden="true">{Icon.spark}</div>
              <h2>Ask me anything</h2>
              <p>Log a meal (“2 rotis and dal”), check your calories, ask which exercise to do after eating, or what to have for dinner. I only talk about food and fitness.</p>
            </div>
          )}
          {c.log.map((m, i) => (
            <div key={i} className={`msg ${m.who} ${m.tag === 'safety' ? 'safety' : ''}`}>
              <p>{m.text}</p>
              {m.who === 'coach' && m.tag && <span className="msg-tag">{TAG_LABEL[m.tag] ?? m.tag}</span>}
            </div>
          ))}
          {c.thinking && <div className="msg coach typing" aria-label="Thinking"><span /><span /><span /></div>}
          <div ref={end} />
        </section>
      )}

      <div className="dock">
        {c.error && <p className="alert" role="alert">{c.error}</p>}
        <div className="chips" role="list">
          {CHIPS.map((x) => <button role="listitem" key={x} className="chip" onClick={() => c.send(x)}>{x}</button>)}
        </div>
        <div className="dock-row">
          <Orb state={c.vstate} active={c.handsFree} onClick={c.toggleMic} size="md" disabled={c.caps ? !c.caps.recognition : false} label={status} />
          <form className="typebar" onSubmit={submit}>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Speak or type…" aria-label="Message" maxLength={500} />
            <button className="btn btn-primary" disabled={!typed.trim()} aria-label="Send">{Icon.send}</button>
          </form>
        </div>
        <p className="dock-status" aria-live="polite">{status}</p>
      </div>
    </div>
  );
}
