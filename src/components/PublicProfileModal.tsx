import { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { X, Clock, CheckCircle2 } from 'lucide-react';
import { db, handleFirestoreError, isPermissionDeniedError, OperationType } from '../lib/firebase';
import { FocusSession, PublicProfile } from '../types';
import { formatFocusDetailed, formatTimestampDate } from '../lib/format';
import { Avatar } from './Avatar';

interface PublicProfileModalProps {
  userId: string | null;
  onClose: () => void;
  onPermissionError: () => void;
}

export function PublicProfileModal({
  userId,
  onClose,
  onPermissionError,
}: PublicProfileModalProps) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setLoading(true);

    const load = async () => {
      try {
        const profileSnap = await getDoc(doc(db, 'publicProfiles', userId));
        if (cancelled) return;
        if (profileSnap.exists()) {
          setProfile(profileSnap.data() as PublicProfile);
        } else {
          setProfile(null);
        }

        const q = query(
          collection(db, 'focusSessions'),
          where('uid', '==', userId),
          limit(25)
        );
        const sessSnap = await getDocs(q);
        if (cancelled) return;
        const list = sessSnap.docs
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
          handleFirestoreError(err, OperationType.GET, `publicProfiles/${userId}`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!userId) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-profile-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="public-profile-title" className="text-base font-semibold text-slate-900">
            Scholar Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            aria-label="Close profile dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto clean-scroll space-y-6">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading profile...</div>
          ) : !profile ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Profile could not be found.
            </div>
          ) : (
            <>
              <div className="flex items-start gap-4">
                <Avatar name={profile.displayName} tone={profile.avatarTone} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xl font-bold text-slate-900">{profile.displayName}</h3>
                    <span className="text-xs font-medium text-slate-500">
                      ·{' '}
                      {profile.activeStatus === 'focusing' ? (
                        <span className="text-emerald-700">
                          Focusing Now
                          {profile.activeCommunityName ? ` in ${profile.activeCommunityName}` : ''}
                        </span>
                      ) : profile.activeStatus === 'break' ? (
                        <span className="text-amber-700">On Break</span>
                      ) : (
                        <span>Offline</span>
                      )}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                    {profile.bio || 'No bio added yet.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-200">
                <div>
                  <div className="text-xs text-slate-500">Total Focus Time</div>
                  <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                    {formatFocusDetailed(profile.totalFocusMinutes)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Sessions Completed</div>
                  <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                    {profile.sessionsCompleted}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Avg Session</div>
                  <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                    {profile.sessionsCompleted > 0
                      ? `${Math.round(profile.totalFocusMinutes / profile.sessionsCompleted)}m`
                      : '0m'}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900 mb-3">
                  Recent Study Sessions
                </h4>
                {sessions.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">
                    No focus sessions logged yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {sessions.map((s) => (
                      <div
                        key={s.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate flex items-center gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{s.task || 'Focused Study Block'}</span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {s.communityName || 'Solo Focus'} · {formatTimestampDate(s.completedAt)}
                          </div>
                        </div>
                        <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span>{s.durationMinutes}m</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
