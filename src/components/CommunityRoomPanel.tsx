import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { Send, Users, MessageSquare, LogIn } from 'lucide-react';
import { db, handleFirestoreError, isPermissionDeniedError, OperationType } from '../lib/firebase';
import { Community, CommunityMember, CommunityMessage, PublicProfile } from '../types';
import { formatFocusHours, formatTimestampTime } from '../lib/format';
import { Avatar } from './Avatar';
import { sendCommunityMessage } from '../services/studyService';

interface CommunityRoomPanelProps {
  community: Community | null;
  currentUserProfile: PublicProfile | null;
  isMember: boolean;
  authReady: boolean;
  onJoinCommunity: (community: Community) => Promise<void>;
  onRequireAuth: () => void;
  onSelectUserProfile: (uid: string) => void;
  onPermissionError: () => void;
}

export function CommunityRoomPanel({
  community,
  currentUserProfile,
  isMember,
  authReady,
  onJoinCommunity,
  onRequireAuth,
  onSelectUserProfile,
  onPermissionError,
}: CommunityRoomPanelProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'members'>('chat');
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [sending, setSending] = useState(false);
  const [joining, setJoining] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Subscribe to community members (publicly readable, zero PII)
  useEffect(() => {
    if (!community) {
      setMembers([]);
      return;
    }
    const path = `communities/${community.id}/members`;
    const q = query(
      collection(db, path),
      orderBy('communityFocusMinutes', 'desc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: CommunityMember[] = snap.docs.map((d) => d.data() as CommunityMember);
        setMembers(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onPermissionError();
          return;
        }
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [community?.id]);

  // Subscribe to community chat messages ONLY when signed in AND a member
  useEffect(() => {
    if (!authReady || !currentUserProfile || !community || !isMember) {
      setMessages([]);
      return;
    }

    const path = `communities/${community.id}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: CommunityMessage[] = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityMessage, 'id'>) }))
          .reverse();
        setMessages(list);
      },
      (err) => {
        if (isPermissionDeniedError(err)) {
          onPermissionError();
          return;
        }
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, currentUserProfile?.uid, community?.id, isMember]);

  useEffect(() => {
    if (activeTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeTab]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserProfile || !community || !isMember) return;
    const text = messageInput.trim();
    if (!text) return;

    setSending(true);
    setMessageInput('');
    try {
      await sendCommunityMessage(currentUserProfile, community.id, text);
    } catch (err) {
      setMessageInput(text);
      if (isPermissionDeniedError(err)) {
        onPermissionError();
      }
    } finally {
      setSending(false);
    }
  };

  const handleJoinClick = async () => {
    if (!community) return;
    if (!currentUserProfile) {
      onRequireAuth();
      return;
    }
    setJoining(true);
    try {
      await onJoinCommunity(community);
    } finally {
      setJoining(false);
    }
  };

  if (!community) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col items-center justify-center text-center min-h-[460px]">
        <Users className="w-8 h-8 text-slate-300 mb-3" />
        <h3 className="text-base font-semibold text-slate-900">Select or Create a Community</h3>
        <p className="mt-1.5 text-sm text-slate-500 max-w-xs">
          Join a study group from the sidebar or directory to see who is focusing now and chat with peers.
        </p>
      </section>
    );
  }

  const activeFocusCount = members.filter((m) => m.activeStatus === 'focusing').length;

  return (
    <section className="bg-white border border-slate-200 rounded-xl flex flex-col h-[560px] lg:h-[620px] overflow-hidden">
      {/* Room Header & Segmented Toggle */}
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 truncate">{community.name}</h3>
          <p className="text-xs text-slate-500 truncate tabular-nums">
            {community.category} · {members.length} members · {activeFocusCount} focusing
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'chat'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('members')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap tabular-nums ${
              activeTab === 'members'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Members ({members.length})</span>
          </button>
        </div>
      </div>

      {/* Tab Body */}
      {activeTab === 'chat' ? (
        !currentUserProfile || !isMember ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <MessageSquare className="w-8 h-8 text-slate-300 mb-3" />
            <h4 className="text-sm font-semibold text-slate-900">
              {currentUserProfile ? 'Join community to unlock room chat' : 'Sign in to join room chat'}
            </h4>
            <p className="mt-1.5 text-xs text-slate-500 max-w-xs leading-relaxed">
              Community chat is reserved for members studying together in {community.name}.
            </p>
            <button
              type="button"
              disabled={joining}
              onClick={handleJoinClick}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>
                {!currentUserProfile
                  ? 'Sign In'
                  : joining
                    ? 'Joining...'
                    : 'Join Community'}
              </span>
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto clean-scroll px-5 py-4 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400">
                  <p className="text-sm font-medium text-slate-600">No messages yet</p>
                  <p className="text-xs mt-1">
                    Say hello or share what you are focusing on today.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isSelf = msg.authorId === currentUserProfile.uid;
                  if (msg.type === 'session_completed') {
                    return (
                      <div
                        key={msg.id}
                        className="py-2 px-3 bg-emerald-50/70 border border-emerald-200/80 rounded-lg text-xs text-emerald-900 flex items-center justify-between gap-2"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => onSelectUserProfile(msg.authorId)}
                            className="font-semibold hover:underline"
                          >
                            {msg.authorName}
                          </button>{' '}
                          <span>{msg.text}</span>
                        </div>
                        <span className="text-[11px] text-emerald-700 shrink-0 tabular-nums">
                          {formatTimestampTime(msg.createdAt)}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectUserProfile(msg.authorId)}
                        className="shrink-0 focus:outline-none"
                        title={`View ${msg.authorName}'s profile`}
                      >
                        <Avatar name={msg.authorName} tone={msg.authorAvatarTone} size="sm" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => onSelectUserProfile(msg.authorId)}
                            className={`font-semibold hover:underline truncate ${
                              isSelf ? 'text-blue-700' : 'text-slate-900'
                            }`}
                          >
                            {msg.authorName}
                          </button>
                          <span className="text-slate-400 tabular-nums shrink-0">
                            {formatFocusHours(msg.authorFocusMinutes)} focus
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-400 tabular-nums shrink-0">
                            {formatTimestampTime(msg.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm text-slate-700 leading-relaxed break-words">
                          {msg.text}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="p-3 border-t border-slate-200 bg-slate-50/70 flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={1000}
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder={`Message ${community.name}...`}
                className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={sending || !messageInput.trim()}
                className="inline-flex items-center justify-center px-3.5 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )
      ) : (
        <div className="flex-1 overflow-y-auto clean-scroll divide-y divide-slate-100">
          {members.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              No members have joined yet.
            </div>
          ) : (
            members.map((member) => (
              <button
                key={member.uid}
                type="button"
                onClick={() => onSelectUserProfile(member.uid)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={member.displayName} tone={member.avatarTone} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                      <span className="truncate">{member.displayName}</span>
                      {member.role === 'owner' && (
                        <span className="text-xs font-normal text-slate-400">Host</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {member.activeStatus === 'focusing' ? (
                        <span className="text-emerald-700 font-medium">
                          Focusing{member.activeTask ? ` · ${member.activeTask}` : ''}
                        </span>
                      ) : member.activeStatus === 'break' ? (
                        <span className="text-amber-700 font-medium">On Break</span>
                      ) : (
                        <span>Idle</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                  {formatFocusHours(member.communityFocusMinutes)}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </section>
  );
}
