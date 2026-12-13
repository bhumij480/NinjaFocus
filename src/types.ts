import { Timestamp } from 'firebase/firestore';

export type AvatarTone = 'indigo' | 'slate' | 'emerald' | 'amber' | 'rose' | 'cyan';
export type StudyStatus = 'idle' | 'focusing' | 'break';

export const COMMUNITY_CATEGORIES = [
  'Computer Science',
  'Medicine & Bio',
  'Mathematics',
  'Languages',
  'Exam Prep',
  'Design & Arts',
  'General',
] as const;

export type CommunityCategory = (typeof COMMUNITY_CATEGORIES)[number];

export interface PublicProfile {
  uid: string;
  displayName: string;
  bio: string;
  avatarTone: AvatarTone;
  totalFocusMinutes: number;
  sessionsCompleted: number;
  activeStatus: StudyStatus;
  activeCommunityId: string;
  activeCommunityName: string;
  activeTask: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserPrivate {
  uid: string;
  email: string;
  focusDuration: number;
  shortBreakDuration: number;
  longBreakDuration: number;
  soundEnabled: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface JoinedCommunity {
  communityId: string;
  name: string;
  category: CommunityCategory;
  joinedAt?: Timestamp | null;
}

export interface Community {
  id: string;
  name: string;
  description: string;
  category: CommunityCategory;
  dailyGoalHours: number;
  ownerId: string;
  ownerName: string;
  memberCount: number;
  totalFocusMinutes: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CommunityMember {
  uid: string;
  displayName: string;
  avatarTone: AvatarTone;
  role: 'owner' | 'member';
  communityFocusMinutes: number;
  activeStatus: StudyStatus;
  activeTask: string;
  joinedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CommunityMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarTone: AvatarTone;
  authorFocusMinutes: number;
  text: string;
  type: 'message' | 'session_completed';
  createdAt?: Timestamp | null;
}

export interface FocusSession {
  id: string;
  uid: string;
  displayName: string;
  communityId: string;
  communityName: string;
  task: string;
  durationMinutes: number;
  mode: 'focus' | 'deep_work';
  completedAt?: Timestamp | null;
}
