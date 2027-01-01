import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Bookmark,
  Check,
  CheckCircle2,
  Crown,
  Heart,
  MessageCircle,
  RotateCcw,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  FriendRequestRecord,
  LikeRecord,
  MatchRecord,
  SavedProfile,
  UserProfile,
} from '../../types/nearme';
import { useApp } from '../../contexts/AppContext';
import { AppShell } from '../../components/AppShell';
import { IcebreakerModal } from '../../components/IcebreakerModal';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  getActiveMatchesWithProfiles,
  getIncomingFriendRequestsWithProfiles,
  getOutgoingFriendRequestsWithProfiles,
  getReceivedLikesWithProfiles,
  getSavedProfilesWithProfiles,
  getSentLikesWithProfiles,
  recordInteraction,
  sendFriendRequest,
  toggleSaveProfile,
  undoLike,
} from '../../services/matchService';

type MainTab = 'matches' | 'requests' | 'likes' | 'saved';

export const LikesMatchesPage: React.FC<{ initialTab?: MainTab }> = ({
  initialTab = 'matches',
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { firebaseUser, account, profile, setMatchCelebration } = useApp();

  const queryTab = searchParams.get('tab');
  const resolvedInitialTab: MainTab =
    queryTab === 'requests' || queryTab === 'likes' || queryTab === 'saved' || queryTab === 'matches'
      ? queryTab
      : initialTab;

  const [tab, setTab] = useState<MainTab>(resolvedInitialTab);
  const [likesSubTab, setLikesSubTab] = useState<'received' | 'sent'>('received');
  const [loading, setLoading] = useState(true);
  const [matches, setMatches] = useState<Array<{ match: MatchRecord; profile: UserProfile }>>([]);
  const [incomingReqs, setIncomingReqs] = useState<
    Array<{ request: FriendRequestRecord; profile: UserProfile }>
  >([]);
  const [outgoingReqs, setOutgoingReqs] = useState<
    Array<{ request: FriendRequestRecord; profile: UserProfile }>
  >([]);
  const [received, setReceived] = useState<Array<{ like: LikeRecord; profile: UserProfile }>>([]);
  const [sent, setSent] = useState<Array<{ like: LikeRecord; profile: UserProfile }>>([]);
  const [savedProfiles, setSavedProfiles] = useState<
    Array<{ save: SavedProfile; profile: UserProfile }>
  >([]);
  const [actingUid, setActingUid] = useState<string | null>(null);
  const [icebreakerTarget, setIcebreakerTarget] = useState<UserProfile | null>(null);
  const [sendingIcebreaker, setSendingIcebreaker] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setTab(resolvedInitialTab);
  }, [resolvedInitialTab]);

  const showToast = useCallback((msg: string) => {
    setErrorMsg('');
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? '' : curr));
    }, 3500);
  }, []);

  const showError = useCallback(
    (msg?: string) => {
      const resolved = msg || t('errors.actionFailed');
      setToastMsg('');
      setErrorMsg(resolved);
      window.setTimeout(() => {
        setErrorMsg((curr) => (curr === resolved ? '' : curr));
      }, 4500);
    },
    [t]
  );

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [mList, inReqList, outReqList, rList, sList, savedList] = await Promise.all([
        getActiveMatchesWithProfiles(firebaseUser.uid),
        getIncomingFriendRequestsWithProfiles(firebaseUser.uid),
        getOutgoingFriendRequestsWithProfiles(firebaseUser.uid),
        getReceivedLikesWithProfiles(firebaseUser.uid),
        getSentLikesWithProfiles(firebaseUser.uid),
        getSavedProfilesWithProfiles(firebaseUser.uid),
      ]);
      setMatches(mList);
      setIncomingReqs(inReqList);
      setOutgoingReqs(outReqList);
      setReceived(rList);
      setSent(sList);
      setSavedProfiles(savedList);
    } catch {
      showError();
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, showError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUndo = async (toUid: string) => {
    if (!firebaseUser) return;
    setActingUid(toUid);
    try {
      await undoLike(firebaseUser.uid, toUid);
      setSent((prev) => prev.filter((item) => item.profile.uid !== toUid));
    } catch {
      showError();
    } finally {
      setActingUid(null);
    }
  };

  const handleLikeBack = async (targetProfile: UserProfile) => {
    if (!profile) return;
    setActingUid(targetProfile.uid);
    try {
      const res = await recordInteraction({
        fromUid: profile.uid,
        fromName: profile.displayName,
        toUid: targetProfile.uid,
        type: 'like',
      });
      if (res.matched && res.matchId) {
        setMatchCelebration({
          matchId: res.matchId,
          peerName: targetProfile.displayName,
          peerPhoto: targetProfile.mainPhotoUrl,
        });
      } else {
        showToast(t('card.likeSentToast', { name: targetProfile.displayName }));
      }
      await loadData();
    } catch {
      showError();
    } finally {
      setActingUid(null);
    }
  };

  const handleAcceptRequest = async (peer: UserProfile, openChatAfter = false) => {
    if (!profile) return;
    setActingUid(peer.uid);
    try {
      const res = await acceptFriendRequest({
        currentUid: profile.uid,
        currentName: profile.displayName,
        requesterUid: peer.uid,
      });
      await loadData();
      if (openChatAfter) {
        navigate(`/messages/${res.matchId}`);
      } else {
        setMatchCelebration({
          matchId: res.matchId,
          peerName: peer.displayName,
          peerPhoto: peer.mainPhotoUrl,
        });
      }
    } catch {
      showError();
    } finally {
      setActingUid(null);
    }
  };

  const handleDeclineRequest = async (requesterUid: string) => {
    if (!firebaseUser) return;
    setActingUid(requesterUid);
    try {
      await declineFriendRequest(firebaseUser.uid, requesterUid);
      setIncomingReqs((prev) => prev.filter((item) => item.profile.uid !== requesterUid));
    } catch {
      showError();
    } finally {
      setActingUid(null);
    }
  };

  const handleCancelOutgoing = async (toUid: string) => {
    if (!firebaseUser) return;
    setActingUid(toUid);
    try {
      await cancelFriendRequest(firebaseUser.uid, toUid);
      setOutgoingReqs((prev) => prev.filter((item) => item.profile.uid !== toUid));
      showToast(t('card.requestCanceledToast'));
    } catch {
      showError();
    } finally {
      setActingUid(null);
    }
  };

  const handleRemoveSaved = async (targetUid: string) => {
    if (!firebaseUser) return;
    setActingUid(targetUid);
    try {
      await toggleSaveProfile(firebaseUser.uid, targetUid);
      setSavedProfiles((prev) => prev.filter((item) => item.profile.uid !== targetUid));
      showToast(t('card.unsavedToast'));
    } catch {
      showError();
    } finally {
      setActingUid(null);
    }
  };

  const isVip = account?.membershipTier === 'vip';
  const requestsTotal = incomingReqs.length + outgoingReqs.length;
  const likesTotal = received.length + sent.length;

  const tabs: Array<{ key: MainTab; label: string; count: number }> = [
    { key: 'matches', label: t('likes.matchesTab'), count: matches.length },
    { key: 'requests', label: t('likes.requestsTab'), count: requestsTotal },
    { key: 'likes', label: t('nav.likes'), count: likesTotal },
    { key: 'saved', label: t('likes.savedTab'), count: savedProfiles.length },
  ];

  return (
    <AppShell>
      <div className="nm-fade-up max-w-[780px] w-full min-w-0 mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="space-y-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white">
            {t('likes.title')}
          </h1>

          {/* Instagram-style Underline Tabs */}
          <div className="flex items-center border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto no-scrollbar">
            {tabs.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`flex-1 sm:flex-none px-3 sm:px-5 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                    active
                      ? 'border-zinc-900 dark:border-white text-zinc-900 dark:text-white'
                      : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="tabular-nums text-[11px] opacity-70">{item.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {(errorMsg || toastMsg) && (
          <div className="fixed bottom-20 md:bottom-6 inset-x-4 z-40 max-w-md mx-auto pointer-events-none">
            <div
              role={errorMsg ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs text-white shadow-xl border ${
                errorMsg
                  ? 'bg-zinc-950 border-rose-500/40'
                  : 'bg-zinc-900 dark:bg-zinc-800 border-white/10'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {errorMsg ? (
                  <AlertCircle className="w-4 h-4 text-[#FF305C] shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <span className="break-words">{errorMsg || toastMsg}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setToastMsg('');
                }}
                aria-label={t('common.close')}
                className="p-1 rounded-lg text-white/70 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="py-4 flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-900 animate-pulse shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-36 rounded bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
                  <div className="h-3 w-24 rounded bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : tab === 'matches' ? (
          matches.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-16 h-16 rounded-full border-2 border-zinc-900 dark:border-white mx-auto flex items-center justify-center">
                <Heart className="w-7 h-7 text-zinc-900 dark:text-white" />
              </div>
              <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                {t('likes.emptyMatches')}
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                {t('likes.emptyMatchesDesc')}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {matches.map(({ match, profile: peer }) => (
                <div
                  key={match.matchId}
                  className="py-3.5 px-2 -mx-2 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-950/70 transition-colors flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                >
                  <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`p-[2px] rounded-full shrink-0 ${
                        peer.isOnline ? 'nm-story-ring' : ''
                      }`}
                    >
                      <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-900 border-2 border-white dark:border-black overflow-hidden flex items-center justify-center">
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
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                        {peer.displayName}, {peer.age}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {[peer.city, peer.country].filter(Boolean).join(', ')}
                      </p>
                    </div>
                  </Link>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      to={`/messages/${match.matchId}`}
                      className="px-3.5 py-2 rounded-lg bg-[#FF305C] hover:bg-[#FF305C]/90 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('likes.startChat')}</span>
                    </Link>
                    <Link
                      to={`/profile/${peer.uid}`}
                      className="px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-900 dark:text-white text-xs font-semibold transition-colors"
                    >
                      {t('nearby.viewProfile')}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : tab === 'requests' ? (
          <div className="space-y-8">
            {/* Incoming Friend Requests */}
            <section className="space-y-3">
              <h2 className="font-display text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#FF305C]" />
                <span>
                  {t('likes.incomingRequestsTitle')} ({incomingReqs.length})
                </span>
              </h2>
              {incomingReqs.length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400 border-t border-b border-zinc-200 dark:border-zinc-800">
                  {t('likes.emptyIncomingRequests')}
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-t border-b border-zinc-200 dark:border-zinc-800">
                  {incomingReqs.map(({ request, profile: peer }) => (
                    <div
                      key={request.requestId}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center shrink-0">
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
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                            {peer.displayName}, {peer.age}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {request.introMessage
                              ? `“${request.introMessage}”`
                              : [peer.city, peer.country].filter(Boolean).join(', ')}
                          </p>
                        </div>
                      </Link>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={actingUid === peer.uid}
                          onClick={() => handleAcceptRequest(peer, true)}
                          className="flex-1 sm:flex-none px-4 py-2 rounded-lg bg-[#FF305C] hover:bg-[#FF305C]/90 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>{t('card.acceptFriendBtn')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={actingUid === peer.uid}
                          onClick={() => handleDeclineRequest(peer.uid)}
                          className="px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:text-[#FF305C] text-xs font-semibold transition-colors"
                          aria-label={t('likes.declineRequest')}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Outgoing Friend Requests */}
            <section className="space-y-3">
              <h2 className="font-display text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                <Check className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                <span>
                  {t('likes.outgoingRequestsTitle')} ({outgoingReqs.length})
                </span>
              </h2>
              {outgoingReqs.length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400 border-t border-b border-zinc-200 dark:border-zinc-800">
                  {t('likes.emptyOutgoingRequests')}
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-t border-b border-zinc-200 dark:border-zinc-800">
                  {outgoingReqs.map(({ request, profile: peer }) => (
                    <div
                      key={request.requestId}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center shrink-0">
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
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                            {peer.displayName}, {peer.age}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {request.introMessage || peer.city}
                          </p>
                        </div>
                      </Link>
                      <button
                        type="button"
                        disabled={actingUid === peer.uid}
                        onClick={() => handleCancelOutgoing(peer.uid)}
                        className="px-3.5 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-[#FF305C] shrink-0 transition-colors"
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : tab === 'likes' ? (
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLikesSubTab('received')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  likesSubTab === 'received'
                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {t('likes.receivedTab')} ({received.length})
              </button>
              <button
                type="button"
                onClick={() => setLikesSubTab('sent')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  likesSubTab === 'sent'
                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-black'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {t('likes.sentTab')} ({sent.length})
              </button>
            </div>

            {likesSubTab === 'received' ? (
              !isVip ? (
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-8 sm:p-10 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-amber-500/10 mx-auto flex items-center justify-center">
                    <Crown className="w-7 h-7 text-amber-500" />
                  </div>
                  <h2 className="font-display text-xl font-bold text-zinc-900 dark:text-white">
                    {t('likes.vipUnlockTitle')}
                  </h2>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                    {t('likes.vipUnlockDesc')} ({received.length})
                  </p>
                  <Link
                    to="/subscription"
                    className="nm-btn-glow inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF305C] hover:bg-[#e11d48] text-white text-xs sm:text-sm font-semibold"
                  >
                    {t('likes.upgradeVip')}
                  </Link>
                </div>
              ) : received.length === 0 ? (
                <p className="py-14 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  {t('likes.emptyLikes')}
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {received.map(({ like, profile: peer }) => (
                    <div
                      key={like.likeId}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center shrink-0">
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
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                            {peer.displayName}, {peer.age}
                          </p>
                          <p className="text-xs text-[#FF305C] flex items-center gap-1">
                            {like.type === 'superlike' && <Sparkles className="w-3 h-3" />}
                            <span>
                              {like.type === 'superlike' ? t('nearby.superlike') : t('nearby.like')}
                            </span>
                          </p>
                        </div>
                      </Link>
                      <button
                        type="button"
                        disabled={actingUid === peer.uid}
                        onClick={() => handleLikeBack(peer)}
                        className="px-4 py-2 rounded-lg bg-[#FF305C] hover:bg-[#FF305C]/90 text-white text-xs font-semibold disabled:opacity-50 shrink-0 transition-colors"
                      >
                        {t('nearby.like')}
                      </button>
                    </div>
                  ))}
                </div>
              )
            ) : sent.length === 0 ? (
              <p className="py-14 text-center text-sm text-zinc-500 dark:text-zinc-400">
                {t('likes.emptyLikes')}
              </p>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {sent.map(({ like, profile: peer }) => (
                  <div
                    key={like.likeId}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center shrink-0">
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
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                          {peer.displayName}, {peer.age}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {peer.city}
                        </p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleUndo(peer.uid)}
                      className="p-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-[#FF305C] transition-colors shrink-0"
                      aria-label="Undo Like"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : savedProfiles.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-16 h-16 rounded-full border-2 border-zinc-900 dark:border-white mx-auto flex items-center justify-center">
              <Bookmark className="w-7 h-7 text-zinc-900 dark:text-white" />
            </div>
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
              {t('likes.emptySaved')}
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
              {t('likes.emptySavedDesc')}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {savedProfiles.map(({ save, profile: peer }) => {
              const matched = matches.find((m) => m.profile.uid === peer.uid);
              return (
                <div
                  key={save.saveId}
                  className="py-3.5 flex items-center justify-between gap-3"
                >
                  <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center shrink-0">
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
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                        {peer.displayName}, {peer.age}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {[peer.city, peer.country].filter(Boolean).join(', ')}
                      </p>
                    </div>
                  </Link>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {matched ? (
                      <Link
                        to={`/messages/${matched.match.matchId}`}
                        className="px-3.5 py-2 rounded-lg bg-[#FF305C] hover:bg-[#FF305C]/90 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t('card.openChatBtn')}</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIcebreakerTarget(peer)}
                        className="px-3.5 py-2 rounded-lg bg-[#FF305C] hover:bg-[#FF305C]/90 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t('card.sendMessageBtn')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveSaved(peer.uid)}
                      aria-label={t('photos.delete')}
                      className="p-2 rounded-lg text-zinc-400 hover:text-[#FF305C] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {icebreakerTarget && profile && (
          <IcebreakerModal
            target={icebreakerTarget}
            sending={sendingIcebreaker}
            onClose={() => setIcebreakerTarget(null)}
            onSend={async (msg) => {
              setSendingIcebreaker(true);
              try {
                const res = await sendFriendRequest({
                  fromUid: profile.uid,
                  fromName: profile.displayName,
                  fromPhotoUrl: profile.mainPhotoUrl,
                  toUid: icebreakerTarget.uid,
                  introMessage: msg,
                });
                const targetName = icebreakerTarget.displayName;
                setIcebreakerTarget(null);
                await loadData();
                if (res.status === 'matched' && res.matchId) {
                  navigate(`/messages/${res.matchId}`);
                } else {
                  showToast(t('card.messageRequestSentToast', { name: targetName }));
                }
              } catch (err) {
                showError(t('errors.messageFailed'));
                throw err;
              } finally {
                setSendingIcebreaker(false);
              }
            }}
          />
        )}
      </div>
    </AppShell>
  );
};
