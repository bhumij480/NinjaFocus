import React, { useState } from 'react';
import { X } from 'lucide-react';
import { COMMUNITY_CATEGORIES, CommunityCategory, PublicProfile } from '../types';
import { createCommunity } from '../services/studyService';
import { isPermissionDeniedError } from '../lib/firebase';

interface CreateCommunityModalProps {
  isOpen: boolean;
  profile: PublicProfile | null;
  onClose: () => void;
  onCreated: (communityId: string) => void;
  onPermissionError: () => void;
}

export function CreateCommunityModal({
  isOpen,
  profile,
  onClose,
  onCreated,
  onPermissionError,
}: CreateCommunityModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CommunityCategory>('Computer Science');
  const [description, setDescription] = useState('');
  const [dailyGoalHours, setDailyGoalHours] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const id = await createCommunity(profile, {
        name,
        description,
        category,
        dailyGoalHours,
      });
      setName('');
      setDescription('');
      setDailyGoalHours(2);
      onCreated(id);
      onClose();
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        onPermissionError();
        setError('Missing Firestore permissions. Update your Firestore rules in Firebase Console and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to create community.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-community-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="create-community-title" className="text-lg font-semibold text-slate-900">
            Create Study Community
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Community Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Late Night Systems & Algorithms"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Subject Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CommunityCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {COMMUNITY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Daily Focus Goal (hours)
              </label>
              <input
                type="number"
                min={1}
                max={16}
                step={1}
                value={dailyGoalHours}
                onChange={(e) => setDailyGoalHours(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Description & Study Norms
            </label>
            <textarea
              required
              rows={3}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share what members are studying, typical Pomodoro cadence, and check-in expectations."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-none"
            />
            <div className="mt-1 text-right text-xs text-slate-400 tabular-nums">
              {description.length}/400
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              {submitting ? 'Creating...' : 'Create Community'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
