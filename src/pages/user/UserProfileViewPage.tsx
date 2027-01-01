import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  BadgeCheck,
  Ban,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flag,
  Globe,
  Heart,
  Instagram,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  AuthorizedContacts,
  ContactMethod,
  ProfilePhoto,
  UserProfile,
} from '../../types/nearme';
import { useApp } from '../../contexts/AppContext';
import { AppShell } from '../../components/AppShell';
import { IcebreakerModal } from '../../components/IcebreakerModal';
import { getUserPhotos, getUserProfile } from '../../services/profileService';
import { getAuthorizedProfileContacts } from '../../services/contactService';
import {
  acceptFriendRequest,
  blockUser,
  cancelFriendRequest,
  getPeerRelationshipState,
  getRelationshipSnapshot,
  isUserBlocked,
  recordInteraction,
  sendFriendRequest,
  submitReport,
  toggleSaveProfile,
  unblockUser,
  type PeerRelationshipState,
} from '../../services/matchService';
import { computeCompatibility } from '../../utils/matchmaking';
import { CONTACT_METHODS, getContactExternalUrl, makePairId } from '../../utils/validation';

const METHOD_ICONS: Record<ContactMethod, React.ComponentType<{ className?: string }>> = {
  instagram: Instagram,
  telegram: Send,
  whatsapp: MessageSquare,
  website: Globe,
  email: Mail,
  mobile: Phone,
};

export const UserProfileViewPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { uid } = useParams<{ uid: string }>();
  const { firebaseUser, profile: myProfile, preferences, setMatchCelebration } = useApp();

  const [targetProfile, setTargetProfile] = useState<UserProfile | null>(null);
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [authorizedContacts, setAuthorizedContacts] = useState<AuthorizedContacts>({});
  const [isMutualMatch, setIsMutualMatch] = useState(false);
  const [peerRel, setPeerRel] = useState<PeerRelationshipState>({});
  const [blocked, setBlocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [icebreakerOpen, setIcebreakerOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Fake or misleading profile');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSent, setReportSent] = useState(false);

  const loadRelationship = useCallback(async () => {
    if (!firebaseUser || !uid || firebaseUser.uid === uid) return;
    const snap = await getRelationshipSnapshot(firebaseUser.uid);
    setPeerRel(getPeerRelationshipState(snap, uid));
  }, [firebaseUser, uid]);

  useEffect(() => {
    if (!uid || !firebaseUser) return;
    let active = true;
    setLoading(true);
    Promise.all([
      getUserProfile(uid),
      getUserPhotos(uid, firebaseUser.uid).catch(() => []),
      getAuthorizedProfileContacts(uid, firebaseUser.uid),
      isUserBlocked(firebaseUser.uid, uid),
      firebaseUser.uid !== uid ? getRelationshipSnapshot(firebaseUser.uid) : Promise.resolve(null),
    ])
      .then(([prof, phList, contactRes, isBlk, relSnap]) => {
        if (!active) return;
        setTargetProfile(prof);
        setPhotos(phList);
        setAuthorizedContacts(contactRes.contacts);
        setIsMutualMatch(contactRes.isMutualMatch);
        setBlocked(isBlk || contactRes.isBlocked);
        if (relSnap) setPeerRel(getPeerRelationshipState(relSnap, uid));
        setPhotoIdx(0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [uid, firebaseUser]);

  const showToast = (msg: string) => {
    setErrorMsg('');
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? '' : curr));
    }, 3500);
  };

  const showError = (msg?: string) => {
    const resolved = msg || t('errors.actionFailed');
    setToastMsg('');
    setErrorMsg(resolved);
    window.setTimeout(() => {
      setErrorMsg((curr) => (curr === resolved ? '' : curr));
    }, 4500);
  };

  const handleLike = async (type: 'like' | 'superlike') => {
    if (!myProfile || !targetProfile) return;
    setActing(true);
    try {
      const res = await recordInteraction({
        fromUid: myProfile.uid,
        fromName: myProfile.displayName,
        toUid: targetProfile.uid,
        type,
      });
      await loadRelationship();
      if (res.matched && res.matchId) {
        setIsMutualMatch(true);
        setMatchCelebration({
          matchId: res.matchId,
          peerName: targetProfile.displayName,
          peerPhoto: targetProfile.mainPhotoUrl,
        });
        const updatedContacts = await getAuthorizedProfileContacts(targetProfile.uid, myProfile.uid);
        setAuthorizedContacts(updatedContacts.contacts);
      } else {
        showToast(
          type === 'superlike'
            ? t('card.superlikeSentToast', { name: targetProfile.displayName })
            : t('card.likeSentToast', { name: targetProfile.displayName })
        );
      }
    } catch {
      showError();
    } finally {
      setActing(false);
    }
  };

  const handleFriendRequest = async (introMessage?: string): Promise<boolean> => {
    if (!myProfile || !targetProfile) return false;
    setActing(true);
    try {
      const res = await sendFriendRequest({
        fromUid: myProfile.uid,
        fromName: myProfile.displayName,
        fromPhotoUrl: myProfile.mainPhotoUrl,
        toUid: targetProfile.uid,
        introMessage,
      });
      await loadRelationship();
      if (res.status === 'matched' && res.matchId) {
        setIsMutualMatch(true);
        const updatedContacts = await getAuthorizedProfileContacts(targetProfile.uid, myProfile.uid);
        setAuthorizedContacts(updatedContacts.contacts);
        if (introMessage) {
          navigate(`/messages/${res.matchId}`);
        } else {
          setMatchCelebration({
            matchId: res.matchId,
            peerName: targetProfile.displayName,
            peerPhoto: targetProfile.mainPhotoUrl,
          });
        }
      } else {
        showToast(
          introMessage
            ? t('card.messageRequestSentToast', { name: targetProfile.displayName })
            : t('card.friendRequestSentToast', { name: targetProfile.displayName })
        );
      }
      return true;
    } catch {
      showError(introMessage ? t('errors.messageFailed') : t('errors.actionFailed'));
      return false;
    } finally {
      setActing(false);
    }
  };

  const handleAcceptFriend = async () => {
    if (!myProfile || !targetProfile) return;
    setActing(true);
    try {
      const res = await acceptFriendRequest({
        currentUid: myProfile.uid,
        currentName: myProfile.displayName,
        requesterUid: targetProfile.uid,
      });
      setIsMutualMatch(true);
      await loadRelationship();
      const updatedContacts = await getAuthorizedProfileContacts(targetProfile.uid, myProfile.uid);
      setAuthorizedContacts(updatedContacts.contacts);
      setMatchCelebration({
        matchId: res.matchId,
        peerName: targetProfile.displayName,
        peerPhoto: targetProfile.mainPhotoUrl,
      });
    } catch {
      showError();
    } finally {
      setActing(false);
    }
  };

  const handleCancelFriend = async () => {
    if (!myProfile || !targetProfile) return;
    setActing(true);
    try {
      await cancelFriendRequest(myProfile.uid, targetProfile.uid);
      await loadRelationship();
      showToast(t('card.requestCanceledToast'));
    } catch {
      showError();
    } finally {
      setActing(false);
    }
  };

  const handleToggleSave = async () => {
    if (!myProfile || !targetProfile) return;
    try {
      const saved = await toggleSaveProfile(myProfile.uid, targetProfile.uid);
      setPeerRel((prev) => ({ ...prev, saved }));
      showToast(saved ? t('card.savedToast') : t('card.unsavedToast'));
    } catch {
      showError();
    }
  };

  const handleBlockToggle = async () => {
    if (!firebaseUser || !targetProfile) return;
    try {
      if (blocked) {
        await unblockUser(firebaseUser.uid, targetProfile.uid);
        setBlocked(false);
        const updated = await getAuthorizedProfileContacts(targetProfile.uid, firebaseUser.uid);
        setAuthorizedContacts(updated.contacts);
      } else {
        await blockUser(firebaseUser.uid, targetProfile.uid);
        setBlocked(true);
        setIsMutualMatch(false);
        setAuthorizedContacts({});
      }
    } catch {
      showError();
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !targetProfile) return;
    try {
      await submitReport({
        reporterUid: firebaseUser.uid,
        targetUid: targetProfile.uid,
        targetType: 'profile',
        reason: reportReason,
        details: reportDetails,
      });
      setReportSent(true);
      setTimeout(() => {
        setReportOpen(false);
        setReportSent(false);
      }, 1000);
    } catch {
      showError();
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="max-w-[935px] mx-auto px-4 sm:px-6 py-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="aspect-[4/5] rounded-2xl bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
            <div className="space-y-4 py-4">
              <div className="h-8 w-48 rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
              <div className="h-4 w-64 rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
              <div className="h-24 w-full rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!targetProfile) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto p-10 text-center space-y-4">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{t('discover.emptyTitle')}</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-5 py-2 rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-black text-xs font-semibold"
          >
            {t('onboarding.back')}
          </button>
        </div>
      </AppShell>
    );
  }

  const isOwn = firebaseUser?.uid === targetProfile.uid;
  const compatibility =
    myProfile && !isOwn ? computeCompatibility(myProfile, preferences, targetProfile) : null;

  const visiblePhotos =
    photos.length > 0
      ? photos
      : targetProfile.mainPhotoUrl && targetProfile.mainPhotoVisibility !== 'private'
        ? [{ photoId: 'main', url: targetProfile.mainPhotoUrl, cropX: 50, cropY: 50, zoom: 1 } as ProfilePhoto]
        : [];

  const activePhoto = visiblePhotos[photoIdx];
  const visibleContactEntries = CONTACT_METHODS.filter((m) => Boolean(authorizedContacts[m]));
  const hasIncomingRequest = peerRel.incomingRequest?.status === 'pending';
  const hasOutgoingRequest = peerRel.outgoingRequest?.status === 'pending';
  const isLiked = peerRel.likeType === 'like' || peerRel.likeType === 'superlike';

  return (
    <AppShell>
      <div className="nm-fade-up max-w-[935px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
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

        {/* Main Instagram Post/Profile Split */}
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-6 md:gap-10 pb-8 border-b border-zinc-200 dark:border-zinc-800">
          {/* Carousel Photo Viewer */}
          <div className="relative aspect-[4/5] rounded-2xl bg-zinc-100 dark:bg-zinc-900 overflow-hidden select-none">
            {activePhoto ? (
              <img
                src={activePhoto.url}
                alt={targetProfile.displayName}
                referrerPolicy="no-referrer"
                style={{
                  objectPosition: `${activePhoto.cropX ?? 50}% ${activePhoto.cropY ?? 50}%`,
                }}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <User className="w-16 h-16 text-zinc-400 dark:text-zinc-600" />
              </div>
            )}

            {/* Story-style Progress Bar Segments */}
            {visiblePhotos.length > 1 && (
              <div className="absolute top-2.5 inset-x-2.5 flex items-center gap-1 z-10">
                {visiblePhotos.map((ph, idx) => (
                  <button
                    key={ph.photoId}
                    type="button"
                    onClick={() => setPhotoIdx(idx)}
                    aria-label={`${idx + 1} / ${visiblePhotos.length}`}
                    className="h-1 flex-1 rounded-full bg-white/40 overflow-hidden"
                  >
                    <span
                      className={`block h-full rounded-full bg-white transition-all duration-200 ${
                        idx === photoIdx ? 'w-full' : idx < photoIdx ? 'w-full opacity-70' : 'w-0'
                      }`}
                    />
                  </button>
                ))}
              </div>
            )}

            {visiblePhotos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setPhotoIdx((i) => (i - 1 + visiblePhotos.length) % visiblePhotos.length)
                  }
                  className="absolute start-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 text-white flex items-center justify-center transition-colors"
                  aria-label="Previous photo"
                >
                  <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoIdx((i) => (i + 1) % visiblePhotos.length)}
                  className="absolute end-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 text-white flex items-center justify-center transition-colors"
                  aria-label="Next photo"
                >
                  <ChevronRight className="w-5 h-5 rtl:rotate-180" />
                </button>
              </>
            )}
          </div>

          {/* Profile Details & Social Actions */}
          <div className="flex flex-col justify-between gap-6">
            <div className="space-y-5">
              {/* Story Ring Header */}
              <div className="flex items-center gap-3.5">
                <div
                  className={`p-[2.5px] rounded-full shrink-0 ${
                    targetProfile.isOnline
                      ? 'nm-story-ring'
                      : 'bg-zinc-200 dark:bg-zinc-800'
                  }`}
                >
                  <div className="w-14 h-14 rounded-full bg-white dark:bg-black p-[2px]">
                    <div className="w-full h-full rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center">
                      {targetProfile.mainPhotoUrl ? (
                        <img
                          src={targetProfile.mainPhotoUrl}
                          alt={targetProfile.displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-6 h-6 text-zinc-400 dark:text-zinc-600" />
                      )}
                    </div>
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h1 className="font-display text-2xl font-bold text-zinc-900 dark:text-white truncate">
                      {targetProfile.displayName},{' '}
                      <span className="tabular-nums">{targetProfile.age}</span>
                    </h1>
                    {targetProfile.verificationStatus === 'verified' && (
                      <BadgeCheck className="w-5 h-5 text-[#3897F0] shrink-0" />
                    )}
                  </div>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 truncate">
                    {[targetProfile.city, targetProfile.country, targetProfile.occupation]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              {compatibility && (
                <div className="py-3 border-t border-b border-zinc-200 dark:border-zinc-800 space-y-1">
                  <p className="text-xs font-semibold text-[#FF305C] flex items-center gap-1.5 tabular-nums">
                    <Sparkles className="w-3.5 h-3.5" />
                    {t('matchmaking.scoreLabel', { score: compatibility.score })}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t('matchmaking.disclaimer')}
                  </p>
                </div>
              )}

              {targetProfile.biography && (
                <p className="text-sm sm:text-[15px] leading-relaxed text-zinc-800 dark:text-zinc-200">
                  {targetProfile.biography}
                </p>
              )}

              <div className="space-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                <p>
                  <strong className="text-zinc-900 dark:text-white font-semibold">
                    {t('common.relationshipGoals')}:
                  </strong>{' '}
                  {t(`common.goals.${targetProfile.relationshipGoals}`)}
                </p>
                {targetProfile.interests?.length > 0 && (
                  <p>
                    <strong className="text-zinc-900 dark:text-white font-semibold">
                      {t('common.interests')}:
                    </strong>{' '}
                    {targetProfile.interests
                      .map((i) => t(`common.interestLabels.${i}`, { defaultValue: i }))
                      .join(' · ')}
                  </p>
                )}
                {targetProfile.languages?.length > 0 && (
                  <p>
                    <strong className="text-zinc-900 dark:text-white font-semibold">
                      {t('common.languages')}:
                    </strong>{' '}
                    {targetProfile.languages.join(' · ')}
                  </p>
                )}
              </div>
            </div>

            {/* Action Bar */}
            {!isOwn && (
              <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                {blocked ? (
                  <div className="py-3 px-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-[#FF305C] flex items-center justify-between gap-2">
                    <span>{t('profile.blockedNotice')}</span>
                    <button
                      type="button"
                      onClick={handleBlockToggle}
                      className="underline font-semibold"
                    >
                      {t('profile.unblockUser')}
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Instagram-style Icon Action Bar */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        {!isMutualMatch && (
                          <>
                            <button
                              type="button"
                              disabled={acting}
                              onClick={() => handleLike('like')}
                              aria-label={isLiked ? t('card.likedBtn') : t('nearby.like')}
                              title={isLiked ? t('card.likedBtn') : t('nearby.like')}
                              className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors disabled:opacity-50 ${
                                isLiked
                                  ? 'text-[#FF305C]'
                                  : 'text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900'
                              }`}
                            >
                              <Heart className={`w-6 h-6 ${isLiked ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              type="button"
                              disabled={acting}
                              onClick={() => handleLike('superlike')}
                              aria-label={t('nearby.superlike')}
                              title={t('nearby.superlike')}
                              className="w-11 h-11 rounded-full text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors disabled:opacity-50"
                            >
                              <Sparkles className="w-5 h-5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => {
                            if (isMutualMatch && myProfile) {
                              navigate(`/messages/${makePairId(myProfile.uid, targetProfile.uid)}`);
                            } else {
                              setIcebreakerOpen(true);
                            }
                          }}
                          aria-label={t('card.sendMessageBtn')}
                          title={t('card.sendMessageBtn')}
                          className="w-11 h-11 rounded-full text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors disabled:opacity-50"
                        >
                          <MessageCircle className="w-6 h-6" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleToggleSave}
                          aria-label={peerRel.saved ? t('card.savedProfile') : t('card.saveProfile')}
                          title={peerRel.saved ? t('card.savedProfile') : t('card.saveProfile')}
                          className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                            peerRel.saved
                              ? 'text-zinc-900 dark:text-white'
                              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                          }`}
                        >
                          <Bookmark className={`w-5 h-5 ${peerRel.saved ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={handleBlockToggle}
                          aria-label={t('profile.blockUser')}
                          title={t('profile.blockUser')}
                          className="w-11 h-11 rounded-full text-zinc-500 dark:text-zinc-400 hover:text-[#FF305C] hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors"
                        >
                          <Ban className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setReportOpen(true)}
                          aria-label={t('profile.reportUser')}
                          title={t('profile.reportUser')}
                          className="w-11 h-11 rounded-full text-zinc-500 dark:text-zinc-400 hover:text-amber-500 hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-center transition-colors"
                        >
                          <Flag className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    {/* Primary Action Buttons */}
                    <div className="flex flex-wrap gap-2">
                      {isMutualMatch && myProfile ? (
                        <Link
                          to={`/messages/${makePairId(myProfile.uid, targetProfile.uid)}`}
                          className="flex-1 h-11 px-4 rounded-xl bg-[#FF305C] hover:bg-[#FF305C]/90 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>{t('card.openChatBtn')}</span>
                        </Link>
                      ) : (
                        <>
                          {hasIncomingRequest ? (
                            <button
                              type="button"
                              disabled={acting}
                              onClick={handleAcceptFriend}
                              className="flex-1 h-10 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
                            >
                              <UserCheck className="w-4 h-4" />
                              <span>{t('card.acceptFriendBtn')}</span>
                            </button>
                          ) : hasOutgoingRequest ? (
                            <button
                              type="button"
                              disabled={acting}
                              onClick={handleCancelFriend}
                              className="flex-1 h-10 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
                            >
                              <Check className="w-4 h-4" />
                              <span>{t('card.requestSentBtn')}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={acting}
                              onClick={() => handleFriendRequest()}
                              className="flex-1 h-10 px-4 rounded-xl bg-[#FF305C] hover:bg-[#FF305C]/90 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
                            >
                              <UserPlus className="w-4 h-4" />
                              <span>{t('card.addFriendBtn')}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={acting}
                            onClick={() => setIcebreakerOpen(true)}
                            className="flex-1 h-10 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-900 dark:text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>{t('card.sendMessageBtn')}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 3-Column Square Photo Grid */}
        {visiblePhotos.length > 0 && (
          <section className="space-y-4">
            <div className="grid grid-cols-3 gap-1 sm:gap-2">
              {visiblePhotos.map((ph, idx) => {
                const isActive = idx === photoIdx;
                return (
                  <button
                    key={ph.photoId}
                    type="button"
                    onClick={() => {
                      setPhotoIdx(idx);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`relative aspect-square bg-zinc-100 dark:bg-zinc-900 overflow-hidden group transition-opacity ${
                      isActive ? 'ring-2 ring-[#FF305C]' : 'hover:opacity-90'
                    }`}
                  >
                    <img
                      src={ph.url}
                      alt={`${targetProfile.displayName} ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      style={{
                        objectPosition: `${ph.cropX ?? 50}% ${ph.cropY ?? 50}%`,
                      }}
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Contact Me Section (Authorized Channels Only) */}
        <section
          aria-labelledby="contact-me-heading"
          className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="contact-me-heading"
                className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-white"
              >
                {t('profile.contactMeTitle')}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {t('profile.contactMeSubtitle')}
              </p>
            </div>
            {isOwn && (
              <Link
                to="/profile/contacts"
                className="text-xs font-semibold text-[#FF305C] hover:underline"
              >
                {t('profile.myContacts')}
              </Link>
            )}
          </div>

          {blocked || visibleContactEntries.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {isMutualMatch ? t('profile.noMatchContacts') : t('profile.noPublicContacts')}
            </p>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-t border-b border-zinc-200 dark:border-zinc-800">
              {visibleContactEntries.map((method) => {
                const value = authorizedContacts[method]!;
                const href = getContactExternalUrl(method, value);
                const Icon = METHOD_ICONS[method];
                return href ? (
                  <a
                    key={method}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-3.5 px-1 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-950 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Icon className="w-4 h-4 text-[#FF305C] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {t(`contacts.${method}`)}
                        </p>
                        <p className="text-sm font-medium text-zinc-900 dark:text-white truncate">
                          {value}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-zinc-400 shrink-0" />
                  </a>
                ) : null;
              })}
            </div>
          )}
        </section>

        {icebreakerOpen && (
          <IcebreakerModal
            target={targetProfile}
            isMatched={isMutualMatch}
            sending={acting}
            onClose={() => setIcebreakerOpen(false)}
            onSend={async (msg) => {
              const ok = await handleFriendRequest(msg);
              if (!ok) throw new Error('send_failed');
              setIcebreakerOpen(false);
            }}
          />
        )}

        {/* Report Modal */}
        {reportOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <form
              onSubmit={handleReport}
              className="nm-modal-in max-w-md w-full rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl"
            >
              <h3 className="font-display text-lg font-bold text-zinc-900 dark:text-white">
                {t('profile.reportUser')}
              </h3>
              {reportSent ? (
                <p className="text-sm text-emerald-500">{t('legal.contactSuccess')}</p>
              ) : (
                <>
                  <input
                    type="text"
                    required
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF305C]"
                  />
                  <textarea
                    rows={3}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder={t('legal.messageLabel')}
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
                </>
              )}
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
};
