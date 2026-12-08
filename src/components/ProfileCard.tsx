import React from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Bookmark,
  Check,
  Eye,
  Heart,
  MapPin,
  MessageCircle,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CompatibilityResult, UserProfile } from '../types/nearme';
import type { PeerRelationshipState } from '../services/matchService';
import { formatApproxDistance } from '../utils/geo';
import { formatCompatibilityReason } from '../utils/matchmaking';

interface ProfileCardProps {
  profile: UserProfile;
  distanceKm?: number;
  compatibility?: CompatibilityResult;
  relationship?: PeerRelationshipState;
  onLike?: () => void;
  onSuperLike?: () => void;
  onPass?: () => void;
  onFriendRequest?: () => void;
  onAcceptFriendRequest?: () => void;
  onCancelFriendRequest?: () => void;
  onSendMessage?: () => void;
  onToggleSave?: () => void;
  compact?: boolean;
  actionDisabled?: boolean;
}

export const ProfileCard: React.FC<ProfileCardProps> = ({
  profile,
  distanceKm,
  compatibility,
  relationship,
  onLike,
  onSuperLike,
  onPass,
  onFriendRequest,
  onAcceptFriendRequest,
  onCancelFriendRequest,
  onSendMessage,
  onToggleSave,
  compact = false,
  actionDisabled = false,
}) => {
  const { t } = useTranslation();

  const visibleInterests = (profile.interests || []).slice(0, 4);
  const topReason = compatibility?.reasons?.[0];
  const reasonText = topReason
    ? formatCompatibilityReason(topReason, (key, opts) => String(t(key, opts)))
    : '';

  const isMatched = Boolean(relationship?.matchId);
  const hasIncomingRequest = relationship?.incomingRequest?.status === 'pending';
  const hasOutgoingRequest = relationship?.outgoingRequest?.status === 'pending';
  const isLiked =
    relationship?.likeType === 'like' || relationship?.likeType === 'superlike';
  const isSaved = Boolean(relationship?.saved);

  return (
    <article
      data-testid={`profile-card-${profile.uid}`}
      className="group rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 overflow-hidden flex flex-col transition-all hover:border-[#FF5277]/40"
    >
      {/* Photo container */}
      <div
        className={`relative w-full overflow-hidden bg-slate-100 dark:bg-[#202737] ${
          compact ? 'aspect-[4/4.0]' : 'aspect-[4/4.3]'
        }`}
      >
        <Link to={`/profile/${profile.uid}`} className="block w-full h-full">
          {profile.mainPhotoUrl && profile.mainPhotoVisibility !== 'private' ? (
            <img
              src={profile.mainPhotoUrl}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#FF5277]/15 via-[#171C28] to-[#9B7BFF]/15">
              <User className="w-12 h-12 text-[#A7AFBF]" />
            </div>
          )}
        </Link>

        {/* Top status row */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
          <div className="flex flex-wrap items-center gap-1.5">
            {profile.isOnline && (
              <span className="px-2.5 py-1 rounded-lg bg-[#0D1018]/80 backdrop-blur-md text-[#35C98A] text-xs font-medium">
                {t('messages.online')}
              </span>
            )}
            {typeof distanceKm === 'number' && distanceKm > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0D1018]/80 backdrop-blur-md text-white text-xs font-medium tabular-nums">
                <MapPin className="w-3.5 h-3.5 text-[#FF5277]" />
                {formatApproxDistance(distanceKm)}
              </span>
            )}
            {isMatched ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#35C98A]/90 text-[#0D1018] text-xs font-semibold">
                <Check className="w-3.5 h-3.5" />
                {t('card.matchedBadge')}
              </span>
            ) : hasIncomingRequest ? (
              <span className="px-2.5 py-1 rounded-lg bg-[#9B7BFF]/90 text-white text-xs font-semibold">
                {t('card.incomingRequestBadge')}
              </span>
            ) : hasOutgoingRequest ? (
              <span className="px-2.5 py-1 rounded-lg bg-[#0D1018]/85 border border-white/15 text-white text-xs font-medium">
                {t('card.requestSentBadge')}
              </span>
            ) : null}
          </div>

          {onToggleSave && (
            <button
              type="button"
              disabled={actionDisabled}
              onClick={onToggleSave}
              aria-label={isSaved ? t('card.savedProfile') : t('card.saveProfile')}
              title={isSaved ? t('card.savedProfile') : t('card.saveProfile')}
              className={`pointer-events-auto p-2 rounded-xl backdrop-blur-md transition-colors ${
                isSaved
                  ? 'bg-[#FF5277] text-white'
                  : 'bg-[#0D1018]/75 text-white/85 hover:bg-[#0D1018]'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>

        {/* Bottom gradient */}
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0D1018]/95 via-[#0D1018]/45 to-transparent pointer-events-none" />

        <div className="absolute bottom-3 inset-x-4 flex items-end justify-between gap-2 text-white">
          <Link to={`/profile/${profile.uid}`} className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h3 className="font-display text-lg font-bold truncate">
                {profile.displayName}, <span className="tabular-nums">{profile.age}</span>
              </h3>
              {profile.verificationStatus === 'verified' && (
                <BadgeCheck
                  className="w-5 h-5 text-[#35C98A] shrink-0"
                  aria-label={t('profile.verified')}
                />
              )}
            </div>
            <p className="text-xs text-white/80 truncate">
              {profile.city}
              {profile.country ? ` · ${profile.country}` : ''}
              {profile.occupation ? ` · ${profile.occupation}` : ''}
            </p>
          </Link>

          <Link
            to={`/profile/${profile.uid}`}
            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-[11px] font-medium text-white transition-colors whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{t('nearby.viewProfile')}</span>
          </Link>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {compatibility ? (
              <div className="text-xs font-medium text-[#9B7BFF] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="tabular-nums">
                  {t('matchmaking.scoreLabel', { score: compatibility.score })}
                </span>
              </div>
            ) : (
              <span />
            )}

            {profile.relationshipGoals && profile.relationshipGoals !== 'undecided' && (
              <span className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#202737] text-slate-600 dark:text-[#A7AFBF] font-medium">
                {t(`common.goals.${profile.relationshipGoals}`)}
              </span>
            )}
          </div>

          {profile.biography && (
            <p className="text-sm text-slate-600 dark:text-[#A7AFBF] line-clamp-2 leading-relaxed">
              {profile.biography}
            </p>
          )}

          {visibleInterests.length > 0 && (
            <p className="text-xs text-slate-500 dark:text-[#A7AFBF] truncate">
              {visibleInterests
                .map((item) => t(`common.interestLabels.${item}`, { defaultValue: item }))
                .join(' · ')}
            </p>
          )}

          {reasonText && (
            <p className="text-[11px] text-slate-500 dark:text-[#A7AFBF]/85 truncate">
              {reasonText}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="pt-2.5 space-y-2 border-t border-slate-100 dark:border-white/5">
          {/* Primary Social Row: Message + Friend Request */}
          {(onSendMessage || onFriendRequest || onAcceptFriendRequest || isMatched) && (
            <div className="grid grid-cols-2 gap-2">
              {isMatched && relationship?.matchId ? (
                <Link
                  to={`/messages/${relationship.matchId}`}
                  className="col-span-2 min-h-[42px] px-3 rounded-xl bg-[#FF5277] hover:bg-[#FF5277]/90 text-white flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{t('card.openChatBtn')}</span>
                </Link>
              ) : (
                <>
                  {hasIncomingRequest && onAcceptFriendRequest ? (
                    <button
                      type="button"
                      disabled={actionDisabled}
                      onClick={onAcceptFriendRequest}
                      className="min-h-[42px] px-2.5 rounded-xl bg-[#35C98A] hover:bg-[#35C98A]/90 text-[#0D1018] flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <UserCheck className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t('card.acceptFriendBtn')}</span>
                    </button>
                  ) : hasOutgoingRequest ? (
                    <button
                      type="button"
                      disabled={actionDisabled || !onCancelFriendRequest}
                      onClick={onCancelFriendRequest}
                      title={t('card.cancelRequestHint')}
                      className="min-h-[42px] px-2.5 rounded-xl bg-[#9B7BFF]/15 text-[#9B7BFF] border border-[#9B7BFF]/30 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-70"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t('card.requestSentBtn')}</span>
                    </button>
                  ) : onFriendRequest ? (
                    <button
                      type="button"
                      disabled={actionDisabled}
                      onClick={onFriendRequest}
                      className="min-h-[42px] px-2.5 rounded-xl bg-[#9B7BFF]/15 hover:bg-[#9B7BFF]/25 text-[#9B7BFF] flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <UserPlus className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t('card.addFriendBtn')}</span>
                    </button>
                  ) : null}

                  {onSendMessage && (
                    <button
                      type="button"
                      disabled={actionDisabled}
                      onClick={onSendMessage}
                      className={`min-h-[42px] px-2.5 rounded-xl bg-[#FF5277]/15 hover:bg-[#FF5277]/25 text-[#FF5277] border border-[#FF5277]/30 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        !onFriendRequest && !hasIncomingRequest && !hasOutgoingRequest
                          ? 'col-span-2'
                          : ''
                      }`}
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t('card.sendMessageBtn')}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Discovery Swipe/Interaction Row */}
          {(onPass || onLike || onSuperLike) && (
            <div className="flex items-center justify-between gap-2">
              {onPass && (
                <button
                  type="button"
                  disabled={actionDisabled}
                  onClick={onPass}
                  aria-label={t('nearby.pass')}
                  className="flex-1 min-h-[40px] rounded-xl bg-slate-100 dark:bg-[#202737] hover:bg-slate-200 dark:hover:bg-[#2a3347] text-slate-600 dark:text-[#A7AFBF] flex items-center justify-center gap-1.5 text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <X className="w-4 h-4" />
                  <span>{t('nearby.pass')}</span>
                </button>
              )}
              {onSuperLike && (
                <button
                  type="button"
                  disabled={actionDisabled}
                  onClick={onSuperLike}
                  aria-label={t('nearby.superlike')}
                  className="min-h-[40px] px-3 rounded-xl bg-[#9B7BFF]/15 hover:bg-[#9B7BFF]/25 text-[#9B7BFF] flex items-center justify-center gap-1 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  {!compact && <span>{t('nearby.superlike')}</span>}
                </button>
              )}
              {onLike && (
                <button
                  type="button"
                  disabled={actionDisabled}
                  onClick={onLike}
                  aria-label={t('nearby.like')}
                  className={`flex-1 min-h-[40px] rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                    isLiked
                      ? 'bg-[#FF5277]/20 text-[#FF5277] border border-[#FF5277]/40'
                      : 'bg-[#FF5277] hover:bg-[#FF5277]/90 text-white'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                  <span>{isLiked ? t('card.likedBtn') : t('nearby.like')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
