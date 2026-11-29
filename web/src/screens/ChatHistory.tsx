import { useEffect, useState } from 'react';
import { api, type Chat, type ChatSummary } from '../diary/api';
import { Icon } from '../ui/kit';

// Every conversation is kept on the server. This lists them and opens one read-only.
export default function ChatHistory({ currentId, onClose }: { currentId: number; onClose: () => void }) {
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [open, setOpen] = useState<Chat | null>(null);

  useEffect(() => { api.chats().then((r) => setChats(r.chats)).catch(() => setChats([])); }, []);

  const when = (s: string) => new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  return (
    <section className="card history" aria-label="Past chats">
      <header className="card-head">
        <h2 className="card-title">{open ? when(open.startedAt) : 'Past chats'}</h2>
        <button className="btn btn-ghost sm" onClick={() => (open ? setOpen(null) : onClose())}>{open ? 'Back' : 'Close'}</button>
      </header>
      {!open && chats === null && <p className="muted">Loading…</p>}
      {!open && chats?.length === 0 && <p className="muted">No past chats yet.</p>}
      {!open && chats && chats.length > 0 && (
        <ul className="history-list">
          {chats.map((ch) => (
            <li key={ch.id}>
              <button className="history-item" onClick={() => void api.chat(ch.id).then(setOpen)}>
                <span className="history-title">{ch.title || 'New chat'}{ch.id === currentId && <em> · current</em>}</span>
                <span className="muted">{when(ch.startedAt)} · {ch.count} messages</span>
              </button>
              {ch.id !== currentId && (
                <button className="icon-btn sm" aria-label="Delete this chat" onClick={() => void api.deleteChat(ch.id).then((r) => setChats(r.chats))}>{Icon.trash}</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="stream static">
          {open.messages.map((m, i) => <div key={i} className={`msg ${m.who}`}><p>{m.text}</p></div>)}
        </div>
      )}
    </section>
  );
}
