import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import type { ChatMessage, Conversation, MatchRecord, UserProfile } from '../types/nearme';
import { sanitizeText } from '../utils/validation';
import { db, handleFirestoreError, OperationType, storage } from './firebase';

export interface ConversationWithPeer {
  conversation: Conversation;
  peer: UserProfile | null;
}

export function subscribeConversations(
  uid: string,
  onData: (items: Conversation[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const listA = new Map<string, Conversation>();
  const listB = new Map<string, Conversation>();

  const emit = () => {
    const merged = new Map<string, Conversation>([...listA, ...listB]);
    const sorted = Array.from(merged.values()).sort((a, b) => {
      const ta = (a.updatedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
      const tb = (b.updatedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
      return tb - ta;
    });
    onData(sorted);
  };

  const unsubA = onSnapshot(
    query(collection(db, 'conversations'), where('userA', '==', uid)),
    (snap) => {
      listA.clear();
      snap.docs.forEach((d) => listA.set(d.id, d.data() as Conversation));
      emit();
    },
    (err) => {
      console.error('Conversations(userA) listener error:', err);
      onError?.(err);
    }
  );

  const unsubB = onSnapshot(
    query(collection(db, 'conversations'), where('userB', '==', uid)),
    (snap) => {
      listB.clear();
      snap.docs.forEach((d) => listB.set(d.id, d.data() as Conversation));
      emit();
    },
    (err) => {
      console.error('Conversations(userB) listener error:', err);
      onError?.(err);
    }
  );

  return () => {
    unsubA();
    unsubB();
  };
}

export function subscribeMessages(
  conversationId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'conversations', conversationId, 'messages'), orderBy('createdAt', 'asc')),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ChatMessage));
    },
    (err) => {
      console.error(`Messages listener error (${conversationId}):`, err);
      onError?.(err);
    }
  );
}

export async function getConversationById(conversationId: string): Promise<Conversation | null> {
  try {
    const snap = await getDoc(doc(db, 'conversations', conversationId));
    return snap.exists() ? (snap.data() as Conversation) : null;
  } catch {
    return null;
  }
}

export async function ensureConversation(
  conversationId: string,
  viewerUid: string
): Promise<Conversation | null> {
  const convRef = doc(db, 'conversations', conversationId);
  try {
    const convSnap = await getDoc(convRef);
    if (convSnap.exists()) {
      return convSnap.data() as Conversation;
    }

    const matchSnap = await getDoc(doc(db, 'matches', conversationId));
    if (!matchSnap.exists()) return null;
    const match = matchSnap.data() as MatchRecord;
    if (match.status !== 'active') return null;
    if (match.userA !== viewerUid && match.userB !== viewerUid) return null;

    try {
      await setDoc(convRef, {
        conversationId,
        matchId: conversationId,
        userA: match.userA,
        userB: match.userB,
        lastMessagePreview: '',
        unreadA: 0,
        unreadB: 0,
        typingA: false,
        typingB: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Handle race condition if peer created the conversation concurrently
    }

    const createdSnap = await getDoc(convRef);
    if (createdSnap.exists()) {
      return createdSnap.data() as Conversation;
    }

    return {
      conversationId,
      matchId: conversationId,
      userA: match.userA,
      userB: match.userB,
      lastMessagePreview: '',
      unreadA: 0,
      unreadB: 0,
      typingA: false,
      typingB: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch {
    return null;
  }
}

function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
}

async function compressChatImage(
  file: File
): Promise<{ blob: Blob; contentType: 'image/webp' | 'image/jpeg'; ext: 'webp' | 'jpg' }> {
  if (!isSupportedImageFile(file)) {
    throw new Error('errors.invalidImageType');
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    const finalizeBlob = (canvas: HTMLCanvasElement, mime: 'image/webp' | 'image/jpeg', ext: 'webp' | 'jpg', quality: number) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            if (blob.size <= 8 * 1024 * 1024) {
              resolve({ blob, contentType: mime, ext });
            } else if (quality > 0.55) {
              finalizeBlob(canvas, 'image/jpeg', 'jpg', 0.55);
            } else {
              reject(new Error('errors.imageTooLarge'));
            }
          } else if (mime === 'image/webp') {
            finalizeBlob(canvas, 'image/jpeg', 'jpg', 0.82);
          } else {
            reject(new Error('errors.invalidImageType'));
          }
        },
        mime,
        quality
      );
    };

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('errors.messageFailed'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      finalizeBlob(canvas, 'image/webp', 'webp', 0.82);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      // Fallback: if browser cannot decode into canvas (rare), upload raw only if rule-compliant
      if (
        ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) &&
        file.size <= 8 * 1024 * 1024
      ) {
        const ext = file.type === 'image/webp' ? 'webp' : 'jpg';
        resolve({
          blob: file,
          contentType: file.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
          ext,
        });
      } else {
        reject(new Error('errors.invalidImageType'));
      }
    };

    img.src = objectUrl;
  });
}

export async function sendChatMessage(params: {
  conversation: Conversation;
  senderUid: string;
  senderName: string;
  text?: string;
  imageFile?: File;
  onUploadProgress?: (pct: number) => void;
}): Promise<void> {
  const { conversation, senderUid, senderName, text, imageFile, onUploadProgress } = params;
  const recipientUid = conversation.userA === senderUid ? conversation.userB : conversation.userA;
  const cleanText = sanitizeText(text || '', 2000);
  if (!cleanText && !imageFile) return;

  let imageUrl = '';
  if (imageFile) {
    const compressed = await compressChatImage(imageFile);
    const objectName = `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${compressed.ext}`;
    const fileRef = ref(
      storage,
      `conversations/${conversation.conversationId}/attachments/${senderUid}/${objectName}`
    );

    try {
      await new Promise<void>((resolve, reject) => {
        const task = uploadBytesResumable(fileRef, compressed.blob, {
          contentType: compressed.contentType,
        });
        task.on(
          'state_changed',
          (snap) => {
            if (onUploadProgress && snap.totalBytes > 0) {
              onUploadProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
            }
          },
          reject,
          () => resolve()
        );
      });
      imageUrl = await getDownloadURL(fileRef);
    } catch (uploadErr) {
      const code =
        uploadErr && typeof uploadErr === 'object' && 'code' in uploadErr
          ? String(uploadErr.code)
          : '';
      const msg = uploadErr instanceof Error ? uploadErr.message : '';
      if (
        code.startsWith('storage/') ||
        msg.toLowerCase().includes('storage') ||
        msg.toLowerCase().includes('cors') ||
        msg.toLowerCase().includes('bucket')
      ) {
        throw new Error('errors.storageNotConfigured');
      }
      throw uploadErr;
    }
  }

  const convRef = doc(db, 'conversations', conversation.conversationId);
  const convSnap = await getDoc(convRef).catch(() => null);
  const isSenderA = conversation.userA === senderUid;
  const preview = (cleanText || '📷 Image').slice(0, 200);

  if (!convSnap?.exists()) {
    const matchSnap = await getDoc(doc(db, 'matches', conversation.conversationId)).catch(() => null);
    if (!matchSnap?.exists() || (matchSnap.data() as MatchRecord).status !== 'active') {
      throw new Error('errors.messageFailed');
    }
  }

  const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'conversations', conversation.conversationId, 'messages', messageId), {
    messageId,
    conversationId: conversation.conversationId,
    senderUid,
    recipientUid,
    ...(cleanText ? { text: cleanText } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    read: false,
    createdAt: serverTimestamp(),
  });

  if (convSnap?.exists()) {
    const existingConv = convSnap.data() as Conversation;
    const nextUnreadA = isSenderA ? existingConv.unreadA || 0 : (existingConv.unreadA || 0) + 1;
    const nextUnreadB = isSenderA ? (existingConv.unreadB || 0) + 1 : existingConv.unreadB || 0;
    batch.update(convRef, {
      lastMessagePreview: preview,
      lastSenderUid: senderUid,
      unreadA: nextUnreadA,
      unreadB: nextUnreadB,
      ...(isSenderA ? { typingA: false } : { typingB: false }),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(convRef, {
      conversationId: conversation.conversationId,
      matchId: conversation.conversationId,
      userA: conversation.userA,
      userB: conversation.userB,
      lastMessagePreview: preview,
      lastSenderUid: senderUid,
      unreadA: isSenderA ? 0 : 1,
      unreadB: isSenderA ? 1 : 0,
      typingA: false,
      typingB: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const safeSenderName = sanitizeText(senderName || 'NearMe Member', 60) || 'NearMe Member';
  const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  batch.set(doc(db, 'notifications', notifId), {
    notificationId: notifId,
    recipientUid,
    actorUid: senderUid,
    type: 'message',
    title: safeSenderName,
    body: (cleanText || 'Sent an image').slice(0, 120),
    read: false,
    link: `/messages/${conversation.conversationId}`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${conversation.conversationId}/messages`);
  }
}

export async function markConversationRead(
  conversation: Conversation,
  readerUid: string,
  unreadMessages: ChatMessage[]
): Promise<void> {
  const isA = conversation.userA === readerUid;
  const batch = writeBatch(db);
  let hasChanges = false;

  if ((isA && (conversation.unreadA || 0) > 0) || (!isA && (conversation.unreadB || 0) > 0)) {
    batch.update(doc(db, 'conversations', conversation.conversationId), {
      ...(isA ? { unreadA: 0 } : { unreadB: 0 }),
      updatedAt: serverTimestamp(),
    });
    hasChanges = true;
  }

  for (const m of unreadMessages) {
    if (!m.read && m.recipientUid === readerUid) {
      batch.update(
        doc(db, 'conversations', conversation.conversationId, 'messages', m.messageId),
        { read: true }
      );
      hasChanges = true;
    }
  }

  if (!hasChanges) return;
  try {
    await batch.commit();
  } catch {
    // Ignore minor read receipt race
  }
}

export async function setTypingStatus(
  conversation: Conversation,
  uid: string,
  isTyping: boolean
): Promise<void> {
  const isA = conversation.userA === uid;
  try {
    await updateDoc(doc(db, 'conversations', conversation.conversationId), {
      ...(isA ? { typingA: isTyping } : { typingB: isTyping }),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient typing indicator error
  }
}

export async function deleteConversation(conversationId: string): Promise<void> {
  try {
    const convRef = doc(db, 'conversations', conversationId);
    const convSnap = await getDoc(convRef).catch(() => null);
    const convData = convSnap?.exists() ? (convSnap.data() as Conversation) : null;

    let userA = convData?.userA;
    let userB = convData?.userB;
    if (!userA || !userB) {
      const matchSnap = await getDoc(doc(db, 'matches', conversationId)).catch(() => null);
      if (matchSnap?.exists()) {
        const matchData = matchSnap.data() as MatchRecord;
        userA = matchData.userA;
        userB = matchData.userB;
      }
    }

    if (convSnap?.exists()) {
      const msgs = await getDocs(collection(db, 'conversations', conversationId, 'messages')).catch(
        () => null
      );
      if (msgs) {
        for (const m of msgs.docs) {
          await deleteDoc(m.ref).catch(() => {});
        }
      }
      await deleteDoc(convRef).catch(() => {});
    }

    if (userA && userB) {
      for (const reqId of [`${userA}_${userB}`, `${userB}_${userA}`]) {
        try {
          const reqRef = doc(db, 'friend_requests', reqId);
          const reqSnap = await getDoc(reqRef);
          if (reqSnap.exists()) {
            await deleteDoc(reqRef);
          }
        } catch {
          // Ignore non-existent or inaccessible intro request doc
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `conversations/${conversationId}`);
  }
}

export async function fetchConversationPeer(
  conversation: Conversation,
  viewerUid: string
): Promise<UserProfile | null> {
  const peerUid = conversation.userA === viewerUid ? conversation.userB : conversation.userA;
  try {
    const snap = await getDoc(doc(db, 'profiles', peerUid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch {
    return null;
  }
}
