import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { Plus, Compass, AlertTriangle, Check } from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isPermissionDeniedError,
  OperationType,
} from './lib/firebase';
import {
  Community,
  JoinedCommunity,
  PublicProfile,
  UserPrivate,
} from './types';
import {
  ensureUserDocuments,
  joinCommunity,
  leaveCommunity,
} from './services/studyService';
import { formatFocusHours } from './lib/format';
import { Avatar } from './components/Avatar';
import { AuthModal } from './components/AuthModal';
import { PomodoroTimer } from './components/PomodoroTimer';
import { CommunityRoomPanel } from './components/CommunityRoomPanel';
import { CreateCommunityModal } from './components/CreateCommunityModal';
import { CommunitiesView } from './components/CommunitiesView';
import { LeaderboardView } from './components/LeaderboardView';
import { MyProfileView } from './components/MyProfileView';
import { PublicProfileModal } from './components/PublicProfileModal';
import { FirestoreRulesModal } from './components/FirestoreRulesModal';

type AppView = 'room' | 'communities' | 'leaderboard' | 'profile';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('room');
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [privatePrefs, setPrivatePrefs] = useState<UserPrivate | null>(null);
  const [joinedCommunities, setJoinedCommunities] = useState<JoinedCommunity[]>([]);

  const [communities, setCommunities] = useState<Community[]>([]);
  const [loadingCommunities, setLoadingCommunities] = useState(true);

  const [leaderboardProfiles, setLeaderboardProfiles] = useState<PublicProfile[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);

  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(null);

  // Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [permissionBanner, setPermissionBanner] = useState(false);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await ensureUserDocuments(user);
        } catch (err) {
          if (isPermissionDeniedError(err)) {
            setPermissionBanner(true);
          }
        }
      } else {
        setProfile(null);
        setPrivatePrefs(null);
        setJoinedCommunities([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // User profile + private settings + joined communities listeners
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;

    const unsubProfile = onSnapshot(
      doc(db, 'publicProfiles', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as PublicProfile);
        }
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          setPermissionBanner(true);
          return;
        }
        handleFirestoreError(err, OperationType.GET, `publicProfiles/${uid}`);
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setPrivatePrefs(snap.data() as UserPrivate);
        }
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          setPermissionBanner(true);
          return;
        }
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );

    const unsubJoined = onSnapshot(
      query(collection(db, 'users', uid, 'joinedCommunities'), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as JoinedCommunity);
        setJoinedCommunities(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          setPermissionBanner(true);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/joinedCommunities`);
      }
    );

    return () => {
      unsubProfile();
      unsubPrivate();
      unsubJoined();
    };
  }, [authReady, firebaseUser?.uid]);

  // Global communities directory listener
  useEffect(() => {
    const q = query(
      collection(db, 'communities'),
      orderBy('totalFocusMinutes', 'desc'),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: Community[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Community, 'id'>),
        }));
        setCommunities(list);
        setLoadingCommunities(false);
      },
      (err) => {
        setLoadingCommunities(false);
        if (isPermissionDeniedError(err)) {
          setPermissionBanner(true);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'communities');
      }
    );

    return unsubscribe;
  }, []);

  // Global public leaderboard listener
  useEffect(() => {
    const q = query(
      collection(db, 'publicProfiles'),
      orderBy('totalFocusMinutes', 'desc'),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PublicProfile);
        setLeaderboardProfiles(list);
        setLoadingLeaderboard(false);
      },
      (err) => {
        setLoadingLeaderboard(false);
        if (isPermissionDeniedError(err)) {
          setPermissionBanner(true);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'publicProfiles');
      }
    );

    return unsubscribe;
  }, []);

  const joinedIds = useMemo(
    () => new Set(joinedCommunities.map((jc) => jc.communityId)),
    [joinedCommunities]
  );

  // Auto-pick initial community if none selected
  useEffect(() => {
    if (selectedCommunityId !== null) return;
    if (joinedCommunities.length > 0) {
      setSelectedCommunityId(joinedCommunities[0].communityId);
    } else if (communities.length > 0) {
      setSelectedCommunityId(communities[0].id);
    }
  }, [joinedCommunities, communities, selectedCommunityId]);

  const activeCommunity = useMemo(() => {
    if (!selectedCommunityId) return null;
    return communities.find((c) => c.id === selectedCommunityId) ?? null;
  }, [communities, selectedCommunityId]);

  const isMemberOfActive = activeCommunity ? joinedIds.has(activeCommunity.id) : false;

  const handleJoinCommunity = async (community: Community) => {
    if (!profile) {
      setAuthModalOpen(true);
      return;
    }
    try {
      await joinCommunity(profile, community);
      setSelectedCommunityId(community.id);
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        setPermissionBanner(true);
      }
    }
  };

  const handleLeaveCommunity = async (communityId: string) => {
    if (!profile) return;
    try {
      await leaveCommunity(profile.uid, communityId);
      if (selectedCommunityId === communityId) {
        setSelectedCommunityId('');
      }
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        setPermissionBanner(true);
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveView('room');
  };

  const navItems: { id: AppView; label: string }[] = [
    { id: 'room', label: 'Study Room' },
    { id: 'communities', label: 'Communities' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'profile', label: 'My Profile' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: Zone 1 (Wordmark) — Zone 2 (4 Nav Links) — Zone 3 (1 Primary Action) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('room')}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus:outline-none"
          >
            NinjaFocus
          </button>

          {/* Zone 2: 4 clean single-line text navigation links */}
          <nav className="hidden md:flex items-center gap-7 h-full" aria-label="Primary">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-blue-700 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            {profile || firebaseUser ? (
              <button
                type="button"
                onClick={() => setActiveView('profile')}
                className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Avatar
                  name={
                    profile?.displayName ||
                    firebaseUser?.displayName ||
                    firebaseUser?.email?.split('@')[0] ||
                    'Scholar'
                  }
                  tone={profile?.avatarTone || 'indigo'}
                  size="sm"
                />
                <span className="text-xs font-semibold text-slate-900 max-w-[120px] truncate">
                  {profile?.displayName ||
                    firebaseUser?.displayName ||
                    firebaseUser?.email?.split('@')[0] ||
                    'Scholar'}
                </span>
                {profile && (
                  <span className="text-xs text-slate-400 tabular-nums hidden sm:inline">
                    · {formatFocusHours(profile.totalFocusMinutes)}
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-slate-100 px-4 flex items-center gap-4 overflow-x-auto clean-scroll">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-blue-700 text-slate-900'
                    : 'border-transparent text-slate-500'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Permission Warning Banner (only shown if Firestore rejects reads/writes) */}
      {permissionBanner && (
        <div className="bg-amber-50 border-b border-amber-200">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Firestore rejected a request because security rules need to be updated in your
                Firebase Console (<code className="font-mono">ninjafocus-4973c</code>).
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setRulesModalOpen(true)}
                className="px-3 py-1 font-semibold bg-amber-900 text-white rounded-md hover:bg-amber-800 transition-colors"
              >
                View & Copy Rules
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1 font-semibold bg-white text-amber-900 border border-amber-300 rounded-md hover:bg-amber-100 transition-colors"
              >
                Retry Sync
              </button>
              <button
                type="button"
                onClick={() => setPermissionBanner(false)}
                className="text-amber-800 hover:underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeView === 'room' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Sidebar: Communities & Solo Mode */}
            <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Study Rooms
                </h2>
                <button
                  type="button"
                  onClick={() => (profile ? setCreateModalOpen(true) : setAuthModalOpen(true))}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedCommunityId('')}
                  className={`w-full px-3 py-2 rounded-lg text-left text-sm transition-colors flex items-center justify-between ${
                    !activeCommunity
                      ? 'bg-blue-50 text-blue-800 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">Solo Focus</span>
                  {!activeCommunity && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              </div>

              {/* Joined Communities */}
              {joinedCommunities.length > 0 && (
                <div className="space-y-1.5 pt-3 border-t border-slate-100">
                  <div className="text-xs font-medium text-slate-400 px-1">Joined</div>
                  {joinedCommunities.map((jc) => {
                    const active = selectedCommunityId === jc.communityId;
                    return (
                      <button
                        key={jc.communityId}
                        type="button"
                        onClick={() => setSelectedCommunityId(jc.communityId)}
                        className={`w-full px-3 py-2 rounded-lg text-left transition-colors ${
                          active
                            ? 'bg-blue-50 text-blue-800'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-sm font-medium truncate">{jc.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">{jc.category}</div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Discoverable Communities */}
              <div className="space-y-1.5 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-medium text-slate-400">Popular Rooms</span>
                  <button
                    type="button"
                    onClick={() => setActiveView('communities')}
                    className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1"
                  >
                    <Compass className="w-3 h-3" />
                    <span>All</span>
                  </button>
                </div>

                {loadingCommunities ? (
                  <div className="py-4 text-xs text-slate-400 px-2">Loading rooms...</div>
                ) : communities.length === 0 ? (
                  <div className="p-3 bg-slate-50 rounded-lg text-xs text-slate-500">
                    No communities yet. Create the first one to study together.
                  </div>
                ) : (
                  communities
                    .filter((c) => !joinedIds.has(c.id))
                    .slice(0, 6)
                    .map((c) => {
                      const active = selectedCommunityId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCommunityId(c.id)}
                          className={`w-full px-3 py-2 rounded-lg text-left transition-colors ${
                            active
                              ? 'bg-blue-50 text-blue-800'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-sm font-medium truncate">{c.name}</div>
                          <div className="text-[11px] text-slate-400 truncate tabular-nums">
                            {c.memberCount} members · {formatFocusHours(c.totalFocusMinutes)}
                          </div>
                        </button>
                      );
                    })
                )}
              </div>
            </aside>

            {/* Center: Pomodoro Timer */}
            <div className="lg:col-span-5">
              <PomodoroTimer
                profile={profile}
                privatePrefs={privatePrefs}
                activeCommunity={activeCommunity}
                isCommunityMember={isMemberOfActive}
                onRequireAuth={() => setAuthModalOpen(true)}
                onJoinCommunity={handleJoinCommunity}
                onPermissionError={() => setPermissionBanner(true)}
              />
            </div>

            {/* Right: Community Chat & Live Studying Members */}
            <div className="lg:col-span-4">
              <CommunityRoomPanel
                community={activeCommunity}
                currentUserProfile={profile}
                isMember={isMemberOfActive}
                authReady={authReady}
                onJoinCommunity={handleJoinCommunity}
                onRequireAuth={() => setAuthModalOpen(true)}
                onSelectUserProfile={(uid) => setInspectedUserId(uid)}
                onPermissionError={() => setPermissionBanner(true)}
              />
            </div>
          </div>
        )}

        {activeView === 'communities' && (
          <CommunitiesView
            communities={communities}
            joinedIds={joinedIds}
            loading={loadingCommunities}
            isSignedIn={Boolean(profile)}
            onOpenCreate={() => setCreateModalOpen(true)}
            onOpenRoom={(c) => {
              setSelectedCommunityId(c.id);
              setActiveView('room');
            }}
            onJoin={handleJoinCommunity}
            onLeave={handleLeaveCommunity}
            onRequireAuth={() => setAuthModalOpen(true)}
          />
        )}

        {activeView === 'leaderboard' && (
          <LeaderboardView
            profiles={leaderboardProfiles}
            currentUserId={profile?.uid ?? null}
            loading={loadingLeaderboard}
            onSelectProfile={(uid) => setInspectedUserId(uid)}
          />
        )}

        {activeView === 'profile' && (
          <MyProfileView
            profile={profile}
            privatePrefs={privatePrefs}
            joinedCommunities={joinedCommunities}
            isAuthenticated={Boolean(firebaseUser)}
            onSignOut={handleSignOut}
            onRequireAuth={() => setAuthModalOpen(true)}
            onPermissionError={() => setPermissionBanner(true)}
            onOpenRules={() => setRulesModalOpen(true)}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>NinjaFocus · Collaborative Pomodoro & Study Communities</span>
          <button
            type="button"
            onClick={() => setRulesModalOpen(true)}
            className="text-slate-600 hover:text-slate-900 hover:underline"
          >
            Firebase Setup & Firestore Rules
          </button>
        </div>
      </footer>

      {/* Modals */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => setPermissionBanner(false)}
        onPermissionError={() => {
          setPermissionBanner(true);
          setRulesModalOpen(true);
        }}
      />

      <CreateCommunityModal
        isOpen={createModalOpen}
        profile={profile}
        onClose={() => setCreateModalOpen(false)}
        onCreated={(id) => {
          setSelectedCommunityId(id);
          setActiveView('room');
        }}
        onPermissionError={() => setPermissionBanner(true)}
      />

      <PublicProfileModal
        userId={inspectedUserId}
        onClose={() => setInspectedUserId(null)}
        onPermissionError={() => setPermissionBanner(true)}
      />

      <FirestoreRulesModal
        isOpen={rulesModalOpen}
        onClose={() => setRulesModalOpen(false)}
      />
    </div>
  );
}
