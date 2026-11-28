import { lazy, Suspense, useEffect, useState } from 'react';
import { ConversationProvider, useConversation } from '../engine/conversation';
import { Icon } from '../ui/kit';
import Aaj from '../screens/Aaj';
import Coach from '../screens/Coach';
import Profile from '../screens/Profile';
import ConfirmSheet from '../screens/ConfirmSheet';
import Onboarding from '../screens/Onboarding';

// The camera workout pulls in MediaPipe (big): load it only when the Workout tab opens.
const Workout = lazy(() => import('../screens/WorkoutScreen'));

export type Tab = 'aaj' | 'coach' | 'workout' | 'profile';
const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'aaj', label: 'Aaj', icon: Icon.home },
  { id: 'coach', label: 'Coach', icon: Icon.coach },
  { id: 'workout', label: 'Workout', icon: Icon.workout },
  { id: 'profile', label: 'Profile', icon: Icon.me },
];

const tabFromHash = (): Tab => {
  const h = location.hash.replace(/^#\/?/, '') as Tab;
  return TABS.some((t) => t.id === h) ? h : 'aaj';
};

export function go(tab: Tab) {
  location.hash = tab === 'aaj' ? '/' : `/${tab}`;
}

function Shell() {
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const { stopAll, onboard } = useConversation();

  useEffect(() => {
    const on = () => setTab(tabFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  // One mic at a time: the workout has its own always-on voice commands.
  useEffect(() => {
    if (tab === 'workout') stopAll();
    document.getElementById('main')?.scrollTo({ top: 0 });
  }, [tab, stopAll]);

  return (
    <div className={`app tab-${tab}`}>
      <a className="skip" href="#main">Skip to content</a>
      <nav className="nav" aria-label="Main">
        <div className="nav-brand" aria-hidden="true">
          <span className="brand-dot" />
          <span>Bolo<em>Fit</em></span>
        </div>
        {TABS.map((t) => (
          <a key={t.id} href={t.id === 'aaj' ? '#/' : `#/${t.id}`} className={`nav-item ${tab === t.id ? 'on' : ''}`} aria-current={tab === t.id ? 'page' : undefined}>
            {t.icon}<span>{t.label}</span>
          </a>
        ))}
        <p className="nav-foot">Hindi · Hinglish · English<br />Not medical advice</p>
      </nav>
      <main id="main" className="main" tabIndex={-1}>
        {tab === 'aaj' && <Aaj />}
        {tab === 'coach' && <Coach />}
        {tab === 'workout' && (
          <Suspense fallback={<div className="loading">Camera coach load ho raha hai…</div>}>
            <Workout />
          </Suspense>
        )}
        {tab === 'profile' && <Profile />}
      </main>
      {tab !== 'workout' && <ConfirmSheet />}
      {onboard.active && <Onboarding />}
    </div>
  );
}

export default function App() {
  return (
    <ConversationProvider>
      <Shell />
    </ConversationProvider>
  );
}
