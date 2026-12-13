import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, CheckCircle2, Volume2, VolumeX } from 'lucide-react';
import { Community, PublicProfile, UserPrivate } from '../types';
import { formatFocusDetailed, formatTimerDisplay } from '../lib/format';
import { playCompletionChime } from '../lib/sound';
import {
  logCompletedFocusSession,
  updateLiveStudyPresence,
  updateTimerPreferences,
} from '../services/studyService';

type TimerMode = 'focus' | 'deep_work' | 'short_break' | 'long_break';

interface PomodoroTimerProps {
  profile: PublicProfile | null;
  privatePrefs: UserPrivate | null;
  activeCommunity: Community | null;
  isCommunityMember: boolean;
  onRequireAuth: () => void;
  onJoinCommunity: (community: Community) => Promise<void>;
  onPermissionError: () => void;
}

const MODE_LABELS: Record<TimerMode, string> = {
  focus: 'Focus',
  deep_work: 'Deep Work',
  short_break: 'Short Break',
  long_break: 'Long Break',
};

export function PomodoroTimer({
  profile,
  privatePrefs,
  activeCommunity,
  isCommunityMember,
  onRequireAuth,
  onJoinCommunity,
  onPermissionError,
}: PomodoroTimerProps) {
  const defaultFocus = privatePrefs?.focusDuration ?? 25;
  const defaultShort = privatePrefs?.shortBreakDuration ?? 5;
  const defaultLong = privatePrefs?.longBreakDuration ?? 15;

  const [mode, setMode] = useState<TimerMode>('focus');
  const [customMinutes, setCustomMinutes] = useState<number>(defaultFocus);
  const [secondsLeft, setSecondsLeft] = useState<number>(defaultFocus * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [taskInput, setTaskInput] = useState('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(privatePrefs?.soundEnabled ?? true);
  const [savingSession, setSavingSession] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const endTimestampRef = useRef<number | null>(null);
  const totalDurationSecRef = useRef<number>(defaultFocus * 60);
  const completedLockRef = useRef<boolean>(false);

  // Sync user's saved preferences when loaded and idle
  useEffect(() => {
    if (!privatePrefs || isRunning) return;
    setSoundEnabled(privatePrefs.soundEnabled);
    if (mode === 'focus') {
      setCustomMinutes(privatePrefs.focusDuration);
      setSecondsLeft(privatePrefs.focusDuration * 60);
      totalDurationSecRef.current = privatePrefs.focusDuration * 60;
    } else if (mode === 'short_break') {
      setCustomMinutes(privatePrefs.shortBreakDuration);
      setSecondsLeft(privatePrefs.shortBreakDuration * 60);
      totalDurationSecRef.current = privatePrefs.shortBreakDuration * 60;
    } else if (mode === 'long_break') {
      setCustomMinutes(privatePrefs.longBreakDuration);
      setSecondsLeft(privatePrefs.longBreakDuration * 60);
      totalDurationSecRef.current = privatePrefs.longBreakDuration * 60;
    }
  }, [privatePrefs?.focusDuration, privatePrefs?.shortBreakDuration, privatePrefs?.longBreakDuration, privatePrefs?.soundEnabled]);

  const getModeDefaultMinutes = (nextMode: TimerMode): number => {
    switch (nextMode) {
      case 'focus':
        return defaultFocus;
      case 'deep_work':
        return 50;
      case 'short_break':
        return defaultShort;
      case 'long_break':
        return defaultLong;
    }
  };

  const selectMode = async (nextMode: TimerMode) => {
    if (isRunning) return;
    const mins = getModeDefaultMinutes(nextMode);
    setMode(nextMode);
    setCustomMinutes(mins);
    setSecondsLeft(mins * 60);
    totalDurationSecRef.current = mins * 60;
    setErrorNotice(null);
  };

  const adjustMinutes = (delta: number) => {
    if (isRunning) return;
    const maxMin = mode === 'short_break' || mode === 'long_break' ? 60 : 180;
    const minMin = mode === 'short_break' ? 1 : 5;
    const next = Math.min(maxMin, Math.max(minMin, customMinutes + delta));
    setCustomMinutes(next);
    setSecondsLeft(next * 60);
    totalDurationSecRef.current = next * 60;
  };

  const syncPresence = async (status: 'idle' | 'focusing' | 'break') => {
    if (!profile) return;
    try {
      await updateLiveStudyPresence(profile.uid, {
        activeStatus: status,
        activeCommunityId: activeCommunity && isCommunityMember ? activeCommunity.id : '',
        activeCommunityName: activeCommunity && isCommunityMember ? activeCommunity.name : '',
        activeTask: status === 'idle' ? '' : taskInput,
        isCommunityMember,
      });
    } catch {
      // Non-blocking presence update
    }
  };

  const finalizeSession = async (minutesStudied: number, isAutoComplete: boolean) => {
    if (completedLockRef.current) return;
    completedLockRef.current = true;
    setIsRunning(false);
    endTimestampRef.current = null;

    const isFocusMode = mode === 'focus' || mode === 'deep_work';
    if (soundEnabled && isAutoComplete) {
      playCompletionChime();
    }

    if (!isFocusMode) {
      await syncPresence('idle');
      setSessionNotice('Break complete. Ready for your next focus block.');
      const resetSecs = customMinutes * 60;
      setSecondsLeft(resetSecs);
      totalDurationSecRef.current = resetSecs;
      completedLockRef.current = false;
      return;
    }

    if (!profile) {
      setSessionNotice('Sign in to save your completed focus hours to your public profile.');
      const resetSecs = customMinutes * 60;
      setSecondsLeft(resetSecs);
      totalDurationSecRef.current = resetSecs;
      completedLockRef.current = false;
      return;
    }

    const clampedMinutes = Math.min(180, Math.max(1, Math.round(minutesStudied)));
    setSavingSession(true);
    setErrorNotice(null);
    try {
      await logCompletedFocusSession({
        profile,
        durationMinutes: clampedMinutes,
        mode: mode === 'deep_work' ? 'deep_work' : 'focus',
        task: taskInput,
        community: activeCommunity,
        isCommunityMember,
      });
      const targetText =
        activeCommunity && isCommunityMember
          ? `${activeCommunity.name} & your profile`
          : 'your profile';
      setSessionNotice(`Saved ${clampedMinutes} min focus session to ${targetText}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('permission')) {
        onPermissionError();
      }
      setErrorNotice('Could not save session to Firestore. Check your Firebase rules.');
    } finally {
      setSavingSession(false);
      const resetSecs = customMinutes * 60;
      setSecondsLeft(resetSecs);
      totalDurationSecRef.current = resetSecs;
      completedLockRef.current = false;
    }
  };

  // Accurate timestamp-based tick
  useEffect(() => {
    if (!isRunning) {
      document.title = 'NinjaFocus — Study Communities & Pomodoro Workspace';
      return;
    }

    const tick = () => {
      if (!endTimestampRef.current) return;
      const remaining = Math.ceil((endTimestampRef.current - Date.now()) / 1000);
      if (remaining <= 0) {
        setSecondsLeft(0);
        document.title = `00:00 · ${MODE_LABELS[mode]} Complete · NinjaFocus`;
        const fullMins = Math.round(totalDurationSecRef.current / 60);
        void finalizeSession(fullMins, true);
      } else {
        setSecondsLeft(remaining);
        document.title = `${formatTimerDisplay(remaining)} · ${MODE_LABELS[mode]} · NinjaFocus`;
      }
    };

    tick();
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [isRunning, mode]);

  // Reset document title on unmount
  useEffect(() => {
    return () => {
      document.title = 'NinjaFocus — Study Communities & Pomodoro Workspace';
    };
  }, []);

  const handleStart = async () => {
    if (!profile) {
      onRequireAuth();
      return;
    }
    setSessionNotice(null);
    setErrorNotice(null);
    completedLockRef.current = false;
    endTimestampRef.current = Date.now() + secondsLeft * 1000;
    setIsRunning(true);

    const status = mode === 'short_break' || mode === 'long_break' ? 'break' : 'focusing';
    await syncPresence(status);
  };

  const handlePause = async () => {
    setIsRunning(false);
    endTimestampRef.current = null;
    await syncPresence('idle');
  };

  const handleReset = async () => {
    setIsRunning(false);
    endTimestampRef.current = null;
    const secs = customMinutes * 60;
    setSecondsLeft(secs);
    totalDurationSecRef.current = secs;
    setSessionNotice(null);
    await syncPresence('idle');
  };

  const handleFinishEarly = async () => {
    const elapsedSec = totalDurationSecRef.current - secondsLeft;
    const elapsedMinutes = Math.floor(elapsedSec / 60);
    if (elapsedMinutes < 1) return;
    await finalizeSession(elapsedMinutes, false);
  };

  const toggleSound = async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (profile && privatePrefs) {
      try {
        await updateTimerPreferences(profile.uid, {
          focusDuration: privatePrefs.focusDuration,
          shortBreakDuration: privatePrefs.shortBreakDuration,
          longBreakDuration: privatePrefs.longBreakDuration,
          soundEnabled: next,
        });
      } catch {
        // Ignore preference error
      }
    }
  };

  const totalSec = totalDurationSecRef.current || customMinutes * 60;
  const progress = Math.min(1, Math.max(0, (totalSec - secondsLeft) / totalSec));
  const elapsedMinutes = Math.floor((totalSec - secondsLeft) / 60);
  const isBreak = mode === 'short_break' || mode === 'long_break';

  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
      {/* Header row: Mode tabs + sound toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['focus', 'deep_work', 'short_break', 'long_break'] as TimerMode[]).map((m) => (
            <button
              key={m}
              type="button"
              disabled={isRunning}
              onClick={() => selectMode(m)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === m
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 disabled:opacity-50'
              }`}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={toggleSound}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          aria-label={soundEnabled ? 'Mute completion chime' : 'Unmute completion chime'}
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span>{soundEnabled ? 'Chime On' : 'Muted'}</span>
        </button>
      </div>

      {/* Central Architectural Timer Dial */}
      <div className="py-8 flex flex-col items-center">
        <div className="relative w-64 h-64 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 256 256" aria-hidden="true">
            <circle
              cx="128"
              cy="128"
              r={radius}
              fill="none"
              stroke="#F1F5F9"
              strokeWidth="10"
            />
            <circle
              cx="128"
              cy="128"
              r={radius}
              fill="none"
              stroke={isBreak ? '#D97706' : '#1D4ED8'}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-300 ease-out"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xs font-medium text-slate-500 mb-1">
              {isRunning
                ? isBreak
                  ? 'Resting'
                  : 'Focusing Now'
                : `${MODE_LABELS[mode]} Session`}
            </span>
            <div
              className="font-mono text-5xl sm:text-6xl font-bold tracking-tight text-slate-900 tabular-nums"
              aria-live="polite"
            >
              {formatTimerDisplay(secondsLeft)}
            </div>
            {!isRunning && (
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustMinutes(-5)}
                  className="px-2 py-0.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded transition-colors tabular-nums"
                >
                  -5m
                </button>
                <span className="text-xs text-slate-500 tabular-nums">{customMinutes} min</span>
                <button
                  type="button"
                  onClick={() => adjustMinutes(5)}
                  className="px-2 py-0.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded transition-colors tabular-nums"
                >
                  +5m
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Task input */}
        <div className="w-full max-w-md mt-6">
          <label htmlFor="focus-task-input" className="sr-only">
            Study task
          </label>
          <input
            id="focus-task-input"
            type="text"
            maxLength={120}
            value={taskInput}
            onChange={(e) => setTaskInput(e.target.value)}
            disabled={isRunning}
            placeholder="What are you studying right now? (optional)"
            className="w-full px-4 py-2.5 text-sm text-center bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 disabled:text-slate-600"
          />
        </div>

        {/* Primary Action Controls */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {!isRunning ? (
            <button
              type="button"
              onClick={handleStart}
              disabled={savingSession}
              className={`inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                isBreak
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-blue-700 hover:bg-blue-800'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{profile ? `Start ${MODE_LABELS[mode]}` : 'Sign In to Start Focus'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePause}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Pause className="w-4 h-4 fill-current" />
              <span>Pause</span>
            </button>
          )}

          {!isBreak && elapsedMinutes >= 1 && (
            <button
              type="button"
              disabled={savingSession}
              onClick={handleFinishEarly}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Finish & Log ({elapsedMinutes}m)</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            disabled={isRunning && secondsLeft === totalSec}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>

        {/* Notices */}
        {sessionNotice && (
          <div className="mt-5 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 text-center">
            {sessionNotice}
          </div>
        )}
        {errorNotice && (
          <div className="mt-5 px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700 text-center">
            {errorNotice}
          </div>
        )}
      </div>

      {/* Footer Context Strip: Community link + personal logged hours */}
      <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-2">
          <span>Room:</span>
          {activeCommunity ? (
            <>
              <span className="font-semibold text-slate-900">{activeCommunity.name}</span>
              {!isCommunityMember && profile && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => void onJoinCommunity(activeCommunity)}
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Join room to sync hours
                  </button>
                </>
              )}
            </>
          ) : (
            <span className="font-medium text-slate-700">Solo Focus Mode</span>
          )}
        </div>

        {profile && (
          <div className="flex items-center gap-2 tabular-nums">
            <span>Profile Total:</span>
            <span className="font-semibold text-slate-900">
              {formatFocusDetailed(profile.totalFocusMinutes)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{profile.sessionsCompleted} sessions</span>
          </div>
        )}
      </div>
    </section>
  );
}
