import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { LogOut, CheckCircle2, Clock } from 'lucide-react';
import { db, handleFirestoreError, isPermissionDeniedError, OperationType } from '../lib/firebase';
import { AvatarTone, FocusSession, JoinedCommunity, PublicProfile, UserPrivate } from '../types';
import { AVATAR_TONE_STYLES, formatFocusDetailed, formatTimestampDate } from '../lib/format';
import { updateProfileDetails, updateTimerPreferences } from '../services/studyService';
import { Avatar } from './Avatar';

interface MyProfileViewProps {
  profile: PublicProfile | null;
  privatePrefs: UserPrivate | null;
  joinedCommunities: JoinedCommunity[];
  isAuthenticated: boolean;
  onSignOut: () => Promise<void>;
  onRequireAuth: () => void;
  onPermissionError: () => void;
  onOpenRules: () => void;
}

const TONES: AvatarTone[] = ['indigo', 'slate', 'emerald', 'amber', 'rose', 'cyan'];

export function MyProfileView({
  profile,
  privatePrefs,
  joinedCommunities,
  isAuthenticated,
  onSignOut,
  onRequireAuth,
  onPermissionError,
  onOpenRules,
}: MyProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [avatarTone, setAvatarTone] = useState<AvatarTone>(profile?.avatarTone ?? 'indigo');

  const [focusDuration, setFocusDuration] = useState(privatePrefs?.focusDuration ?? 25);
  const [shortBreakDuration, setShortBreakDuration] = useState(privatePrefs?.shortBreakDuration ?? 5);
  const [longBreakDuration, setLongBreakDuration] = useState(privatePrefs?.longBreakDuration ?? 15);

  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setAvatarTone(profile.avatarTone);
  }, [profile?.uid, profile?.displayName, profile?.bio, profile?.avatarTone]);

  useEffect(() => {
    if (!privatePrefs) return;
    setFocusDuration(privatePrefs.focusDuration);
    setShortBreakDuration(privatePrefs.shortBreakDuration);
    setLongBreakDuration(privatePrefs.longBreakDuration);
  }, [privatePrefs?.focusDuration, privatePrefs?.shortBreakDuration, privatePrefs?.longBreakDuration]);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    setLoadingSessions(true);

    const loadSessions = async () => {
      try {
        const q = query(
          collection(db, 'focusSessions'),
          where('uid', '==', profile.uid),
          limit(30)
        );
        const snap = await getDocs(q);
        if (cancelled) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<FocusSession, 'id'>) }))
          .sort((a, b) => {
            const ta = a.completedAt?.toMillis?.() ?? 0;
            const tb = b.completedAt?.toMillis?.() ?? 0;
            return tb - ta;
          });
        setSessions(list);
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          onPermissionError();
        } else {
          handleFirestoreError(err, OperationType.LIST, 'focusSessions');
        }
      } finally {
        if (!cancelled) setLoadingSessions(false);
      }
    };

    void loadSessions();
    return () => {
      cancelled = true;
    };
  }, [profile?.uid, profile?.sessionsCompleted]);

  if (!profile) {
    if (isAuthenticated) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto my-8">
          <h2 className="text-xl font-bold text-slate-900">Firestore Rules Required</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            You are signed in, but Firestore denied access to sync your profile. Publish the security rules in your Firebase Console (<code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">ninjafocus-4973c</code>) and click Retry Sync.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenRules}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              View & Copy Rules
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-lg mx-auto my-8">
        <h2 className="text-xl font-bold text-slate-900">Your Public Focus Profile</h2>
        <p className="mt-2 text-sm text-slate-600">
          Sign in or create an account to save your Pomodoro focus hours and share your study profile with communities.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="mt-5 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    setErrorNotice(null);
    try {
      await updateProfileDetails(
        profile.uid,
        displayName,
        bio,
        avatarTone,
        joinedCommunities.map((jc) => jc.communityId)
      );
      if (privatePrefs) {
        await updateTimerPreferences(profile.uid, {
          focusDuration,
          shortBreakDuration,
          longBreakDuration,
          soundEnabled: privatePrefs.soundEnabled,
        });
      }
      setSavedNotice('Profile and Pomodoro preferences updated.');
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="flex items-center gap-4">
          <Avatar name={profile.displayName} tone={profile.avatarTone} size="lg" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {profile.displayName}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Public profile · Visible to all community members
              {privatePrefs?.email ? ` · ${privatePrefs.email} (private)` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onSignOut()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Key Public Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Focus Hours</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatFocusDetailed(profile.totalFocusMinutes)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Completed Sessions</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {profile.sessionsCompleted}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Joined Communities</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {joinedCommunities.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Average Block</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {profile.sessionsCompleted > 0
              ? `${Math.round(profile.totalFocusMinutes / profile.sessionsCompleted)}m`
              : '0m'}
          </div>
        </div>
      </div>

      {/* 2-Column Layout: Settings Form + Recent Session History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">Edit Public Profile & Timer</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Your display name, bio, and total focus hours are visible to all users.
            </p>
          </div>

          {savedNotice && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {savedNotice}
            </div>
          )}
          {errorNotice && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {errorNotice}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Display Name</label>
            <input
              type="text"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Study Bio</label>
            <textarea
              rows={3}
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share what exams, degrees, or projects you are studying for."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">Avatar Tone</label>
            <div className="flex flex-wrap gap-2">
              {TONES.map((t) => {
                const active = avatarTone === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAvatarTone(t)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      active
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {AVATAR_TONE_STYLES[t].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-xs font-semibold text-slate-700 mb-3">
              Default Pomodoro Durations (minutes)
            </h3>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Focus</label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={focusDuration}
                  onChange={(e) => setFocusDuration(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-sm tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Short Break</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={shortBreakDuration}
                  onChange={(e) => setShortBreakDuration(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-sm tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Long Break</label>
                <input
                  type="number"
                  min={5}
                  max={90}
                  value={longBreakDuration}
                  onChange={(e) => setLongBreakDuration(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-sm tabular-nums bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        {/* Session Log */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Focus History</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {sessions.length} logged blocks
            </span>
          </div>

          {loadingSessions ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading study log...</div>
          ) : sessions.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Complete your first Pomodoro block in the Study Room to record your focus hours here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{s.task || 'Focused Study Block'}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {s.communityName || 'Solo Focus'} · {formatTimestampDate(s.completedAt)}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{s.durationMinutes} min</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
