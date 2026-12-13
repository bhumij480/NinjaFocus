import { Timestamp } from 'firebase/firestore';
import { AvatarTone } from '../types';

export const AVATAR_TONE_STYLES: Record<
  AvatarTone,
  { bg: string; text: string; ring: string; label: string }
> = {
  indigo: {
    bg: 'bg-blue-700',
    text: 'text-white',
    ring: 'ring-blue-200',
    label: 'Cobalt',
  },
  slate: {
    bg: 'bg-slate-800',
    text: 'text-white',
    ring: 'ring-slate-300',
    label: 'Slate',
  },
  emerald: {
    bg: 'bg-emerald-700',
    text: 'text-white',
    ring: 'ring-emerald-200',
    label: 'Emerald',
  },
  amber: {
    bg: 'bg-amber-600',
    text: 'text-white',
    ring: 'ring-amber-200',
    label: 'Amber',
  },
  rose: {
    bg: 'bg-rose-700',
    text: 'text-white',
    ring: 'ring-rose-200',
    label: 'Rose',
  },
  cyan: {
    bg: 'bg-cyan-700',
    text: 'text-white',
    ring: 'ring-cyan-200',
    label: 'Cyan',
  },
};

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'NF';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatFocusHours(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const hours = mins / 60;
  if (hours < 0.1 && mins > 0) {
    return `${mins}m`;
  }
  return `${hours.toFixed(1)}h`;
}

export function formatFocusDetailed(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} hr${h === 1 ? '' : 's'}`;
  return `${h}h ${m}m`;
}

export function formatTimerDisplay(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimestampTime(ts?: Timestamp | null): string {
  if (!ts) return 'Just now';
  try {
    const date = ts.toDate();
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Just now';
  }
}

export function formatTimestampDate(ts?: Timestamp | null): string {
  if (!ts) return 'Today';
  try {
    const date = ts.toDate();
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'Today';
  }
}
