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

  return (
    <AppShell>
      <div className="max-w-5xl w-full min-w-0 mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('likes.title')}</h1>

          <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto rounded-xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-1 gap-1">
            <button
              type="button"
              onClick={() => setTab('matches')}
              className={`min-w-0 px-2.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs leading-snug font-medium transition-colors text-center sm:whitespace-nowrap ${
                tab === 'matches' ? 'bg-[#FF5277] text-white' : 'text-slate-600 dark:text-[#A7AFBF]'
              }`}
            >
              {t('likes.matchesTab')} ({matches.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`min-w-0 px-2.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs leading-snug font-medium transition-colors text-center sm:whitespace-nowrap ${
                tab === 'requests' ? 'bg-[#9B7BFF] text-white' : 'text-slate-600 dark:text-[#A7AFBF]'
              }`}
            >
              {t('likes.requestsTab')} ({requestsTotal})
            </button>
            <button
              type="button"
              onClick={() => setTab('likes')}
              className={`min-w-0 px-2.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs leading-snug font-medium transition-colors text-center sm:whitespace-nowrap ${
                tab === 'likes' ? 'bg-[#FF5277] text-white' : 'text-slate-600 dark:text-[#A7AFBF]'
              }`}
            >
              {t('nav.likes')} ({likesTotal})
            </button>
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`min-w-0 px-2.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs leading-snug font-medium transition-colors text-center sm:whitespace-nowrap ${
                tab === 'saved' ? 'bg-[#FF5277] text-white' : 'text-slate-600 dark:text-[#A7AFBF]'
              }`}
            >
              {t('likes.savedTab')} ({savedProfiles.length})
            </button>
          </div>
        </div>

        {(errorMsg || toastMsg) && (
          <div className="fixed bottom-20 md:bottom-6 inset-x-4 z-40 max-w-md mx-auto pointer-events-none">
            <div
              role={errorMsg ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs text-white shadow-2xl border backdrop-blur-md ${
                errorMsg
                  ? 'bg-[#2C151B]/95 border-[#F05265]/40'
                  : 'bg-[#171C28]/95 border-white/15'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {errorMsg ? (
                  <AlertCircle className="w-4 h-4 text-[#F05265] shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#35C98A] shrink-0" />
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-2xl bg-white dark:bg-[#171C28] animate-pulse" />
            ))}
          </div>
        ) : tab === 'matches' ? (
          matches.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-6 sm:p-10 text-center space-y-3">
              <Heart className="w-10 h-10 text-[#FF5277] mx-auto" />
              <h2 className="font-display text-xl font-bold">{t('likes.emptyMatches')}</h2>
              <p className="text-sm text-slate-600 dark:text-[#A7AFBF] max-w-md mx-auto">
                {t('likes.emptyMatchesDesc')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {matches.map(({ match, profile: peer }) => (
                <div
                  key={match.matchId}
                  className="rounded-2xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-4 flex flex-col justify-between gap-4"
                >
                  <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3.5">
                    <div className="w-16 h-16 rounded-2xl bg-[#202737] overflow-hidden flex items-center justify-center shrink-0">
                      {peer.mainPhotoUrl ? (
                        <img
                          src={peer.mainPhotoUrl}
                          alt={peer.displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-6 h-6 text-[#A7AFBF]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display font-bold truncate">
                        {peer.displayName}, {peer.age}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#A7AFBF] truncate">
                        {peer.city}, {peer.country}
                      </p>
                    </div>
                  </Link>
                  <div className="flex gap-2">
                    <Link
                      to={`/messages/${match.matchId}`}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-[#FF5277] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{t('likes.startChat')}</span>
                    </Link>
                    <Link
                      to={`/profile/${peer.uid}`}
                      className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-[#202737] text-xs font-medium"
                    >
                      {t('nearby.viewProfile')}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : tab === 'requests' ? (
          <div className="space-y-6">
            {/* Incoming Friend Requests */}
            <section className="space-y-3">
              <h2 className="font-display text-base sm:text-lg font-bold flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#9B7BFF]" />
                <span>
                  {t('likes.incomingRequestsTitle')} ({incomingReqs.length})
                </span>
              </h2>
              {incomingReqs.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-6 text-center text-sm text-slate-500 dark:text-[#A7AFBF]">
                  {t('likes.emptyIncomingRequests')}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {incomingReqs.map(({ request, profile: peer }) => (
                    <div
                      key={request.requestId}
                      className="rounded-2xl bg-white dark:bg-[#171C28] border border-[#9B7BFF]/30 p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3">
                          <div className="w-14 h-14 rounded-2xl bg-[#202737] overflow-hidden flex items-center justify-center shrink-0">
                            {peer.mainPhotoUrl ? (
                              <img
                                src={peer.mainPhotoUrl}
                                alt={peer.displayName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-6 h-6 text-[#A7AFBF]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-display font-bold truncate">
                              {peer.displayName}, {peer.age}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-[#A7AFBF] truncate">
                              {peer.city}, {peer.country}
                            </p>
                          </div>
                        </Link>
                        {request.introMessage && (
                          <div className="rounded-xl bg-slate-50 dark:bg-[#202737] p-3 text-xs text-slate-700 dark:text-white/90 leading-relaxed">
                            “{request.introMessage}”
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={actingUid === peer.uid}
                          onClick={() => handleAcceptRequest(peer, true)}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-[#35C98A] text-[#0D1018] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>{t('card.acceptFriendBtn')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={actingUid === peer.uid}
                          onClick={() => handleDeclineRequest(peer.uid)}
                          className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-[#202737] text-slate-600 dark:text-[#A7AFBF] hover:text-[#F05265] text-xs font-medium"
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
              <h2 className="font-display text-base sm:text-lg font-bold flex items-center gap-2">
                <Check className="w-4 h-4 text-[#A7AFBF]" />
                <span>
                  {t('likes.outgoingRequestsTitle')} ({outgoingReqs.length})
                </span>
              </h2>
              {outgoingReqs.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-6 text-center text-sm text-slate-500 dark:text-[#A7AFBF]">
                  {t('likes.emptyOutgoingRequests')}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {outgoingReqs.map(({ request, profile: peer }) => (
                    <div
                      key={request.requestId}
                      className="rounded-2xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-4 flex items-center justify-between gap-3"
                    >
                      <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-xl bg-[#202737] overflow-hidden flex items-center justify-center shrink-0">
                          {peer.mainPhotoUrl ? (
                            <img
                              src={peer.mainPhotoUrl}
                              alt={peer.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5 text-[#A7AFBF]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-sm truncate">
                            {peer.displayName}, {peer.age}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#A7AFBF] truncate">
                            {request.introMessage || peer.city}
                          </p>
                        </div>
                      </Link>
                      <button
                        type="button"
                        disabled={actingUid === peer.uid}
                        onClick={() => handleCancelOutgoing(peer.uid)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#202737] text-xs font-medium text-slate-600 dark:text-[#A7AFBF] hover:text-[#F05265] shrink-0"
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
          <div className="space-y-4">
            <div className="inline-flex rounded-xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-1 gap-1">
              <button
                type="button"
                onClick={() => setLikesSubTab('received')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  likesSubTab === 'received'
                    ? 'bg-[#FF5277] text-white'
                    : 'text-slate-600 dark:text-[#A7AFBF]'
                }`}
              >
                {t('likes.receivedTab')} ({received.length})
              </button>
              <button
                type="button"
                onClick={() => setLikesSubTab('sent')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  likesSubTab === 'sent'
                    ? 'bg-[#FF5277] text-white'
                    : 'text-slate-600 dark:text-[#A7AFBF]'
                }`}
              >
                {t('likes.sentTab')} ({sent.length})
              </button>
            </div>

            {likesSubTab === 'received' ? (
              !isVip ? (
                <div className="rounded-3xl bg-white dark:bg-[#171C28] border border-amber-500/30 p-8 text-center space-y-4">
                  <Crown className="w-10 h-10 text-amber-400 mx-auto" />
                  <h2 className="font-display text-xl font-bold">{t('likes.vipUnlockTitle')}</h2>
                  <p className="text-sm text-slate-600 dark:text-[#A7AFBF] max-w-md mx-auto">
                    {t('likes.vipUnlockDesc')} ({received.length})
                  </p>
                  <Link
                    to="/subscription"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF5277] text-white text-xs font-semibold"
                  >
                    {t('likes.upgradeVip')}
                  </Link>
                </div>
              ) : received.length === 0 ? (
                <div className="rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-10 text-center text-sm text-slate-500 dark:text-[#A7AFBF]">
                  {t('likes.emptyLikes')}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {received.map(({ like, profile: peer }) => (
                    <div
                      key={like.likeId}
                      className="rounded-2xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-4 space-y-4"
                    >
                      <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3">
                        <div className="w-14 h-14 rounded-2xl bg-[#202737] overflow-hidden flex items-center justify-center shrink-0">
                          {peer.mainPhotoUrl ? (
                            <img
                              src={peer.mainPhotoUrl}
                              alt={peer.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-6 h-6 text-[#A7AFBF]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-bold truncate">
                            {peer.displayName}, {peer.age}
                          </p>
                          <p className="text-xs text-[#9B7BFF] flex items-center gap-1">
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
                        className="w-full py-2 rounded-xl bg-[#FF5277] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        {t('nearby.like')}
                      </button>
                    </div>
                  ))}
                </div>
              )
            ) : sent.length === 0 ? (
              <div className="rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-10 text-center text-sm text-slate-500 dark:text-[#A7AFBF]">
                {t('likes.emptyLikes')}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {sent.map(({ like, profile: peer }) => (
                  <div
                    key={like.likeId}
                    className="rounded-2xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-4 flex items-center justify-between gap-3"
                  >
                    <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#202737] overflow-hidden flex items-center justify-center shrink-0">
                        {peer.mainPhotoUrl ? (
                          <img
                            src={peer.mainPhotoUrl}
                            alt={peer.displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-5 h-5 text-[#A7AFBF]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">
                          {peer.displayName}, {peer.age}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-[#A7AFBF] truncate">
                          {peer.city}
                        </p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleUndo(peer.uid)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-[#202737] text-slate-600 dark:text-[#A7AFBF] hover:text-[#F05265]"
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
          <div className="rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-6 sm:p-10 text-center space-y-3">
            <Bookmark className="w-10 h-10 text-[#9B7BFF] mx-auto" />
            <h2 className="font-display text-xl font-bold">{t('likes.emptySaved')}</h2>
            <p className="text-sm text-slate-600 dark:text-[#A7AFBF] max-w-md mx-auto">
              {t('likes.emptySavedDesc')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {savedProfiles.map(({ save, profile: peer }) => {
              const matched = matches.find((m) => m.profile.uid === peer.uid);
              return (
                <div
                  key={save.saveId}
                  className="rounded-2xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-4 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/profile/${peer.uid}`} className="flex items-center gap-3 min-w-0">
                      <div className="w-14 h-14 rounded-2xl bg-[#202737] overflow-hidden flex items-center justify-center shrink-0">
                        {peer.mainPhotoUrl ? (
                          <img
                            src={peer.mainPhotoUrl}
                            alt={peer.displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-6 h-6 text-[#A7AFBF]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-display font-bold truncate">
                          {peer.displayName}, {peer.age}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-[#A7AFBF] truncate">
                          {peer.city}, {peer.country}
                        </p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRemoveSaved(peer.uid)}
                      aria-label={t('photos.delete')}
                      className="p-2 rounded-xl text-slate-400 hover:text-[#F05265]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex gap-2">
                    {matched ? (
                      <Link
                        to={`/messages/${matched.match.matchId}`}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#FF5277] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{t('card.openChatBtn')}</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIcebreakerTarget(peer)}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#FF5277] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{t('card.sendMessageBtn')}</span>
                      </button>
                    )}
                    <Link
                      to={`/profile/${peer.uid}`}
                      className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-[#202737] text-xs font-medium"
                    >
                      {t('nearby.viewProfile')}
                    </Link>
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
