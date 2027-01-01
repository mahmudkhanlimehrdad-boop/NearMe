import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  CheckCircle2,
  Flag,
  ImagePlus,
  MessageCircle,
  Send,
  Smile,
  Trash2,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  ChatMessage,
  Conversation,
  FriendRequestRecord,
  MatchRecord,
  UserProfile,
} from '../../types/nearme';
import { useApp } from '../../contexts/AppContext';
import { AppShell } from '../../components/AppShell';
import {
  deleteConversation,
  ensureConversation,
  fetchConversationPeer,
  markConversationRead,
  sendChatMessage,
  setTypingStatus,
  subscribeConversations,
  subscribeMessages,
} from '../../services/chatService';
import {
  acceptFriendRequest,
  blockUser,
  declineFriendRequest,
  getActiveMatchesWithProfiles,
  getIncomingFriendRequestsWithProfiles,
  getPairFriendIntroNote,
  submitReport,
  unmatchUser,
} from '../../services/matchService';

const CHAT_EMOJIS = [
  '👋', '😊', '😄', '🥰', '😍', '😘', '😉', '😌',
  '🤗', '🤩', '😂', '🤣', '🥹', '😇', '🤔', '😏',
  '😎', '🥳', '😴', '🙏', '❤️', '🩷', '💖', '💘',
  '💕', '🫶', '👍', '👏', '🙌', '🤝', '✌️', '🤞',
  '🔥', '✨', '⭐', '💯', '☕', '🍵', '🍽️', '🍕',
  '🍰', '🍫', '🌹', '💐', '🎵', '🎧', '🎬', '📚',
  '✈️', '🌍', '🏖️', '🌇', '🌙', '☀️', '🎉', '🎁',
];

export const MessagesPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { conversationId } = useParams<{ conversationId?: string }>();
  const { firebaseUser, profile } = useApp();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [directConv, setDirectConv] = useState<Conversation | null>(null);
  const [loadingConv, setLoadingConv] = useState(false);
  const [activeMatches, setActiveMatches] = useState<
    Array<{ match: MatchRecord; profile: UserProfile }>
  >([]);
  const [incomingReqs, setIncomingReqs] = useState<
    Array<{ request: FriendRequestRecord; profile: UserProfile }>
  >([]);
  const [actingReqUid, setActingReqUid] = useState<string | null>(null);
  const [peers, setPeers] = useState<Record<string, UserProfile | null>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [pendingImagePreview, setPendingImagePreview] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate behavior');
  const [introNote, setIntroNote] = useState<{ senderUid: string; text: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const clearPendingImage = () => {
    setPendingImage(null);
    setPendingImagePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setUploadProgress(null);
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = window.setTimeout(() => setToastMsg(''), 4000);
  };

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (pendingImagePreview) URL.revokeObjectURL(pendingImagePreview);
    };
  }, [pendingImagePreview]);

  const refreshSidebarLists = async (uid: string) => {
    const [reqs, matches] = await Promise.all([
      getIncomingFriendRequestsWithProfiles(uid).catch(() => []),
      getActiveMatchesWithProfiles(uid).catch(() => []),
    ]);
    setIncomingReqs(reqs);
    setActiveMatches(matches);
  };

  useEffect(() => {
    if (!firebaseUser) return;
    const unsub = subscribeConversations(
      firebaseUser.uid,
      (list) => {
        setConversations(list);
        list.forEach((conv) => {
          if (!peers[conv.conversationId]) {
            void fetchConversationPeer(conv, firebaseUser.uid).then((p) => {
              setPeers((prev) => ({ ...prev, [conv.conversationId]: p }));
            });
          }
        });
      },
      () => setErrorMsg(t('errors.actionFailed'))
    );
    void refreshSidebarLists(firebaseUser.uid);
    return () => unsub();
  }, [firebaseUser]); // eslint-disable-line react-hooks/exhaustive-deps

  const matchedConv = conversations.find((c) => c.conversationId === conversationId) || null;
  const activeConv =
    matchedConv || (directConv?.conversationId === conversationId ? directConv : null);
  const activePeer = activeConv ? peers[activeConv.conversationId] : null;
  const readyMatches = activeMatches.filter(
    (m) => !conversations.some((c) => c.conversationId === m.match.matchId)
  );

  useEffect(() => {
    if (!conversationId || !firebaseUser || matchedConv) {
      if (matchedConv || !conversationId) {
        setDirectConv(null);
        setLoadingConv(false);
      }
      return;
    }
    let active = true;
    setLoadingConv(true);
    void ensureConversation(conversationId, firebaseUser.uid)
      .then((fetched) => {
        if (!active || !fetched) return;
        setDirectConv(fetched);
        void fetchConversationPeer(fetched, firebaseUser.uid).then((p) => {
          if (active) setPeers((prev) => ({ ...prev, [fetched.conversationId]: p }));
        });
      })
      .finally(() => {
        if (active) setLoadingConv(false);
      });
    return () => {
      active = false;
    };
  }, [conversationId, firebaseUser, matchedConv]);

  useEffect(() => {
    clearPendingImage();
    setShowEmojis(false);
    if (!activeConv || !firebaseUser) {
      setMessages([]);
      setIntroNote(null);
      return;
    }
    const peerUid = activeConv.userA === firebaseUser.uid ? activeConv.userB : activeConv.userA;
    void getPairFriendIntroNote(firebaseUser.uid, peerUid).then(setIntroNote);
    const unsub = subscribeMessages(
      activeConv.conversationId,
      (msgs) => {
        setMessages(msgs);
        void markConversationRead(activeConv, firebaseUser.uid, msgs);
      },
      () => setErrorMsg(t('errors.actionFailed'))
    );
    return () => unsub();
  }, [activeConv?.conversationId, firebaseUser?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleTyping = (val: string) => {
    setText(val);
    if (!activeConv || !firebaseUser) return;
    void setTypingStatus(activeConv, firebaseUser.uid, val.length > 0);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      if (activeConv && firebaseUser) {
        void setTypingStatus(activeConv, firebaseUser.uid, false);
      }
    }, 2500);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !firebaseUser || !profile || (!text.trim() && !pendingImage)) return;
    const msgText = text;
    const imageFile = pendingImage || undefined;
    setErrorMsg('');
    setShowEmojis(false);
    setSending(true);
    if (imageFile) setUploadProgress(0);
    try {
      await sendChatMessage({
        conversation: activeConv,
        senderUid: firebaseUser.uid,
        senderName: profile.displayName,
        text: msgText,
        imageFile,
        onUploadProgress: imageFile ? setUploadProgress : undefined,
      });
      setText('');
      clearPendingImage();
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (
        code === 'errors.invalidImageType' ||
        code === 'errors.imageTooLarge' ||
        code === 'errors.storageNotConfigured'
      ) {
        setErrorMsg(t(code));
      } else {
        setErrorMsg(t('errors.messageFailed'));
      }
    } finally {
      setSending(false);
      setUploadProgress(null);
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    const isImg =
      (file.type && file.type.startsWith('image/')) ||
      /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
    if (!isImg) {
      setErrorMsg(t('errors.invalidImageType'));
      e.target.value = '';
      return;
    }
    setPendingImage(file);
    setPendingImagePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setShowEmojis(false);
    e.target.value = '';
  };

  const handleAcceptIncomingReq = async (peer: UserProfile) => {
    if (!profile) return;
    setActingReqUid(peer.uid);
    setErrorMsg('');
    try {
      const res = await acceptFriendRequest({
        currentUid: profile.uid,
        currentName: profile.displayName,
        requesterUid: peer.uid,
      });
      setIncomingReqs((prev) => prev.filter((item) => item.profile.uid !== peer.uid));
      void refreshSidebarLists(profile.uid);
      navigate(`/messages/${res.matchId}`);
    } catch {
      setErrorMsg(t('errors.actionFailed'));
    } finally {
      setActingReqUid(null);
    }
  };

  const handleDeclineIncomingReq = async (requesterUid: string) => {
    if (!firebaseUser) return;
    setActingReqUid(requesterUid);
    setErrorMsg('');
    try {
      await declineFriendRequest(firebaseUser.uid, requesterUid);
      setIncomingReqs((prev) => prev.filter((item) => item.profile.uid !== requesterUid));
    } catch {
      setErrorMsg(t('errors.actionFailed'));
    } finally {
      setActingReqUid(null);
    }
  };

  const handleUnmatch = async () => {
    if (!activeConv || !firebaseUser || !activePeer) return;
    try {
      await unmatchUser(firebaseUser.uid, activePeer.uid);
      setDirectConv(null);
      setMessages([]);
      setIntroNote(null);
      await refreshSidebarLists(firebaseUser.uid);
      navigate('/messages');
    } catch {
      setErrorMsg(t('errors.actionFailed'));
    }
  };

  const handleBlock = async () => {
    if (!activeConv || !firebaseUser || !activePeer) return;
    try {
      await blockUser(firebaseUser.uid, activePeer.uid);
      setDirectConv(null);
      setMessages([]);
      setIntroNote(null);
      await refreshSidebarLists(firebaseUser.uid);
      navigate('/messages');
    } catch {
      setErrorMsg(t('errors.actionFailed'));
    }
  };

  const handleDeleteConv = async () => {
    if (!activeConv || !firebaseUser) return;
    try {
      await deleteConversation(activeConv.conversationId);
      setDirectConv(null);
      setMessages([]);
      setIntroNote(null);
      await refreshSidebarLists(firebaseUser.uid);
      showToast(t('messages.conversationCleared'));
      navigate('/messages');
    } catch {
      setErrorMsg(t('errors.actionFailed'));
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !activePeer) return;
    try {
      await submitReport({
        reporterUid: firebaseUser.uid,
        targetUid: activePeer.uid,
        targetType: 'message',
        targetId: activeConv?.conversationId,
        reason: reportReason,
      });
      setReportOpen(false);
    } catch {
      setErrorMsg(t('errors.actionFailed'));
    }
  };

  const peerIsTyping = activeConv && firebaseUser
    ? activeConv.userA === firebaseUser.uid
      ? Boolean(activeConv.typingB)
      : Boolean(activeConv.typingA)
    : false;

  return (
    <AppShell>
      <div className="flex flex-col h-[calc(100dvh-7rem)] md:h-[100dvh] bg-white dark:bg-black">
        {(!isOnline || errorMsg || toastMsg) && (
          <div className="px-4 py-2 space-y-2 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
            {!isOnline && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-600 dark:text-amber-400">
                {t('messages.offlineNotice')}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-xs text-[#FF305C] flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="break-words">{errorMsg}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setErrorMsg('')}
                  aria-label={t('common.close')}
                  className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/40 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {toastMsg && (
              <div
                role="status"
                className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-600 dark:text-emerald-400 flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="break-words">{toastMsg}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setToastMsg('')}
                  aria-label={t('common.close')}
                  className="p-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/40 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Instagram Direct Split Layout */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[340px_minmax(0,1fr)] lg:grid-cols-[380px_minmax(0,1fr)]">
          {/* Conversation List Sidebar */}
          <aside
            className={`min-w-0 min-h-0 md:border-e border-zinc-200 dark:border-zinc-800 flex-col bg-white dark:bg-black ${
              activeConv || (loadingConv && conversationId) ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="h-16 px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
              <h1 className="font-display text-lg font-bold text-zinc-900 dark:text-white truncate">
                {t('messages.conversationsTitle')}
              </h1>
            </div>

            <div className="flex-1 overflow-y-auto">
              {/* Incoming Friend/Message Requests */}
              {incomingReqs.length > 0 && (
                <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 space-y-2.5">
                  <p className="text-[11px] font-semibold text-[#FF305C] flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {t('messages.incomingRequestsTitle')} ({incomingReqs.length})
                    </span>
                  </p>
                  <div className="space-y-2.5">
                    {incomingReqs.map(({ request, profile: peer }) => (
                      <div key={request.requestId} className="space-y-2 pb-2.5 last:pb-0 border-b last:border-b-0 border-zinc-200 dark:border-zinc-800">
                        <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden flex items-center justify-center shrink-0">
                            {peer.mainPhotoUrl ? (
                              <img
                                src={peer.mainPhotoUrl}
                                alt={peer.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-5 h-5 text-zinc-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                              {peer.displayName}, {peer.age}
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {request.introMessage
                                ? `“${request.introMessage}”`
                                : t('messages.pendingRequestHint')}
                            </p>
                          </div>
                        </Link>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={actingReqUid === peer.uid}
                            onClick={() => handleAcceptIncomingReq(peer)}
                            className="flex-1 py-1.5 px-3 rounded-lg bg-[#FF305C] hover:bg-[#FF305C]/90 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{t('messages.acceptAndChat')}</span>
                          </button>
                          <button
                            type="button"
                            disabled={actingReqUid === peer.uid}
                            onClick={() => handleDeclineIncomingReq(peer.uid)}
                            aria-label={t('likes.declineRequest')}
                            className="py-1.5 px-2.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-[#FF305C] disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {conversations.length === 0 && incomingReqs.length === 0 && readyMatches.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <MessageCircle className="w-9 h-9 text-zinc-400 dark:text-zinc-600 mx-auto" />
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                    {t('messages.emptyConversations')}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t('messages.emptyConversationsDesc')}
                  </p>
                </div>
              ) : (
                <div>
                  {conversations.map((conv) => {
                    const peer = peers[conv.conversationId];
                    const unread =
                      firebaseUser?.uid === conv.userA ? conv.unreadA || 0 : conv.unreadB || 0;
                    const active = conv.conversationId === activeConv?.conversationId;
                    return (
                      <Link
                        key={conv.conversationId}
                        to={`/messages/${conv.conversationId}`}
                        className={`px-4 py-3 flex items-center gap-3 transition-colors ${
                          active
                            ? 'bg-zinc-100 dark:bg-zinc-900'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-950'
                        }`}
                      >
                        <div
                          className={`p-[2px] rounded-full shrink-0 ${
                            peer?.isOnline ? 'nm-story-ring' : ''
                          }`}
                        >
                          <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-900 border-2 border-white dark:border-black overflow-hidden flex items-center justify-center">
                            {peer?.mainPhotoUrl ? (
                              <img
                                src={peer.mainPhotoUrl}
                                alt={peer.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-5 h-5 text-zinc-400" />
                            )}
                          </div>
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p
                              className={`text-sm truncate ${
                                unread > 0
                                  ? 'font-bold text-zinc-900 dark:text-white'
                                  : 'font-medium text-zinc-900 dark:text-zinc-100'
                              }`}
                            >
                              {peer?.displayName || t('common.loading')}
                            </p>
                            {unread > 0 && (
                              <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#FF305C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                                {unread}
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-xs truncate ${
                              unread > 0
                                ? 'font-semibold text-zinc-900 dark:text-white'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {conv.lastMessagePreview || t('messages.emptyThread')}
                          </p>
                        </div>
                      </Link>
                    );
                  })}

                  {readyMatches.length > 0 && (
                    <div className="pt-4 pb-3 border-t border-zinc-200 dark:border-zinc-800 mt-2">
                      <p className="px-4 pb-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                        <span>
                          {t('messages.readyToChatMatches')} ({readyMatches.length})
                        </span>
                      </p>
                      <div>
                        {readyMatches.map(({ match, profile: peer }) => (
                          <Link
                            key={match.matchId}
                            to={`/messages/${match.matchId}`}
                            className={`px-4 py-2.5 flex items-center gap-3 transition-colors ${
                              match.matchId === conversationId
                                ? 'bg-zinc-100 dark:bg-zinc-900'
                                : 'hover:bg-zinc-50 dark:hover:bg-zinc-950'
                            }`}
                          >
                            <div
                              className={`p-[2px] rounded-full shrink-0 ${
                                peer.isOnline ? 'nm-story-ring' : ''
                              }`}
                            >
                              <div className="w-11 h-11 rounded-full bg-zinc-100 dark:bg-zinc-900 border-2 border-white dark:border-black overflow-hidden flex items-center justify-center">
                                {peer.mainPhotoUrl ? (
                                  <img
                                    src={peer.mainPhotoUrl}
                                    alt={peer.displayName}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <User className="w-4 h-4 text-zinc-400" />
                                )}
                              </div>
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                                {peer.displayName}, {peer.age}
                              </p>
                              <p className="text-[11px] text-[#FF305C] truncate">
                                {t('messages.startNewChatHint')}
                              </p>
                            </div>
                            <MessageCircle className="w-4 h-4 text-[#FF305C] shrink-0" />
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* Chat Thread */}
          <section
            className={`min-w-0 min-h-0 flex-col bg-white dark:bg-black ${
              activeConv || (loadingConv && conversationId) ? 'flex' : 'hidden md:flex'
            }`}
          >
            {!activeConv ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <div className="w-20 h-20 rounded-full border-2 border-zinc-900 dark:border-white flex items-center justify-center">
                  <MessageCircle className="w-9 h-9 text-zinc-900 dark:text-white" />
                </div>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xs">
                  {loadingConv && conversationId ? t('common.loading') : t('messages.selectPrompt')}
                </p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="h-16 px-3 sm:px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Link
                      to="/messages"
                      aria-label={t('onboarding.back')}
                      className="md:hidden p-2 -ms-1 rounded-full text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    >
                      <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
                    </Link>
                    <Link
                      to={activePeer ? `/profile/${activePeer.uid}` : '#'}
                      className="flex items-center gap-3 min-w-0"
                    >
                      <div
                        className={`p-[2px] rounded-full shrink-0 ${
                          activePeer?.isOnline ? 'nm-story-ring' : ''
                        }`}
                      >
                        <div className="w-10 h-10 rounded-full bg-zinc-100 dark:bg-zinc-900 border-2 border-white dark:border-black overflow-hidden flex items-center justify-center">
                          {activePeer?.mainPhotoUrl ? (
                            <img
                              src={activePeer.mainPhotoUrl}
                              alt={activePeer.displayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-4 h-4 text-zinc-400" />
                          )}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-sm text-zinc-900 dark:text-white truncate">
                          {activePeer?.displayName || '...'}
                        </p>
                        <p
                          className={`text-[11px] truncate ${
                            peerIsTyping || activePeer?.isOnline
                              ? 'text-emerald-500 font-medium'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {peerIsTyping
                            ? t('messages.typing')
                            : activePeer?.isOnline
                              ? t('messages.online')
                              : activePeer?.city || ''}
                        </p>
                      </div>
                    </Link>
                  </div>

                  <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleUnmatch}
                      title={t('messages.unmatch')}
                      aria-label={t('messages.unmatch')}
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-full text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleBlock}
                      title={t('profile.blockUser')}
                      aria-label={t('profile.blockUser')}
                      className="w-9 h-9 rounded-full text-zinc-500 dark:text-zinc-400 hover:text-[#FF305C] hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors"
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportOpen(true)}
                      title={t('profile.reportUser')}
                      aria-label={t('profile.reportUser')}
                      className="w-9 h-9 rounded-full text-zinc-500 dark:text-zinc-400 hover:text-amber-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteConv}
                      title={t('messages.deleteConversation')}
                      aria-label={t('messages.deleteConversation')}
                      className="w-9 h-9 rounded-full text-zinc-500 dark:text-zinc-400 hover:text-[#FF305C] hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Messages Stream */}
                <div className="flex-1 min-h-0 px-3 sm:px-5 py-4 space-y-2.5 overflow-y-auto">
                  {introNote && !messages.some((m) => m.text === introNote.text) && (
                    <div
                      className={`flex ${
                        introNote.senderUid === firebaseUser?.uid ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      <div
                        className={`max-w-[78%] rounded-3xl px-4 py-2.5 text-sm space-y-1 ${
                          introNote.senderUid === firebaseUser?.uid
                            ? 'bg-[#FF305C] text-white'
                            : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <p className="text-[10px] font-semibold opacity-80">
                          {t('messages.friendIntroBadge')}
                        </p>
                        <p className="whitespace-pre-wrap break-words">{introNote.text}</p>
                      </div>
                    </div>
                  )}

                  {messages.length === 0 && !introNote ? (
                    <p className="text-center text-xs text-zinc-500 dark:text-zinc-400 py-10">
                      {t('messages.emptyThread')}
                    </p>
                  ) : (
                    messages.map((m) => {
                      const mine = m.senderUid === firebaseUser?.uid;
                      return (
                        <div
                          key={m.messageId}
                          className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[76%] rounded-3xl px-4 py-2.5 text-sm space-y-1.5 ${
                              mine
                                ? 'bg-[#FF305C] text-white'
                                : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {m.imageUrl && (
                              <button
                                type="button"
                                onClick={() => setLightboxUrl(m.imageUrl || '')}
                                className="block rounded-2xl overflow-hidden focus:outline-none focus:ring-2 focus:ring-white/60"
                              >
                                <img
                                  src={m.imageUrl}
                                  alt="Attachment"
                                  referrerPolicy="no-referrer"
                                  className="max-h-60 w-auto rounded-2xl object-cover"
                                />
                              </button>
                            )}
                            {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                            {mine && (
                              <div className="flex items-center justify-end gap-1 text-[10px] opacity-80">
                                {m.read ? (
                                  <>
                                    <CheckCheck className="w-3 h-3" />
                                    <span>{t('messages.read')}</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>{t('messages.sent')}</span>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                {/* Selected Photo Preview */}
                {pendingImage && pendingImagePreview && (
                  <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 flex items-center gap-3 shrink-0">
                    <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800 shrink-0">
                      <img
                        src={pendingImagePreview}
                        alt={pendingImage.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-xs font-medium text-zinc-900 dark:text-white truncate">
                        {uploadProgress !== null ? t('messages.uploadingPhoto') : t('messages.photoReady')}
                      </p>
                      {uploadProgress !== null ? (
                        <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full bg-[#FF305C] transition-all"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      ) : (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {pendingImage.name}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={clearPendingImage}
                      aria-label={t('common.close')}
                      className="p-1.5 rounded-full text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 disabled:opacity-40 shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Emoji Popover */}
                {showEmojis && (
                  <div
                    aria-label={t('messages.emojis')}
                    className="p-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 max-h-44 overflow-y-auto grid grid-cols-8 sm:grid-cols-10 gap-1 shrink-0"
                  >
                    {CHAT_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setText((prev) => `${prev}${em}`)}
                        className="h-9 rounded-lg text-xl hover:bg-zinc-200/70 dark:hover:bg-zinc-800 active:scale-95 transition flex items-center justify-center"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                {/* Instagram Direct Pill Composer */}
                <form onSubmit={handleSend} className="p-3 sm:p-4 bg-white dark:bg-black shrink-0">
                  <div className="flex items-center gap-1.5 ps-1.5 pe-1.5 h-12 rounded-full border border-zinc-300 dark:border-zinc-700 focus-within:border-zinc-500 dark:focus-within:border-zinc-500 transition-colors">
                    <button
                      type="button"
                      onClick={() => setShowEmojis((v) => !v)}
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                        showEmojis
                          ? 'text-[#FF305C] bg-rose-50 dark:bg-rose-950/30'
                          : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                      }`}
                      aria-label={t('messages.emojis')}
                      title={t('messages.emojis')}
                    >
                      <Smile className="w-5 h-5" />
                    </button>

                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={handleImageSelect}
                      disabled={!isOnline || sending}
                    />

                    <input
                      type="text"
                      size={1}
                      value={text}
                      onChange={(e) => handleTyping(e.target.value)}
                      placeholder={t('messages.typePlaceholder')}
                      disabled={!isOnline || sending}
                      className="flex-1 min-w-0 bg-transparent text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 px-2 focus:outline-none"
                    />

                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={!isOnline || sending}
                      className="w-9 h-9 rounded-full text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-50 flex items-center justify-center shrink-0"
                      aria-label={t('messages.attachImage')}
                      title={t('messages.attachImage')}
                    >
                      <ImagePlus className="w-5 h-5" />
                    </button>

                    <button
                      type="submit"
                      disabled={!isOnline || sending || (!text.trim() && !pendingImage)}
                      aria-label={t('messages.send')}
                      className="h-9 px-3.5 rounded-full bg-[#FF305C] text-white text-xs font-semibold hover:bg-[#FF305C]/90 disabled:opacity-40 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-opacity"
                    >
                      <Send className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
                      <span className="hidden sm:inline">{t('messages.send')}</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>

        {/* Report Modal */}
        {reportOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <form
              onSubmit={handleReportSubmit}
              className="nm-modal-in max-w-md w-full rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl"
            >
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                {t('profile.reportUser')}
              </h2>
              <input
                type="text"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF305C]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="px-4 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-white text-xs font-semibold"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#FF305C] text-white text-xs font-semibold"
                >
                  {t('common.confirm')}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Photo Lightbox */}
        {lightboxUrl && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setLightboxUrl('')}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          >
            <button
              type="button"
              onClick={() => setLightboxUrl('')}
              aria-label={t('common.close')}
              className="absolute top-4 end-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxUrl}
              alt="Attachment"
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85dvh] max-w-full rounded-2xl object-contain"
            />
          </div>
        )}
      </div>
    </AppShell>
  );
};
