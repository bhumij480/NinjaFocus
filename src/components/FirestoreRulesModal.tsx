import { useState } from 'react';
import { X, Copy, Check } from 'lucide-react';

interface FirestoreRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FIRESTORE_RULES_SNIPPET = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    match /{document=**} {
      allow read, write: if false;
    }

    function isSignedIn() {
      return request.auth != null;
    }

    function incoming() {
      return request.resource.data;
    }

    function existing() {
      return resource.data;
    }

    function isValidId(id) {
      return id is string && id.size() >= 1 && id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$');
    }

    function isValidTone(tone) {
      return tone in ['indigo', 'slate', 'emerald', 'amber', 'rose', 'cyan'];
    }

    function isValidStatus(status) {
      return status in ['idle', 'focusing', 'break'];
    }

    function isValidCategory(cat) {
      return cat in [
        'Computer Science',
        'Medicine & Bio',
        'Mathematics',
        'Languages',
        'Exam Prep',
        'Design & Arts',
        'General'
      ];
    }

    function isCommunityMember(communityId) {
      return isSignedIn() &&
        exists(/databases/$(database)/documents/communities/$(communityId)/members/$(request.auth.uid));
    }

    function isValidPublicProfileShape(data, userId) {
      return data.keys().hasAll([
          'uid', 'displayName', 'bio', 'avatarTone',
          'totalFocusMinutes', 'sessionsCompleted',
          'activeStatus', 'activeCommunityId', 'activeCommunityName',
          'activeTask', 'createdAt', 'updatedAt'
        ]) &&
        data.keys().hasOnly([
          'uid', 'displayName', 'bio', 'avatarTone',
          'totalFocusMinutes', 'sessionsCompleted',
          'activeStatus', 'activeCommunityId', 'activeCommunityName',
          'activeTask', 'createdAt', 'updatedAt'
        ]) &&
        data.uid is string && data.uid == userId &&
        data.displayName is string && data.displayName.size() >= 1 && data.displayName.size() <= 60 &&
        data.bio is string && data.bio.size() <= 240 &&
        data.avatarTone is string && isValidTone(data.avatarTone) &&
        data.totalFocusMinutes is number && data.totalFocusMinutes >= 0 &&
        data.sessionsCompleted is int && data.sessionsCompleted >= 0 &&
        data.activeStatus is string && isValidStatus(data.activeStatus) &&
        data.activeCommunityId is string && data.activeCommunityId.size() <= 128 &&
        data.activeCommunityName is string && data.activeCommunityName.size() <= 80 &&
        data.activeTask is string && data.activeTask.size() <= 120 &&
        data.createdAt is timestamp &&
        data.updatedAt is timestamp;
    }

    match /publicProfiles/{userId} {
      allow get, list: if true;

      allow create: if isSignedIn() &&
        isValidId(userId) &&
        request.auth.uid == userId &&
        isValidPublicProfileShape(incoming(), userId) &&
        incoming().totalFocusMinutes == 0 &&
        incoming().sessionsCompleted == 0 &&
        incoming().createdAt == request.time &&
        incoming().updatedAt == request.time;

      allow update: if isSignedIn() &&
        isValidId(userId) &&
        request.auth.uid == userId &&
        isValidPublicProfileShape(incoming(), userId) &&
        incoming().uid == existing().uid &&
        incoming().createdAt == existing().createdAt &&
        incoming().updatedAt == request.time &&
        (
          incoming().diff(existing()).affectedKeys().hasOnly(['displayName', 'bio', 'avatarTone', 'updatedAt']) ||
          incoming().diff(existing()).affectedKeys().hasOnly([
            'activeStatus', 'activeCommunityId', 'activeCommunityName', 'activeTask', 'updatedAt'
          ]) ||
          (
            incoming().diff(existing()).affectedKeys().hasOnly([
              'totalFocusMinutes', 'sessionsCompleted', 'activeStatus', 'activeTask', 'updatedAt'
            ]) &&
            incoming().totalFocusMinutes > existing().totalFocusMinutes &&
            incoming().totalFocusMinutes <= existing().totalFocusMinutes + 180 &&
            incoming().sessionsCompleted == existing().sessionsCompleted + 1
          )
        );

      allow delete: if false;
    }

    function isValidPrivateUser(data, userId) {
      return data.keys().hasAll([
          'uid', 'email', 'focusDuration', 'shortBreakDuration',
          'longBreakDuration', 'soundEnabled', 'createdAt', 'updatedAt'
        ]) &&
        data.keys().hasOnly([
          'uid', 'email', 'focusDuration', 'shortBreakDuration',
          'longBreakDuration', 'soundEnabled', 'createdAt', 'updatedAt'
        ]) &&
        data.uid is string && data.uid == userId &&
        data.email is string && data.email.size() <= 160 &&
        data.focusDuration is int && data.focusDuration >= 5 && data.focusDuration <= 180 &&
        data.shortBreakDuration is int && data.shortBreakDuration >= 1 && data.shortBreakDuration <= 60 &&
        data.longBreakDuration is int && data.longBreakDuration >= 5 && data.longBreakDuration <= 90 &&
        data.soundEnabled is bool &&
        data.createdAt is timestamp &&
        data.updatedAt is timestamp;
    }

    match /users/{userId} {
      allow get: if isSignedIn() && isValidId(userId) && request.auth.uid == userId;
      allow list: if false;

      allow create: if isSignedIn() &&
        isValidId(userId) &&
        request.auth.uid == userId &&
        isValidPrivateUser(incoming(), userId) &&
        incoming().createdAt == request.time &&
        incoming().updatedAt == request.time;

      allow update: if isSignedIn() &&
        isValidId(userId) &&
        request.auth.uid == userId &&
        isValidPrivateUser(incoming(), userId) &&
        incoming().uid == existing().uid &&
        incoming().createdAt == existing().createdAt &&
        incoming().updatedAt == request.time &&
        incoming().diff(existing()).affectedKeys().hasOnly([
          'focusDuration', 'shortBreakDuration', 'longBreakDuration', 'soundEnabled', 'updatedAt'
        ]);

      allow delete: if false;

      match /joinedCommunities/{communityId} {
        allow get, list: if isSignedIn() && isValidId(userId) && request.auth.uid == userId;

        allow create: if isSignedIn() &&
          isValidId(userId) &&
          isValidId(communityId) &&
          request.auth.uid == userId &&
          incoming().keys().hasAll(['communityId', 'name', 'category', 'joinedAt']) &&
          incoming().keys().hasOnly(['communityId', 'name', 'category', 'joinedAt']) &&
          incoming().communityId == communityId &&
          incoming().name is string && incoming().name.size() >= 1 && incoming().name.size() <= 80 &&
          incoming().category is string && isValidCategory(incoming().category) &&
          incoming().joinedAt == request.time;

        allow update: if isSignedIn() &&
          isValidId(userId) &&
          isValidId(communityId) &&
          request.auth.uid == userId &&
          incoming().keys().hasAll(['communityId', 'name', 'category', 'joinedAt']) &&
          incoming().keys().hasOnly(['communityId', 'name', 'category', 'joinedAt']) &&
          incoming().diff(existing()).affectedKeys().hasOnly(['name', 'category']) &&
          incoming().name is string && incoming().name.size() >= 1 && incoming().name.size() <= 80 &&
          incoming().category is string && isValidCategory(incoming().category);

        allow delete: if isSignedIn() &&
          isValidId(userId) &&
          isValidId(communityId) &&
          request.auth.uid == userId;
      }
    }

    function isValidCommunityShape(data) {
      return data.keys().hasAll([
          'name', 'description', 'category', 'dailyGoalHours',
          'ownerId', 'ownerName', 'memberCount', 'totalFocusMinutes',
          'createdAt', 'updatedAt'
        ]) &&
        data.keys().hasOnly([
          'name', 'description', 'category', 'dailyGoalHours',
          'ownerId', 'ownerName', 'memberCount', 'totalFocusMinutes',
          'createdAt', 'updatedAt'
        ]) &&
        data.name is string && data.name.size() >= 1 && data.name.size() <= 80 &&
        data.description is string && data.description.size() >= 1 && data.description.size() <= 400 &&
        data.category is string && isValidCategory(data.category) &&
        data.dailyGoalHours is number && data.dailyGoalHours >= 1 && data.dailyGoalHours <= 16 &&
        data.ownerId is string && isValidId(data.ownerId) &&
        data.ownerName is string && data.ownerName.size() >= 1 && data.ownerName.size() <= 60 &&
        data.memberCount is int && data.memberCount >= 0 &&
        data.totalFocusMinutes is number && data.totalFocusMinutes >= 0 &&
        data.createdAt is timestamp &&
        data.updatedAt is timestamp;
    }

    match /communities/{communityId} {
      allow get, list: if true;

      allow create: if isSignedIn() &&
        isValidId(communityId) &&
        isValidCommunityShape(incoming()) &&
        incoming().ownerId == request.auth.uid &&
        incoming().memberCount == 1 &&
        incoming().totalFocusMinutes == 0 &&
        incoming().createdAt == request.time &&
        incoming().updatedAt == request.time &&
        existsAfter(/databases/$(database)/documents/communities/$(communityId)/members/$(request.auth.uid));

      allow update: if isSignedIn() &&
        isValidId(communityId) &&
        isValidCommunityShape(incoming()) &&
        incoming().ownerId == existing().ownerId &&
        incoming().createdAt == existing().createdAt &&
        incoming().updatedAt == request.time &&
        (
          (
            existing().ownerId == request.auth.uid &&
            incoming().diff(existing()).affectedKeys().hasOnly([
              'name', 'description', 'category', 'dailyGoalHours', 'updatedAt'
            ])
          ) ||
          (
            incoming().diff(existing()).affectedKeys().hasOnly(['memberCount', 'updatedAt']) &&
            incoming().memberCount == existing().memberCount + 1 &&
            !exists(/databases/$(database)/documents/communities/$(communityId)/members/$(request.auth.uid)) &&
            existsAfter(/databases/$(database)/documents/communities/$(communityId)/members/$(request.auth.uid))
          ) ||
          (
            incoming().diff(existing()).affectedKeys().hasOnly(['memberCount', 'updatedAt']) &&
            incoming().memberCount == existing().memberCount - 1 &&
            exists(/databases/$(database)/documents/communities/$(communityId)/members/$(request.auth.uid)) &&
            !existsAfter(/databases/$(database)/documents/communities/$(communityId)/members/$(request.auth.uid))
          ) ||
          (
            isCommunityMember(communityId) &&
            incoming().diff(existing()).affectedKeys().hasOnly(['totalFocusMinutes', 'updatedAt']) &&
            incoming().totalFocusMinutes > existing().totalFocusMinutes &&
            incoming().totalFocusMinutes <= existing().totalFocusMinutes + 180
          )
        );

      allow delete: if isSignedIn() &&
        isValidId(communityId) &&
        existing().ownerId == request.auth.uid;

      function isValidMemberShape(data, memberId) {
        return data.keys().hasAll([
            'uid', 'displayName', 'avatarTone', 'role',
            'communityFocusMinutes', 'activeStatus', 'activeTask',
            'joinedAt', 'updatedAt'
          ]) &&
          data.keys().hasOnly([
            'uid', 'displayName', 'avatarTone', 'role',
            'communityFocusMinutes', 'activeStatus', 'activeTask',
            'joinedAt', 'updatedAt'
          ]) &&
          data.uid is string && data.uid == memberId &&
          data.displayName is string && data.displayName.size() >= 1 && data.displayName.size() <= 60 &&
          data.avatarTone is string && isValidTone(data.avatarTone) &&
          data.role in ['owner', 'member'] &&
          data.communityFocusMinutes is number && data.communityFocusMinutes >= 0 &&
          data.activeStatus is string && isValidStatus(data.activeStatus) &&
          data.activeTask is string && data.activeTask.size() <= 120 &&
          data.joinedAt is timestamp &&
          data.updatedAt is timestamp;
      }

      match /members/{memberId} {
        allow get, list: if true;

        allow create: if isSignedIn() &&
          isValidId(communityId) &&
          isValidId(memberId) &&
          request.auth.uid == memberId &&
          isValidMemberShape(incoming(), memberId) &&
          incoming().communityFocusMinutes == 0 &&
          incoming().joinedAt == request.time &&
          incoming().updatedAt == request.time &&
          (
            (incoming().role == 'owner' &&
              getAfter(/databases/$(database)/documents/communities/$(communityId)).data.ownerId == request.auth.uid) ||
            (incoming().role == 'member' &&
              exists(/databases/$(database)/documents/communities/$(communityId)))
          );

        allow update: if isSignedIn() &&
          isValidId(communityId) &&
          isValidId(memberId) &&
          request.auth.uid == memberId &&
          isValidMemberShape(incoming(), memberId) &&
          incoming().uid == existing().uid &&
          incoming().role == existing().role &&
          incoming().joinedAt == existing().joinedAt &&
          incoming().updatedAt == request.time &&
          (
            incoming().diff(existing()).affectedKeys().hasOnly([
              'displayName', 'avatarTone', 'activeStatus', 'activeTask', 'updatedAt'
            ]) ||
            (
              incoming().diff(existing()).affectedKeys().hasOnly([
                'communityFocusMinutes', 'activeStatus', 'activeTask', 'updatedAt'
              ]) &&
              incoming().communityFocusMinutes > existing().communityFocusMinutes &&
              incoming().communityFocusMinutes <= existing().communityFocusMinutes + 180
            )
          );

        allow delete: if isSignedIn() &&
          isValidId(communityId) &&
          isValidId(memberId) &&
          (
            request.auth.uid == memberId ||
            get(/databases/$(database)/documents/communities/$(communityId)).data.ownerId == request.auth.uid
          );
      }

      function isValidMessageShape(data) {
        return data.keys().hasAll([
            'authorId', 'authorName', 'authorAvatarTone',
            'authorFocusMinutes', 'text', 'type', 'createdAt'
          ]) &&
          data.keys().hasOnly([
            'authorId', 'authorName', 'authorAvatarTone',
            'authorFocusMinutes', 'text', 'type', 'createdAt'
          ]) &&
          data.authorId is string && data.authorId == request.auth.uid &&
          data.authorName is string && data.authorName.size() >= 1 && data.authorName.size() <= 60 &&
          data.authorAvatarTone is string && isValidTone(data.authorAvatarTone) &&
          data.authorFocusMinutes is number && data.authorFocusMinutes >= 0 &&
          data.text is string && data.text.size() >= 1 && data.text.size() <= 1000 &&
          data.type in ['message', 'session_completed'] &&
          data.createdAt is timestamp;
      }

      match /messages/{messageId} {
        allow get, list: if isSignedIn() && isCommunityMember(communityId);

        allow create: if isSignedIn() &&
          isValidId(communityId) &&
          isValidId(messageId) &&
          isCommunityMember(communityId) &&
          isValidMessageShape(incoming()) &&
          incoming().createdAt == request.time;

        allow update: if false;

        allow delete: if isSignedIn() &&
          isValidId(communityId) &&
          isValidId(messageId) &&
          (
            existing().authorId == request.auth.uid ||
            get(/databases/$(database)/documents/communities/$(communityId)).data.ownerId == request.auth.uid
          );
      }
    }

    function isValidFocusSessionShape(data) {
      return data.keys().hasAll([
          'uid', 'displayName', 'communityId', 'communityName',
          'task', 'durationMinutes', 'mode', 'completedAt'
        ]) &&
        data.keys().hasOnly([
          'uid', 'displayName', 'communityId', 'communityName',
          'task', 'durationMinutes', 'mode', 'completedAt'
        ]) &&
        data.uid is string && data.uid == request.auth.uid &&
        data.displayName is string && data.displayName.size() >= 1 && data.displayName.size() <= 60 &&
        data.communityId is string && data.communityId.size() <= 128 &&
        data.communityName is string && data.communityName.size() <= 80 &&
        data.task is string && data.task.size() <= 120 &&
        data.durationMinutes is int && data.durationMinutes >= 1 && data.durationMinutes <= 180 &&
        data.mode in ['focus', 'deep_work'] &&
        data.completedAt is timestamp;
    }

    match /focusSessions/{sessionId} {
      allow get, list: if true;

      allow create: if isSignedIn() &&
        isValidId(sessionId) &&
        isValidFocusSessionShape(incoming()) &&
        incoming().completedAt == request.time;

      allow update, delete: if false;
    }
  }
}`;

export function FirestoreRulesModal({ isOpen, onClose }: FirestoreRulesModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(FIRESTORE_RULES_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="rules-modal-title" className="text-base font-semibold text-slate-900">
            Firebase Setup & Firestore Security Rules
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            aria-label="Close setup guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto clean-scroll space-y-4">
          <div className="text-xs text-slate-600 space-y-1.5 leading-relaxed">
            <p>
              <strong>1. Enable Sign-in Providers:</strong> In Firebase Console (project{' '}
              <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">ninjafocus-4973c</code>),
              open <strong>Authentication → Sign-in method</strong> and enable{' '}
              <strong>Email/Password</strong> and <strong>Google</strong>.
            </p>
            <p>
              <strong>2. Publish Firestore Rules:</strong> Open{' '}
              <strong>Firestore Database → Rules</strong>, paste the rules below, and click{' '}
              <strong>Publish</strong>.
            </p>
          </div>

          <div className="relative border border-slate-200 rounded-lg bg-slate-950 text-slate-100">
            <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 text-xs text-slate-400">
              <span className="font-mono">firestore.rules</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-white bg-slate-800 hover:bg-slate-700 rounded transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Rules'}</span>
              </button>
            </div>
            <pre className="p-4 text-xs font-mono overflow-x-auto max-h-80 clean-scroll leading-relaxed">
              {FIRESTORE_RULES_SNIPPET}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
