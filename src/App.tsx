import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Brain, Inbox, Loader2, Search, Users } from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  ensureUserProfile,
  loadStarterPack,
  subscribeContacts,
  subscribeHostSyncPlans,
  subscribeMemories,
} from './lib/synqDb';
import {
  ID_PATTERN,
  type CircleContact,
  type MemoryItem,
  type SyncPlan,
  type UserProfile,
} from './types/synq';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SynqLogo } from './components/SynqLogo';
import { WelcomeScreen } from './components/WelcomeScreen';
import { StreamView, type SyncPrefill } from './components/StreamView';
import { RecallView } from './components/RecallView';
import { SyncView } from './components/SyncView';
import { BrainView } from './components/BrainView';
import { GuestSyncView } from './components/GuestSyncView';

type AppTab = 'stream' | 'recall' | 'sync' | 'brain';

const NAV_ITEMS: Array<{ id: AppTab; label: string; subtitle: string; icon: typeof Inbox }> = [
  { id: 'stream', label: 'Stream', subtitle: 'Capture & triage thoughts', icon: Inbox },
  { id: 'recall', label: 'Recall', subtitle: 'Search your memories', icon: Search },
  { id: 'sync', label: 'Sync', subtitle: 'Coordinate plans together', icon: Users },
  { id: 'brain', label: 'Brain', subtitle: 'Profile & defaults', icon: Brain },
];

function extractGuestPlanId(): string | null {
  const params = new URLSearchParams(window.location.search);
  const queryPlan = params.get('plan');
  if (queryPlan && ID_PATTERN.test(queryPlan) && queryPlan.length <= 128) {
    return queryPlan;
  }
  const match = window.location.pathname.match(/^\/p\/([a-zA-Z0-9_-]{1,128})$/);
  return match ? match[1] : null;
}

function SynqWorkspace() {
  const [guestPlanId, setGuestPlanId] = useState<string | null>(() => extractGuestPlanId());
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);

  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [contacts, setContacts] = useState<CircleContact[]>([]);
  const [plans, setPlans] = useState<SyncPlan[]>([]);

  const [activeTab, setActiveTab] = useState<AppTab>('stream');
  const [focusedMemoryId, setFocusedMemoryId] = useState<string | null>(null);
  const [syncPrefill, setSyncPrefill] = useState<SyncPrefill | null>(null);
  const [seedingStarter, setSeedingStarter] = useState(false);

  useEffect(() => {
    const onPopState = () => setGuestPlanId(extractGuestPlanId());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setDataError(null);
      if (!nextUser) {
        setProfile(null);
        setMemories([]);
        setContacts([]);
        setPlans([]);
        setAuthReady(true);
        return;
      }

      if (!nextUser.emailVerified) {
        setAuthError('Please use a Google account with a verified email address to access Synq.');
        setAuthReady(true);
        return;
      }

      try {
        const loaded = await ensureUserProfile(
          nextUser.uid,
          nextUser.displayName || nextUser.email?.split('@')[0] || 'Alex',
          nextUser.email
        );
        setProfile(loaded);
      } catch (err) {
        setDataError(err instanceof Error ? err.message : 'Unable to load your profile.');
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user || !user.emailVerified || guestPlanId) return;
    const unsubMemories = subscribeMemories(
      user.uid,
      (items) => setMemories(items),
      (err) => setDataError(err.message)
    );
    const unsubContacts = subscribeContacts(
      user.uid,
      (items) => setContacts(items),
      (err) => setDataError(err.message)
    );
    const unsubPlans = subscribeHostSyncPlans(
      user.uid,
      (items) => setPlans(items),
      (err) => setDataError(err.message)
    );
    return () => {
      unsubMemories();
      unsubContacts();
      unsubPlans();
    };
  }, [user, guestPlanId]);

  const handleOpenAppFromGuest = useCallback(() => {
    window.history.pushState({}, '', '/');
    setGuestPlanId(null);
  }, []);

  const handleSignIn = async (): Promise<void> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!/popup-closed-by-user/i.test(msg)) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async (): Promise<void> => {
    await signOut(auth);
    setActiveTab('stream');
  };

  const handleLoadStarterPack = async (): Promise<void> => {
    if (!user || seedingStarter) return;
    setSeedingStarter(true);
    setDataError(null);
    try {
      await loadStarterPack(user.uid);
      setProfile((prev) => (prev ? { ...prev, starterSeeded: true } : prev));
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Could not load starter memories.');
    } finally {
      setSeedingStarter(false);
    }
  };

  const handleFocusMemory = useCallback((memoryId: string) => {
    setFocusedMemoryId(memoryId);
    setActiveTab('stream');
  }, []);

  const handleClearFocusedMemory = useCallback(() => {
    setFocusedMemoryId(null);
  }, []);

  const handleStartSync = useCallback((prefill: SyncPrefill) => {
    setSyncPrefill(prefill);
    setActiveTab('sync');
  }, []);

  const handleClearSyncPrefill = useCallback(() => {
    setSyncPrefill(null);
  }, []);

  if (guestPlanId) {
    return <GuestSyncView planId={guestPlanId} onOpenApp={handleOpenAppFromGuest} />;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#07090F] text-[#F4F6FB] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <SynqLogo variant="mark" size="lg" />
          <Loader2 className="w-5 h-5 animate-spin text-[#6694FF]" />
        </div>
      </div>
    );
  }

  if (!user || !user.emailVerified || !profile) {
    return (
      <WelcomeScreen
        signingIn={signingIn}
        error={authError || dataError}
        onSignIn={() => void handleSignIn()}
      />
    );
  }

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];
  const openPlansCount = plans.filter((p) => p.status !== 'LOCKED').length;
  const activePlanTitles = plans.filter((p) => p.status !== 'LOCKED').map((p) => p.title);

  return (
    <div className="min-h-screen bg-[#07090F] text-[#F4F6FB] flex flex-col lg:flex-row">
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between border-r border-[#1C2438] bg-[#090C14] sticky top-0 h-screen p-5">
        <div className="space-y-8">
          <SynqLogo variant="mark" size="md" showWordmark />

          <nav aria-label="Primary navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const count =
                item.id === 'stream'
                  ? memories.length
                  : item.id === 'sync'
                    ? openPlansCount
                    : null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#1C58F2] text-white'
                      : 'text-[#9AA5BC] hover:text-[#F4F6FB] hover:bg-[#121826]'
                  }`}
                >
                  <span className="inline-flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {count !== null && count > 0 && (
                    <span
                      className={`text-xs font-mono-tabular ${
                        active ? 'text-white/90' : 'text-[#68738B]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('brain')}
          className="w-full text-left rounded-xl bg-[#0D111B] hover:bg-[#121826] border border-[#1C2438] p-3 transition-colors cursor-pointer"
        >
          <div className="text-sm font-medium text-[#F4F6FB] truncate">
            {profile.displayName}
          </div>
          <div className="text-xs text-[#68738B] truncate mt-0.5">
            {profile.homeArea || 'Central London'} · {profile.budgetTier}
          </div>
        </button>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-[#07090F]/95 backdrop-blur-sm border-b border-[#1C2438] px-4 sm:px-6 lg:px-10 h-14 lg:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <SynqLogo variant="mark" size="sm" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-semibold text-[#F4F6FB] truncate whitespace-nowrap">
                {activeNav.label}
              </h1>
              <p className="hidden lg:block text-xs text-[#68738B] truncate">
                {activeNav.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#68738B] shrink-0 whitespace-nowrap">
            <span className="font-mono-tabular text-[#9AA5BC]">{memories.length}</span>
            <span className="hidden sm:inline">memories</span>
            <span>·</span>
            <span className="font-mono-tabular text-[#9AA5BC]">{plans.length}</span>
            <span className="hidden sm:inline">plans</span>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-10 py-6 sm:py-8 pb-24 lg:pb-12 w-full max-w-6xl mx-auto">
          {dataError && (
            <div className="mb-6 rounded-xl bg-rose-950/35 border border-rose-800/50 px-4 py-3 text-sm text-rose-300">
              {dataError}
            </div>
          )}

          {activeTab === 'stream' && (
            <StreamView
              uid={user.uid}
              profile={profile}
              memories={memories}
              activePlanTitles={activePlanTitles}
              focusedMemoryId={focusedMemoryId}
              onClearFocusedMemory={handleClearFocusedMemory}
              onStartSync={handleStartSync}
              onLoadStarterPack={handleLoadStarterPack}
              seedingStarter={seedingStarter}
            />
          )}

          {activeTab === 'recall' && (
            <RecallView memories={memories} onFocusMemory={handleFocusMemory} />
          )}

          {activeTab === 'sync' && (
            <SyncView
              uid={user.uid}
              profile={profile}
              memories={memories}
              contacts={contacts}
              plans={plans}
              prefill={syncPrefill}
              onClearPrefill={handleClearSyncPrefill}
            />
          )}

          {activeTab === 'brain' && (
            <BrainView
              uid={user.uid}
              profile={profile}
              memoryCount={memories.length}
              planCount={plans.length}
              onLoadStarterPack={handleLoadStarterPack}
              seedingStarter={seedingStarter}
              onSignOut={handleSignOut}
            />
          )}
        </main>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-[#090C14]/95 backdrop-blur-sm border-t border-[#1C2438] grid grid-cols-4"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                active ? 'text-[#6694FF]' : 'text-[#68738B]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SynqWorkspace />
    </ErrorBoundary>
  );
}
