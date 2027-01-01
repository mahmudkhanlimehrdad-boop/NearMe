import React from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Bookmark,
  Check,
  Heart,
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
  const hasVisiblePhoto =
    Boolean(profile.mainPhotoUrl) && profile.mainPhotoVisibility !== 'private';

  const metaParts: string[] = [];
  if (profile.city) metaParts.push(profile.city);
  if (typeof distanceKm === 'number' && distanceKm > 0) {
    metaParts.push(formatApproxDistance(distanceKm));
  }
  if (profile.isOnline) metaParts.push(t('messages.online'));

  return (
    <article
      data-testid={`profile-card-${profile.uid}`}
      className="nm-card-hover rounded-2xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800/80 overflow-hidden flex flex-col"
    >
      {/* Post Header (Instagram-style author bar) */}
      <header className="px-3.5 py-3 flex items-center justify-between gap-2.5">
        <Link to={`/profile/${profile.uid}`} className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            className={`w-9 h-9 rounded-full p-[2px] shrink-0 ${
              profile.isOnline ? 'nm-story-ring' : 'bg-zinc-200 dark:bg-zinc-800'
            }`}
          >
            <span className="w-full h-full rounded-full overflow-hidden bg-zinc-100 dark:bg-zinc-900 ring-2 ring-white dark:ring-zinc-950 flex items-center justify-center">
              {hasVisiblePhoto ? (
                <img
                  src={profile.mainPhotoUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-4 h-4 text-zinc-400" />
              )}
            </span>
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-[13px] font-bold text-zinc-950 dark:text-white truncate">
                {profile.displayName}
              </span>
              <span className="text-[13px] text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                {profile.age}
              </span>
              {profile.verificationStatus === 'verified' && (
                <BadgeCheck
                  className="w-3.5 h-3.5 text-[#3897F0] shrink-0"
                  aria-label={t('profile.verified')}
                />
              )}
            </div>
            {metaParts.length > 0 && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                {metaParts.join(' · ')}
              </p>
            )}
          </div>
        </Link>

        <Link
          to={`/profile/${profile.uid}`}
          className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 px-2 py-1"
        >
          {t('nearby.viewProfile')}
        </Link>
      </header>

      {/* Edge-to-Edge Media */}
      <Link
        to={`/profile/${profile.uid}`}
        className={`relative block w-full overflow-hidden bg-zinc-100 dark:bg-zinc-900 group ${
          compact ? 'aspect-square' : 'aspect-[4/5]'
        }`}
      >
        {hasVisiblePhoto ? (
          <img
            src={profile.mainPhotoUrl}
            alt={profile.displayName}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-100 dark:bg-zinc-900">
            <User className="w-12 h-12 text-zinc-400" />
          </div>
        )}

        {(isMatched || hasIncomingRequest || hasOutgoingRequest) && (
          <>
            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />
            <div className="absolute bottom-2.5 start-3 text-[11px] font-semibold text-white flex items-center gap-1">
              {isMatched ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{t('card.matchedBadge')}</span>
                </>
              ) : hasIncomingRequest ? (
                <span>{t('card.incomingRequestBadge')}</span>
              ) : (
                <span>{t('card.requestSentBadge')}</span>
              )}
            </div>
          </>
        )}
      </Link>

      {/* Classic Social Icon Action Bar */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5">
          {onLike && (
            <button
              type="button"
              disabled={actionDisabled}
              onClick={onLike}
              aria-label={isLiked ? t('card.likedBtn') : t('nearby.like')}
              title={isLiked ? t('card.likedBtn') : t('nearby.like')}
              className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
                isLiked
                  ? 'text-[#FF305C]'
                  : 'text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900'
              }`}
            >
              <Heart className={`w-[22px] h-[22px] ${isLiked ? 'fill-current' : ''}`} strokeWidth={1.9} />
            </button>
          )}

          {isMatched && relationship?.matchId ? (
            <Link
              to={`/messages/${relationship.matchId}`}
              aria-label={t('card.openChatBtn')}
              title={t('card.openChatBtn')}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
            >
              <MessageCircle className="w-[22px] h-[22px]" strokeWidth={1.9} />
            </Link>
          ) : (
            onSendMessage && (
              <button
                type="button"
                disabled={actionDisabled}
                onClick={onSendMessage}
                aria-label={t('card.sendMessageBtn')}
                title={t('card.sendMessageBtn')}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-40"
              >
                <MessageCircle className="w-[22px] h-[22px]" strokeWidth={1.9} />
              </button>
            )
          )}

          {!isMatched && hasIncomingRequest && onAcceptFriendRequest ? (
            <button
              type="button"
              disabled={actionDisabled}
              onClick={onAcceptFriendRequest}
              aria-label={t('card.acceptFriendBtn')}
              title={t('card.acceptFriendBtn')}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-emerald-600 dark:text-emerald-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-40"
            >
              <UserCheck className="w-[21px] h-[21px]" strokeWidth={2} />
            </button>
          ) : !isMatched && hasOutgoingRequest ? (
            <button
              type="button"
              disabled={actionDisabled || !onCancelFriendRequest}
              onClick={onCancelFriendRequest}
              aria-label={t('card.requestSentBtn')}
              title={t('card.cancelRequestHint')}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[#FF305C] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-50"
            >
              <Check className="w-[21px] h-[21px]" strokeWidth={2.2} />
            </button>
          ) : !isMatched && onFriendRequest ? (
            <button
              type="button"
              disabled={actionDisabled}
              onClick={onFriendRequest}
              aria-label={t('card.addFriendBtn')}
              title={t('card.addFriendBtn')}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-40"
            >
              <UserPlus className="w-[21px] h-[21px]" strokeWidth={1.9} />
            </button>
          ) : null}

          {onSuperLike && (
            <button
              type="button"
              disabled={actionDisabled}
              onClick={onSuperLike}
              aria-label={t('nearby.superlike')}
              title={t('nearby.superlike')}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-900 dark:text-zinc-100 hover:text-[#FF305C] hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-40"
            >
              <Sparkles className="w-[20px] h-[20px]" strokeWidth={1.9} />
            </button>
          )}

          {onPass && (
            <button
              type="button"
              disabled={actionDisabled}
              onClick={onPass}
              aria-label={t('nearby.pass')}
              title={t('nearby.pass')}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-40"
            >
              <X className="w-[20px] h-[20px]" strokeWidth={1.9} />
            </button>
          )}
        </div>

        {onToggleSave && (
          <button
            type="button"
            disabled={actionDisabled}
            onClick={onToggleSave}
            aria-label={isSaved ? t('card.savedProfile') : t('card.saveProfile')}
            title={isSaved ? t('card.savedProfile') : t('card.saveProfile')}
            className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
              isSaved
                ? 'text-zinc-950 dark:text-white'
                : 'text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <Bookmark className={`w-[21px] h-[21px] ${isSaved ? 'fill-current' : ''}`} strokeWidth={1.9} />
          </button>
        )}
      </div>

      {/* Caption & Unboxed Metadata */}
      <div className="px-4 pb-4 space-y-1.5 flex-1 flex flex-col justify-between">
        <div className="space-y-1.5">
          {(compatibility || (profile.relationshipGoals && profile.relationshipGoals !== 'undecided')) && (
            <p className="text-xs font-semibold text-zinc-950 dark:text-white tabular-nums">
              {compatibility && t('matchmaking.scoreLabel', { score: compatibility.score })}
              {compatibility && profile.relationshipGoals && profile.relationshipGoals !== 'undecided' && (
                <span className="text-zinc-400 font-normal"> · </span>
              )}
              {profile.relationshipGoals && profile.relationshipGoals !== 'undecided' && (
                <span className="font-normal text-zinc-500 dark:text-zinc-400">
                  {t(`common.goals.${profile.relationshipGoals}`)}
                </span>
              )}
            </p>
          )}

          {profile.biography && (
            <p className="text-[13px] text-zinc-800 dark:text-zinc-200 line-clamp-2 leading-relaxed">
              <span className="font-bold me-1.5">{profile.displayName}</span>
              {profile.biography}
            </p>
          )}

          {visibleInterests.length > 0 && (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {visibleInterests
                .map((item) => t(`common.interestLabels.${item}`, { defaultValue: item }))
                .join(' · ')}
            </p>
          )}

          {reasonText && (
            <p className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate">{reasonText}</p>
          )}
        </div>

        {isMatched && relationship?.matchId && (
          <Link
            to={`/messages/${relationship.matchId}`}
            className="mt-2 w-full py-2.5 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{t('card.openChatBtn')}</span>
          </Link>
        )}
      </div>
    </article>
  );
};
