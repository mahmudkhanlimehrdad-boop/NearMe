import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  Conversation,
  FriendRequestRecord,
  LikeRecord,
  MatchRecord,
  NotificationItem,
  SavedProfile,
  UserProfile,
} from '../types/nearme';
import { makePairId, sanitizeText } from '../utils/validation';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface PeerRelationshipState {
  matchId?: string;
  likeType?: 'like' | 'superlike' | 'pass';
  receivedLikeType?: 'like' | 'superlike';
  outgoingRequest?: FriendRequestRecord;
  incomingRequest?: FriendRequestRecord;
  saved?: boolean;
}

export interface RelationshipSnapshot {
  matchesByPeer: Record<string, string>;
  sentLikesByPeer: Record<string, LikeRecord['type']>;
  receivedLikesByPeer: Record<string, LikeRecord['type']>;
  outgoingRequestsByPeer: Record<string, FriendRequestRecord>;
  incomingRequestsByPeer: Record<string, FriendRequestRecord>;
  savedUids: Record<string, boolean>;
}

export function getPeerRelationshipState(
  snapshot: RelationshipSnapshot | null | undefined,
  peerUid: string
): PeerRelationshipState {
  if (!snapshot) return {};
  const rawReceivedLike = snapshot.receivedLikesByPeer[peerUid];
  return {
    matchId: snapshot.matchesByPeer[peerUid],
    likeType: snapshot.sentLikesByPeer[peerUid],
    receivedLikeType:
      rawReceivedLike === 'like' || rawReceivedLike === 'superlike' ? rawReceivedLike : undefined,
    outgoingRequest: snapshot.outgoingRequestsByPeer[peerUid],
    incomingRequest: snapshot.incomingRequestsByPeer[peerUid],
    saved: Boolean(snapshot.savedUids[peerUid]),
  };
}

export async function getRelationshipSnapshot(uid: string): Promise<RelationshipSnapshot> {
  const snapshot: RelationshipSnapshot = {
    matchesByPeer: {},
    sentLikesByPeer: {},
    receivedLikesByPeer: {},
    outgoingRequestsByPeer: {},
    incomingRequestsByPeer: {},
    savedUids: {},
  };

  try {
    const [mA, mB, sentLikes, recLikes, outReqs, inReqs, savedSnap] = await Promise.all([
      getDocs(query(collection(db, 'matches'), where('userA', '==', uid))),
      getDocs(query(collection(db, 'matches'), where('userB', '==', uid))),
      getDocs(query(collection(db, 'likes'), where('fromUid', '==', uid))),
      getDocs(query(collection(db, 'likes'), where('toUid', '==', uid))),
      getDocs(query(collection(db, 'friend_requests'), where('fromUid', '==', uid))),
      getDocs(query(collection(db, 'friend_requests'), where('toUid', '==', uid))),
      getDocs(query(collection(db, 'saved_profiles'), where('ownerUid', '==', uid))),
    ]);

    for (const d of [...mA.docs, ...mB.docs]) {
      const m = d.data() as MatchRecord;
      if (m.status === 'active') {
        const peer = m.userA === uid ? m.userB : m.userA;
        snapshot.matchesByPeer[peer] = m.matchId;
      }
    }

    for (const d of sentLikes.docs) {
      const l = d.data() as LikeRecord;
      snapshot.sentLikesByPeer[l.toUid] = l.type;
    }

    for (const d of recLikes.docs) {
      const l = d.data() as LikeRecord;
      snapshot.receivedLikesByPeer[l.fromUid] = l.type;
    }

    for (const d of outReqs.docs) {
      const r = d.data() as FriendRequestRecord;
      snapshot.outgoingRequestsByPeer[r.toUid] = r;
    }

    for (const d of inReqs.docs) {
      const r = d.data() as FriendRequestRecord;
      snapshot.incomingRequestsByPeer[r.fromUid] = r;
    }

    for (const d of savedSnap.docs) {
      const s = d.data() as SavedProfile;
      snapshot.savedUids[s.targetUid] = true;
    }
  } catch {
    // Gracefully return partial snapshot if any sub-query fails
  }

  return snapshot;
}

export async function recordInteraction(params: {
  fromUid: string;
  fromName: string;
  toUid: string;
  type: 'like' | 'superlike' | 'pass';
}): Promise<{ matched: boolean; matchId?: string; targetProfile?: UserProfile }> {
  const { fromUid, fromName, toUid, type } = params;
  const safeFromName = sanitizeText(fromName || 'NearMe Member', 60) || 'NearMe Member';
  const likeId = `${fromUid}_${toUid}`;
  const reverseLikeId = `${toUid}_${fromUid}`;
  const pairId = makePairId(fromUid, toUid);

  try {
    const result = await runTransaction(db, async (tx) => {
      const likeRef = doc(db, 'likes', likeId);
      const reverseRef = doc(db, 'likes', reverseLikeId);
      const matchRef = doc(db, 'matches', pairId);
      const convRef = doc(db, 'conversations', pairId);

      const existingLikeSnap = await tx.get(likeRef);
      const reverseSnap = await tx.get(reverseRef);
      const existingMatchSnap = await tx.get(matchRef);
      const existingConvSnap = await tx.get(convRef);

      if (existingLikeSnap.exists()) {
        tx.update(likeRef, { type });
      } else {
        tx.set(likeRef, {
          likeId,
          fromUid,
          toUid,
          type,
          createdAt: serverTimestamp(),
        });
      }

      const reverseType = reverseSnap.exists() ? (reverseSnap.data() as LikeRecord).type : null;
      const isMutual =
        (type === 'like' || type === 'superlike') &&
        (reverseType === 'like' || reverseType === 'superlike');

      if (isMutual && (!existingMatchSnap.exists() || existingMatchSnap.data()?.status !== 'active')) {
        const [userA, userB] = fromUid < toUid ? [fromUid, toUid] : [toUid, fromUid];
        if (existingMatchSnap.exists()) {
          tx.update(matchRef, { status: 'active', updatedAt: serverTimestamp() });
        } else {
          tx.set(matchRef, {
            matchId: pairId,
            userA,
            userB,
            status: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (!existingConvSnap.exists()) {
          tx.set(convRef, {
            conversationId: pairId,
            matchId: pairId,
            userA,
            userB,
            lastMessagePreview: '',
            unreadA: 0,
            unreadB: 0,
            typingA: false,
            typingB: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        tx.set(doc(db, 'notifications', notifId), {
          notificationId: notifId,
          recipientUid: toUid,
          actorUid: fromUid,
          type: 'match',
          title: 'New Mutual Match',
          body: `${safeFromName} matched with you!`.slice(0, 300),
          read: false,
          link: `/messages/${pairId}`,
          createdAt: serverTimestamp(),
        });

        return { matched: true, matchId: pairId };
      }

      if (type === 'like' || type === 'superlike') {
        const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        tx.set(doc(db, 'notifications', notifId), {
          notificationId: notifId,
          recipientUid: toUid,
          actorUid: fromUid,
          type: 'like',
          title: type === 'superlike' ? 'New Super Like' : 'New Like',
          body: `${safeFromName} liked your profile.`.slice(0, 300),
          read: false,
          link: '/likes',
          createdAt: serverTimestamp(),
        });
      }

      return { matched: false };
    });

    let targetProfile: UserProfile | undefined;
    if (result.matched) {
      const pSnap = await getDoc(doc(db, 'profiles', toUid));
      if (pSnap.exists()) targetProfile = pSnap.data() as UserProfile;
    }
    return { ...result, targetProfile };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `likes/${likeId}`);
  }
}

export async function sendFriendRequest(params: {
  fromUid: string;
  fromName: string;
  fromPhotoUrl?: string;
  toUid: string;
  introMessage?: string;
}): Promise<{ status: 'pending' | 'matched'; matchId?: string; request?: FriendRequestRecord }> {
  const { fromUid, fromName, fromPhotoUrl, toUid, introMessage } = params;
  const safeFromName = sanitizeText(fromName || 'NearMe Member', 60) || 'NearMe Member';
  const safePhotoUrl = fromPhotoUrl ? fromPhotoUrl.slice(0, 1024) : '';
  const cleanIntro = sanitizeText(introMessage || '', 400);
  const outgoingId = `${fromUid}_${toUid}`;
  const incomingId = `${toUid}_${fromUid}`;
  const pairId = makePairId(fromUid, toUid);
  const [userA, userB] = fromUid < toUid ? [fromUid, toUid] : [toUid, fromUid];

  try {
    const res = await runTransaction(db, async (tx) => {
      const matchRef = doc(db, 'matches', pairId);
      const convRef = doc(db, 'conversations', pairId);
      const outgoingRef = doc(db, 'friend_requests', outgoingId);
      const incomingRef = doc(db, 'friend_requests', incomingId);
      const ownLikeRef = doc(db, 'likes', outgoingId);
      const reverseLikeRef = doc(db, 'likes', incomingId);

      const [matchSnap, convSnap, outgoingSnap, incomingSnap, ownLikeSnap, reverseLikeSnap] =
        await Promise.all([
          tx.get(matchRef),
          tx.get(convRef),
          tx.get(outgoingRef),
          tx.get(incomingRef),
          tx.get(ownLikeRef),
          tx.get(reverseLikeRef),
        ]);

      const alreadyMatched = matchSnap.exists() && matchSnap.data()?.status === 'active';
      const hasIncomingPending =
        incomingSnap.exists() && incomingSnap.data()?.status === 'pending';
      const reverseLikeType = reverseLikeSnap.exists()
        ? (reverseLikeSnap.data() as LikeRecord).type
        : null;
      const hasReverseLike = reverseLikeType === 'like' || reverseLikeType === 'superlike';

      if (alreadyMatched || hasIncomingPending || hasReverseLike) {
        if (!alreadyMatched) {
          if (hasIncomingPending) {
            tx.update(incomingRef, {
              status: 'accepted',
              updatedAt: serverTimestamp(),
            });
          } else {
            if (ownLikeSnap.exists()) {
              tx.update(ownLikeRef, { type: 'like' });
            } else {
              tx.set(ownLikeRef, {
                likeId: outgoingId,
                fromUid,
                toUid,
                type: 'like',
                createdAt: serverTimestamp(),
              });
            }
          }

          if (matchSnap.exists()) {
            tx.update(matchRef, { status: 'active', updatedAt: serverTimestamp() });
          } else {
            tx.set(matchRef, {
              matchId: pairId,
              userA,
              userB,
              status: 'active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        const existingConv = convSnap.exists() ? (convSnap.data() as Conversation) : null;
        const isSenderA = userA === fromUid;

        if (!existingConv) {
          tx.set(convRef, {
            conversationId: pairId,
            matchId: pairId,
            userA,
            userB,
            lastMessagePreview: cleanIntro ? cleanIntro.slice(0, 200) : '',
            ...(cleanIntro ? { lastSenderUid: fromUid } : {}),
            unreadA: cleanIntro && !isSenderA ? 1 : 0,
            unreadB: cleanIntro && isSenderA ? 1 : 0,
            typingA: false,
            typingB: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (cleanIntro) {
          tx.update(convRef, {
            lastMessagePreview: cleanIntro.slice(0, 200),
            lastSenderUid: fromUid,
            unreadA: isSenderA ? existingConv.unreadA || 0 : (existingConv.unreadA || 0) + 1,
            unreadB: isSenderA ? (existingConv.unreadB || 0) + 1 : existingConv.unreadB || 0,
            updatedAt: serverTimestamp(),
          });
        }

        if (cleanIntro) {
          const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          tx.set(doc(db, 'conversations', pairId, 'messages', msgId), {
            messageId: msgId,
            conversationId: pairId,
            senderUid: fromUid,
            recipientUid: toUid,
            text: cleanIntro,
            read: false,
            createdAt: serverTimestamp(),
          });
        }

        const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        tx.set(doc(db, 'notifications', notifId), {
          notificationId: notifId,
          recipientUid: toUid,
          actorUid: fromUid,
          type: cleanIntro ? 'message' : 'friend_accepted',
          title: safeFromName,
          body: cleanIntro ? cleanIntro.slice(0, 120) : `${safeFromName} connected with you!`,
          read: false,
          link: `/messages/${pairId}`,
          createdAt: serverTimestamp(),
        });

        return { status: 'matched' as const, matchId: pairId };
      }

      if (outgoingSnap.exists()) {
        tx.update(outgoingRef, {
          status: 'pending',
          fromName: safeFromName,
          ...(safePhotoUrl ? { fromPhotoUrl: safePhotoUrl } : {}),
          ...(cleanIntro ? { introMessage: cleanIntro } : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(outgoingRef, {
          requestId: outgoingId,
          fromUid,
          toUid,
          fromName: safeFromName,
          ...(safePhotoUrl ? { fromPhotoUrl: safePhotoUrl } : {}),
          ...(cleanIntro ? { introMessage: cleanIntro } : {}),
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (!ownLikeSnap.exists()) {
        tx.set(ownLikeRef, {
          likeId: outgoingId,
          fromUid,
          toUid,
          type: 'like',
          createdAt: serverTimestamp(),
        });
      } else if ((ownLikeSnap.data() as LikeRecord).type === 'pass') {
        tx.update(ownLikeRef, { type: 'like' });
      }

      const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        recipientUid: toUid,
        actorUid: fromUid,
        type: 'friend_request',
        title: safeFromName,
        body: cleanIntro ? cleanIntro.slice(0, 120) : `${safeFromName} sent you a friend request.`,
        read: false,
        link: '/likes?tab=requests',
        createdAt: serverTimestamp(),
      });

      const localRequest: FriendRequestRecord = {
        requestId: outgoingId,
        fromUid,
        toUid,
        fromName: safeFromName,
        ...(safePhotoUrl ? { fromPhotoUrl: safePhotoUrl } : {}),
        ...(cleanIntro ? { introMessage: cleanIntro } : {}),
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      return { status: 'pending' as const, request: localRequest };
    });

    return res;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `friend_requests/${outgoingId}`);
  }
}

export async function acceptFriendRequest(params: {
  currentUid: string;
  currentName: string;
  requesterUid: string;
}): Promise<{ matchId: string }> {
  const { currentUid, currentName, requesterUid } = params;
  const reqId = `${requesterUid}_${currentUid}`;
  const pairId = makePairId(currentUid, requesterUid);
  const [userA, userB] = currentUid < requesterUid ? [currentUid, requesterUid] : [requesterUid, currentUid];
  const safeName = sanitizeText(currentName || 'NearMe Member', 60) || 'NearMe Member';

  try {
    return await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'friend_requests', reqId);
      const matchRef = doc(db, 'matches', pairId);
      const convRef = doc(db, 'conversations', pairId);

      const [reqSnap, matchSnap, convSnap] = await Promise.all([
        tx.get(reqRef),
        tx.get(matchRef),
        tx.get(convRef),
      ]);

      if (!reqSnap.exists()) {
        throw new Error('Friend request not found');
      }
      const reqData = reqSnap.data() as FriendRequestRecord;

      tx.update(reqRef, {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });

      if (matchSnap.exists()) {
        if (matchSnap.data()?.status !== 'active') {
          tx.update(matchRef, { status: 'active', updatedAt: serverTimestamp() });
        }
      } else {
        tx.set(matchRef, {
          matchId: pairId,
          userA,
          userB,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const introPreview = sanitizeText(reqData.introMessage || '', 200);
      if (!convSnap.exists()) {
        tx.set(convRef, {
          conversationId: pairId,
          matchId: pairId,
          userA,
          userB,
          lastMessagePreview: introPreview,
          unreadA: 0,
          unreadB: 0,
          typingA: false,
          typingB: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (introPreview) {
        tx.update(convRef, {
          lastMessagePreview: introPreview,
          updatedAt: serverTimestamp(),
        });
      }

      const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        recipientUid: requesterUid,
        actorUid: currentUid,
        type: 'friend_accepted',
        title: safeName,
        body: `${safeName} accepted your friend request!`,
        read: false,
        link: `/messages/${pairId}`,
        createdAt: serverTimestamp(),
      });

      return { matchId: pairId };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `friend_requests/${reqId}`);
  }
}

export async function declineFriendRequest(currentUid: string, requesterUid: string): Promise<void> {
  const reqId = `${requesterUid}_${currentUid}`;
  try {
    await updateDoc(doc(db, 'friend_requests', reqId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friend_requests/${reqId}`);
  }
}

export async function cancelFriendRequest(fromUid: string, toUid: string): Promise<void> {
  const reqId = `${fromUid}_${toUid}`;
  try {
    await deleteDoc(doc(db, 'friend_requests', reqId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friend_requests/${reqId}`);
  }
}

export async function getIncomingFriendRequestsWithProfiles(uid: string): Promise<
  Array<{ request: FriendRequestRecord; profile: UserProfile }>
> {
  try {
    const snap = await getDocs(query(collection(db, 'friend_requests'), where('toUid', '==', uid)));
    const pending = snap.docs
      .map((d) => d.data() as FriendRequestRecord)
      .filter((r) => r.status === 'pending');

    const results: Array<{ request: FriendRequestRecord; profile: UserProfile }> = [];
    await Promise.all(
      pending.map(async (req) => {
        try {
          const pSnap = await getDoc(doc(db, 'profiles', req.fromUid));
          if (pSnap.exists()) {
            results.push({ request: req, profile: pSnap.data() as UserProfile });
          }
        } catch {
          // Skip blocked
        }
      })
    );
    return results;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'friend_requests');
  }
}

export async function getOutgoingFriendRequestsWithProfiles(uid: string): Promise<
  Array<{ request: FriendRequestRecord; profile: UserProfile }>
> {
  try {
    const snap = await getDocs(query(collection(db, 'friend_requests'), where('fromUid', '==', uid)));
    const pending = snap.docs
      .map((d) => d.data() as FriendRequestRecord)
      .filter((r) => r.status === 'pending');

    const results: Array<{ request: FriendRequestRecord; profile: UserProfile }> = [];
    await Promise.all(
      pending.map(async (req) => {
        try {
          const pSnap = await getDoc(doc(db, 'profiles', req.toUid));
          if (pSnap.exists()) {
            results.push({ request: req, profile: pSnap.data() as UserProfile });
          }
        } catch {
          // Skip blocked
        }
      })
    );
    return results;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'friend_requests');
  }
}

export async function getPairFriendIntroNote(
  myUid: string,
  peerUid: string
): Promise<{ senderUid: string; text: string } | null> {
  try {
    const [inSnap, outSnap] = await Promise.all([
      getDoc(doc(db, 'friend_requests', `${peerUid}_${myUid}`)).catch(() => null),
      getDoc(doc(db, 'friend_requests', `${myUid}_${peerUid}`)).catch(() => null),
    ]);
    const candidates: FriendRequestRecord[] = [];
    if (inSnap && inSnap.exists()) candidates.push(inSnap.data() as FriendRequestRecord);
    if (outSnap && outSnap.exists()) candidates.push(outSnap.data() as FriendRequestRecord);
    const withMsg = candidates.find((c) => Boolean(c.introMessage?.trim()));
    return withMsg && withMsg.introMessage
      ? { senderUid: withMsg.fromUid, text: withMsg.introMessage }
      : null;
  } catch {
    return null;
  }
}

export async function toggleSaveProfile(ownerUid: string, targetUid: string): Promise<boolean> {
  const saveId = `${ownerUid}_${targetUid}`;
  const ref = doc(db, 'saved_profiles', saveId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await deleteDoc(ref);
      return false;
    }
    await setDoc(ref, {
      saveId,
      ownerUid,
      targetUid,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `saved_profiles/${saveId}`);
  }
}

export async function getSavedProfilesWithProfiles(uid: string): Promise<
  Array<{ save: SavedProfile; profile: UserProfile }>
> {
  try {
    const snap = await getDocs(
      query(collection(db, 'saved_profiles'), where('ownerUid', '==', uid))
    );
    const saves = snap.docs.map((d) => d.data() as SavedProfile);
    const results: Array<{ save: SavedProfile; profile: UserProfile }> = [];
    await Promise.all(
      saves.map(async (save) => {
        try {
          const pSnap = await getDoc(doc(db, 'profiles', save.targetUid));
          if (pSnap.exists()) {
            const p = pSnap.data() as UserProfile;
            if (p.accountStatus === 'active') {
              results.push({ save, profile: p });
            }
          }
        } catch {
          // Skip inaccessible
        }
      })
    );
    return results;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'saved_profiles');
  }
}

export async function undoLike(fromUid: string, toUid: string): Promise<void> {
  const likeId = `${fromUid}_${toUid}`;
  try {
    await deleteDoc(doc(db, 'likes', likeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `likes/${likeId}`);
  }
}

export async function unmatchUser(uid: string, otherUid: string): Promise<void> {
  const pairId = makePairId(uid, otherUid);
  try {
    await updateDoc(doc(db, 'matches', pairId), {
      status: 'unmatched',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `matches/${pairId}`);
  }
}

export async function blockUser(blockerUid: string, blockedUid: string): Promise<void> {
  const blockId = `${blockerUid}_${blockedUid}`;
  const pairId = makePairId(blockerUid, blockedUid);
  const batch = writeBatch(db);

  batch.set(doc(db, 'blocked_users', blockId), {
    blockId,
    blockerUid,
    blockedUid,
    createdAt: serverTimestamp(),
  });

  // Immediately revoke any active match in the same flow if present
  try {
    const matchSnap = await getDoc(doc(db, 'matches', pairId));
    if (matchSnap.exists() && matchSnap.data()?.status === 'active') {
      batch.update(doc(db, 'matches', pairId), {
        status: 'unmatched',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `blocked_users/${blockId}`);
  }
}

export async function unblockUser(blockerUid: string, blockedUid: string): Promise<void> {
  const blockId = `${blockerUid}_${blockedUid}`;
  try {
    await deleteDoc(doc(db, 'blocked_users', blockId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `blocked_users/${blockId}`);
  }
}

export async function isUserBlocked(blockerUid: string, targetUid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'blocked_users', `${blockerUid}_${targetUid}`));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function submitReport(params: {
  reporterUid: string;
  targetUid: string;
  targetType: 'profile' | 'photo' | 'message' | 'privacy';
  targetId?: string;
  reason: string;
  details?: string;
}): Promise<void> {
  const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reportId,
      reporterUid: params.reporterUid,
      targetUid: params.targetUid,
      targetType: params.targetType,
      ...(params.targetId ? { targetId: params.targetId } : {}),
      reason: sanitizeText(params.reason, 100),
      details: sanitizeText(params.details || '', 1000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function getActiveMatchesWithProfiles(uid: string): Promise<
  Array<{ match: MatchRecord; profile: UserProfile }>
> {
  try {
    const [qA, qB] = await Promise.all([
      getDocs(query(collection(db, 'matches'), where('userA', '==', uid))),
      getDocs(query(collection(db, 'matches'), where('userB', '==', uid))),
    ]);

    const matchDocs = [...qA.docs, ...qB.docs]
      .map((d) => d.data() as MatchRecord)
      .filter((m) => m.status === 'active');

    const results: Array<{ match: MatchRecord; profile: UserProfile }> = [];
    await Promise.all(
      matchDocs.map(async (match) => {
        const otherUid = match.userA === uid ? match.userB : match.userA;
        try {
          const pSnap = await getDoc(doc(db, 'profiles', otherUid));
          if (pSnap.exists()) {
            const profile = pSnap.data() as UserProfile;
            if (profile.accountStatus === 'active') {
              results.push({ match, profile });
            }
          }
        } catch {
          // Skip inaccessible
        }
      })
    );
    return results;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'matches');
  }
}

export async function getSentLikesWithProfiles(uid: string): Promise<
  Array<{ like: LikeRecord; profile: UserProfile }>
> {
  try {
    const snap = await getDocs(query(collection(db, 'likes'), where('fromUid', '==', uid)));
    const likes = snap.docs
      .map((d) => d.data() as LikeRecord)
      .filter((l) => l.type === 'like' || l.type === 'superlike');

    const results: Array<{ like: LikeRecord; profile: UserProfile }> = [];
    await Promise.all(
      likes.map(async (like) => {
        try {
          const pSnap = await getDoc(doc(db, 'profiles', like.toUid));
          if (pSnap.exists()) {
            results.push({ like, profile: pSnap.data() as UserProfile });
          }
        } catch {
          // Skip blocked
        }
      })
    );
    return results;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'likes');
  }
}

export async function getReceivedLikesWithProfiles(uid: string): Promise<
  Array<{ like: LikeRecord; profile: UserProfile }>
> {
  try {
    const snap = await getDocs(query(collection(db, 'likes'), where('toUid', '==', uid)));
    const likes = snap.docs
      .map((d) => d.data() as LikeRecord)
      .filter((l) => l.type === 'like' || l.type === 'superlike');

    const results: Array<{ like: LikeRecord; profile: UserProfile }> = [];
    await Promise.all(
      likes.map(async (like) => {
        try {
          const pSnap = await getDoc(doc(db, 'profiles', like.fromUid));
          if (pSnap.exists()) {
            results.push({ like, profile: pSnap.data() as UserProfile });
          }
        } catch {
          // Skip blocked
        }
      })
    );
    return results;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'likes');
  }
}

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void
): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('recipientUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => d.data() as NotificationItem)
        .sort((a, b) => {
          const ta = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          const tb = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
          return tb - ta;
        });
      onData(sorted);
    },
    (err) => {
      console.error('Notifications listener error:', err);
    }
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}
