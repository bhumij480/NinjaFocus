import {
  collection,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AvatarTone,
  Community,
  CommunityCategory,
  PublicProfile,
  StudyStatus,
  UserPrivate,
} from '../types';

const TONES: AvatarTone[] = ['indigo', 'slate', 'emerald', 'amber', 'rose', 'cyan'];

function pickToneForUid(uid: string): AvatarTone {
  let sum = 0;
  for (let i = 0; i < uid.length; i += 1) {
    sum += uid.charCodeAt(i);
  }
  return TONES[sum % TONES.length];
}

export function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export async function ensureUserDocuments(
  user: User,
  preferredName?: string
): Promise<{ profile: PublicProfile; privateData: UserPrivate }> {
  const uid = user.uid;
  const profileRef = doc(db, 'publicProfiles', uid);
  const privateRef = doc(db, 'users', uid);

  const fallbackName =
    clampStr(preferredName || user.displayName || user.email?.split('@')[0] || 'Scholar', 60) ||
    'Scholar';
  const email = clampStr(user.email || '', 160);

  let existingProfileSnap;
  try {
    existingProfileSnap = await getDoc(profileRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `publicProfiles/${uid}`);
  }

  let existingPrivateSnap;
  try {
    existingPrivateSnap = await getDoc(privateRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  const batch = writeBatch(db);
  let needsCommit = false;

  let profileData: PublicProfile;
  if (!existingProfileSnap.exists()) {
    profileData = {
      uid,
      displayName: fallbackName,
      bio: 'Building daily deep work habits.',
      avatarTone: pickToneForUid(uid),
      totalFocusMinutes: 0,
      sessionsCompleted: 0,
      activeStatus: 'idle',
      activeCommunityId: '',
      activeCommunityName: '',
      activeTask: '',
    };
    batch.set(profileRef, {
      ...profileData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    needsCommit = true;
  } else {
    profileData = existingProfileSnap.data() as PublicProfile;
  }

  let privateData: UserPrivate;
  if (!existingPrivateSnap.exists()) {
    privateData = {
      uid,
      email,
      focusDuration: 25,
      shortBreakDuration: 5,
      longBreakDuration: 15,
      soundEnabled: true,
    };
    batch.set(privateRef, {
      ...privateData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    needsCommit = true;
  } else {
    privateData = existingPrivateSnap.data() as UserPrivate;
  }

  if (needsCommit) {
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }

  return { profile: profileData, privateData };
}

export async function updateProfileDetails(
  uid: string,
  displayName: string,
  bio: string,
  avatarTone: AvatarTone,
  joinedCommunityIds: string[]
): Promise<void> {
  const safeName = clampStr(displayName, 60);
  if (!safeName) throw new Error('Display name cannot be empty.');
  const safeBio = clampStr(bio, 240);

  const batch = writeBatch(db);
  batch.update(doc(db, 'publicProfiles', uid), {
    displayName: safeName,
    bio: safeBio,
    avatarTone,
    updatedAt: serverTimestamp(),
  });

  // Sync display name and tone across joined community member cards
  for (const cid of joinedCommunityIds.slice(0, 30)) {
    batch.update(doc(db, 'communities', cid, 'members', uid), {
      displayName: safeName,
      avatarTone,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${uid}`);
  }
}

export async function updateTimerPreferences(
  uid: string,
  prefs: {
    focusDuration: number;
    shortBreakDuration: number;
    longBreakDuration: number;
    soundEnabled: boolean;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      focusDuration: Math.min(180, Math.max(5, Math.round(prefs.focusDuration))),
      shortBreakDuration: Math.min(60, Math.max(1, Math.round(prefs.shortBreakDuration))),
      longBreakDuration: Math.min(90, Math.max(5, Math.round(prefs.longBreakDuration))),
      soundEnabled: Boolean(prefs.soundEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateLiveStudyPresence(
  uid: string,
  params: {
    activeStatus: StudyStatus;
    activeCommunityId: string;
    activeCommunityName: string;
    activeTask: string;
    isCommunityMember: boolean;
  }
): Promise<void> {
  const safeTask = clampStr(params.activeTask, 120);
  const safeCommunityId = clampStr(params.activeCommunityId, 128);
  const safeCommunityName = clampStr(params.activeCommunityName, 80);

  const batch = writeBatch(db);
  batch.update(doc(db, 'publicProfiles', uid), {
    activeStatus: params.activeStatus,
    activeCommunityId: safeCommunityId,
    activeCommunityName: safeCommunityName,
    activeTask: safeTask,
    updatedAt: serverTimestamp(),
  });

  if (safeCommunityId && params.isCommunityMember) {
    batch.update(doc(db, 'communities', safeCommunityId, 'members', uid), {
      activeStatus: params.activeStatus,
      activeTask: safeTask,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${uid}`);
  }
}

export async function createCommunity(
  profile: PublicProfile,
  input: {
    name: string;
    description: string;
    category: CommunityCategory;
    dailyGoalHours: number;
  }
): Promise<string> {
  const safeName = clampStr(input.name, 80);
  const safeDesc = clampStr(input.description, 400);
  if (!safeName || !safeDesc) {
    throw new Error('Community name and description are required.');
  }

  const communityRef = doc(collection(db, 'communities'));
  const communityId = communityRef.id;
  const memberRef = doc(db, 'communities', communityId, 'members', profile.uid);
  const joinedRef = doc(db, 'users', profile.uid, 'joinedCommunities', communityId);

  const batch = writeBatch(db);
  batch.set(communityRef, {
    name: safeName,
    description: safeDesc,
    category: input.category,
    dailyGoalHours: Math.min(16, Math.max(1, Number(input.dailyGoalHours) || 2)),
    ownerId: profile.uid,
    ownerName: clampStr(profile.displayName, 60),
    memberCount: 1,
    totalFocusMinutes: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(memberRef, {
    uid: profile.uid,
    displayName: clampStr(profile.displayName, 60),
    avatarTone: profile.avatarTone,
    role: 'owner',
    communityFocusMinutes: 0,
    activeStatus: 'idle',
    activeTask: '',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(joinedRef, {
    communityId,
    name: safeName,
    category: input.category,
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return communityId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `communities/${communityId}`);
  }
}

export async function joinCommunity(
  profile: PublicProfile,
  community: Community
): Promise<void> {
  const communityRef = doc(db, 'communities', community.id);
  const memberRef = doc(db, 'communities', community.id, 'members', profile.uid);
  const joinedRef = doc(db, 'users', profile.uid, 'joinedCommunities', community.id);

  const batch = writeBatch(db);
  batch.set(memberRef, {
    uid: profile.uid,
    displayName: clampStr(profile.displayName, 60),
    avatarTone: profile.avatarTone,
    role: 'member',
    communityFocusMinutes: 0,
    activeStatus: 'idle',
    activeTask: '',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(communityRef, {
    memberCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  batch.set(joinedRef, {
    communityId: community.id,
    name: clampStr(community.name, 80),
    category: community.category,
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `communities/${community.id}/members/${profile.uid}`);
  }
}

export async function leaveCommunity(uid: string, communityId: string): Promise<void> {
  const communityRef = doc(db, 'communities', communityId);
  const memberRef = doc(db, 'communities', communityId, 'members', uid);
  const joinedRef = doc(db, 'users', uid, 'joinedCommunities', communityId);

  const batch = writeBatch(db);
  batch.delete(memberRef);
  batch.update(communityRef, {
    memberCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  batch.delete(joinedRef);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communities/${communityId}/members/${uid}`);
  }
}

export async function sendCommunityMessage(
  profile: PublicProfile,
  communityId: string,
  text: string
): Promise<void> {
  const safeText = clampStr(text, 1000);
  if (!safeText) return;

  const messageRef = doc(collection(db, 'communities', communityId, 'messages'));
  try {
    await setDoc(messageRef, {
      authorId: profile.uid,
      authorName: clampStr(profile.displayName, 60),
      authorAvatarTone: profile.avatarTone,
      authorFocusMinutes: Math.max(0, Math.round(profile.totalFocusMinutes)),
      text: safeText,
      type: 'message',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `communities/${communityId}/messages/${messageRef.id}`);
  }
}

export async function logCompletedFocusSession(params: {
  profile: PublicProfile;
  durationMinutes: number;
  mode: 'focus' | 'deep_work';
  task: string;
  community: Community | null;
  isCommunityMember: boolean;
}): Promise<void> {
  const { profile, durationMinutes, mode, task, community, isCommunityMember } = params;
  const safeMinutes = Math.min(180, Math.max(1, Math.round(durationMinutes)));
  const safeTask = clampStr(task, 120);
  const useCommunity = community && isCommunityMember ? community : null;

  const sessionRef = doc(collection(db, 'focusSessions'));
  const profileRef = doc(db, 'publicProfiles', profile.uid);

  const batch = writeBatch(db);

  batch.set(sessionRef, {
    uid: profile.uid,
    displayName: clampStr(profile.displayName, 60),
    communityId: useCommunity ? useCommunity.id : '',
    communityName: useCommunity ? clampStr(useCommunity.name, 80) : 'Solo Focus',
    task: safeTask,
    durationMinutes: safeMinutes,
    mode,
    completedAt: serverTimestamp(),
  });

  batch.update(profileRef, {
    totalFocusMinutes: increment(safeMinutes),
    sessionsCompleted: increment(1),
    activeStatus: 'idle',
    activeTask: '',
    updatedAt: serverTimestamp(),
  });

  if (useCommunity) {
    const communityRef = doc(db, 'communities', useCommunity.id);
    const memberRef = doc(db, 'communities', useCommunity.id, 'members', profile.uid);
    const msgRef = doc(collection(db, 'communities', useCommunity.id, 'messages'));

    batch.update(communityRef, {
      totalFocusMinutes: increment(safeMinutes),
      updatedAt: serverTimestamp(),
    });

    batch.update(memberRef, {
      communityFocusMinutes: increment(safeMinutes),
      activeStatus: 'idle',
      activeTask: '',
      updatedAt: serverTimestamp(),
    });

    const summaryTask = safeTask ? ` on "${safeTask}"` : '';
    batch.set(msgRef, {
      authorId: profile.uid,
      authorName: clampStr(profile.displayName, 60),
      authorAvatarTone: profile.avatarTone,
      authorFocusMinutes: Math.max(0, Math.round(profile.totalFocusMinutes + safeMinutes)),
      text: `Completed a ${safeMinutes}m focus session${summaryTask}.`,
      type: 'session_completed',
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `focusSessions/${sessionRef.id}`);
  }
}
