import { useMemo, useState } from 'react';
import { Search, Trophy } from 'lucide-react';
import { PublicProfile } from '../types';
import { formatFocusDetailed } from '../lib/format';
import { Avatar } from './Avatar';

interface LeaderboardViewProps {
  profiles: PublicProfile[];
  currentUserId: string | null;
  loading: boolean;
  onSelectProfile: (uid: string) => void;
}

export function LeaderboardView({
  profiles,
  currentUserId,
  loading,
  onSelectProfile,
}: LeaderboardViewProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.bio.toLowerCase().includes(q)
    );
  }, [profiles, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Focus Leaderboard & Public Profiles
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verified Pomodoro focus hours synced to every scholar&apos;s public profile. Click any row to inspect their study history.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a scholar..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Loading focus leaderboard...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Trophy className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900">No scholar profiles found</h3>
            <p className="mt-1 text-sm text-slate-500">
              Complete a Pomodoro session to appear on the public focus hours leaderboard.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4 w-16">Rank</th>
                  <th className="py-3 px-4">Scholar</th>
                  <th className="py-3 px-4">Live Status</th>
                  <th className="py-3 px-4 text-right">Sessions</th>
                  <th className="py-3 px-4 text-right">Total Focus Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((p, index) => {
                  const isMe = p.uid === currentUserId;
                  return (
                    <tr
                      key={p.uid}
                      onClick={() => onSelectProfile(p.uid)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        #{index + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={p.displayName} tone={p.avatarTone} size="sm" />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {p.displayName}
                              {isMe && (
                                <span className="ml-2 text-xs font-medium text-blue-700">
                                  (You)
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 truncate max-w-xs">
                              {p.bio || 'No bio yet'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {p.activeStatus === 'focusing' ? (
                          <span className="font-medium text-emerald-700">
                            Focusing{p.activeCommunityName ? ` · ${p.activeCommunityName}` : ''}
                          </span>
                        ) : p.activeStatus === 'break' ? (
                          <span className="font-medium text-amber-700">On Break</span>
                        ) : (
                          <span className="text-slate-400">Offline</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {p.sessionsCompleted}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {formatFocusDetailed(p.totalFocusMinutes)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
