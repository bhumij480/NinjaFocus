import { useMemo, useState } from 'react';
import { Plus, Search, ArrowRight, Users } from 'lucide-react';
import { COMMUNITY_CATEGORIES, Community, CommunityCategory } from '../types';
import { formatFocusHours } from '../lib/format';

interface CommunitiesViewProps {
  communities: Community[];
  joinedIds: Set<string>;
  loading: boolean;
  isSignedIn: boolean;
  onOpenCreate: () => void;
  onOpenRoom: (community: Community) => void;
  onJoin: (community: Community) => Promise<void>;
  onLeave: (communityId: string) => Promise<void>;
  onRequireAuth: () => void;
}

export function CommunitiesView({
  communities,
  joinedIds,
  loading,
  isSignedIn,
  onOpenCreate,
  onOpenRoom,
  onJoin,
  onLeave,
  onRequireAuth,
}: CommunitiesViewProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | CommunityCategory>('All');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return communities.filter((c) => {
      if (selectedCategory !== 'All' && c.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      );
    });
  }, [communities, search, selectedCategory]);

  const handleJoinToggle = async (community: Community, isJoined: boolean) => {
    if (!isSignedIn) {
      onRequireAuth();
      return;
    }
    setBusyId(community.id);
    try {
      if (isJoined) {
        await onLeave(community.id);
      } else {
        await onJoin(community);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Study Communities
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Join an existing focus group or launch your own room with shared Pomodoro accountability.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (isSignedIn ? onOpenCreate() : onRequireAuth())}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Create Community</span>
        </button>
      </div>

      {/* Search & Category Segmented Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="relative w-full lg:max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search communities..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto clean-scroll">
          {(['All', ...COMMUNITY_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-48 bg-white border border-slate-200 rounded-xl p-5 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Users className="w-9 h-9 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">
            {communities.length === 0 ? 'No communities created yet' : 'No matching communities'}
          </h3>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            {communities.length === 0
              ? 'Be the first to create a study community and invite peers to run Pomodoro sessions together.'
              : 'Try clearing your search term or switching to another subject category.'}
          </p>
          <button
            type="button"
            onClick={() => (isSignedIn ? onOpenCreate() : onRequireAuth())}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Create Community</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((community) => {
            const isJoined = joinedIds.has(community.id);
            const isBusy = busyId === community.id;
            return (
              <article
                key={community.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 tabular-nums">
                    <span className="font-medium text-blue-700">{community.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{community.memberCount} members</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatFocusHours(community.totalFocusMinutes)} focus</span>
                  </div>

                  <h3 className="mt-2 text-base font-semibold text-slate-900 leading-snug">
                    {community.name}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 line-clamp-3 leading-relaxed">
                    {community.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-500 truncate">
                    Host: <span className="font-medium text-slate-700">{community.ownerName}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleJoinToggle(community, isJoined)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        isJoined
                          ? 'text-slate-700 bg-slate-100 hover:bg-slate-200'
                          : 'text-blue-700 bg-blue-50 hover:bg-blue-100'
                      }`}
                    >
                      {isBusy ? '...' : isJoined ? 'Joined' : 'Join'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenRoom(community)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <span>Open Room</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
