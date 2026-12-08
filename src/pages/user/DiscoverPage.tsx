import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bookmark,
  CheckCircle2,
  LayoutGrid,
  RotateCcw,
  Rows3,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { NearbyCandidate, PreferredGender, UserProfile } from '../../types/nearme';
import { useApp } from '../../contexts/AppContext';
import { AppShell } from '../../components/AppShell';
import { ProfileCard } from '../../components/ProfileCard';
import { IcebreakerModal } from '../../components/IcebreakerModal';
import { GlobalDiscoverFilters, searchGlobalProfiles } from '../../services/discoveryService';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  getPeerRelationshipState,
  getRelationshipSnapshot,
  recordInteraction,
  sendFriendRequest,
  toggleSaveProfile,
  type RelationshipSnapshot,
} from '../../services/matchService';
import { INTEREST_OPTIONS, SUPPORTED_PROFILE_LANGUAGES } from '../../utils/validation';

export const DiscoverPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile, preferences, setMatchCelebration } = useApp();

  const [viewMode, setViewMode] = useState<'grid' | 'cards'>('grid');
  const [showFilters, setShowFilters] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<NearbyCandidate[]>([]);
  const [relationships, setRelationships] = useState<RelationshipSnapshot | null>(null);
  const [actingUid, setActingUid] = useState<string | null>(null);
  const [lastPassed, setLastPassed] = useState<NearbyCandidate | null>(null);
  const [icebreakerTarget, setIcebreakerTarget] = useState<UserProfile | null>(null);
  const [sendingIcebreaker, setSendingIcebreaker] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState('');

  const [filters, setFilters] = useState<GlobalDiscoverFilters>({
    queryText: '',
    gender: preferences?.preferredGender || 'everyone',
    minAge: preferences?.minimumAge || 18,
    maxAge: preferences?.maximumAge || 55,
    country: '',
    city: '',
    language: '',
    interest: '',
    relationshipGoal: '',
    onlineOnly: false,
    verifiedOnly: false,
    sortBy: 'relevance',
  });

  const showToast = useCallback((msg: string) => {
    setFeedbackToast(msg);
    window.setTimeout(() => {
      setFeedbackToast((curr) => (curr === msg ? '' : curr));
    }, 3500);
  }, []);

  const loadProfiles = useCallback(
    async (activeFilters: GlobalDiscoverFilters) => {
      if (!profile) return;
      setLoading(true);
      try {
        const [list, relSnap] = await Promise.all([
          searchGlobalProfiles(profile, preferences, activeFilters),
          getRelationshipSnapshot(profile.uid),
        ]);
        setResults(list);
        setRelationships(relSnap);
      } finally {
        setLoading(false);
      }
    },
    [profile, preferences]
  );

  useEffect(() => {
    if (profile) {
      void loadProfiles(filters);
    }
  }, [profile]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshRelationships = useCallback(async () => {
    if (!profile) return;
    const snap = await getRelationshipSnapshot(profile.uid);
    setRelationships(snap);
  }, [profile]);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    void loadProfiles(filters);
    setShowFilters(false);
  };

  const handleReset = () => {
    const clean: GlobalDiscoverFilters = {
      queryText: '',
      gender: 'everyone',
      minAge: 18,
      maxAge: 65,
      country: '',
      city: '',
      language: '',
      interest: '',
      relationshipGoal: '',
      onlineOnly: false,
      verifiedOnly: false,
      sortBy: 'relevance',
    };
    setSavedOnly(false);
    setFilters(clean);
    void loadProfiles(clean);
  };

  const handleInteract = async (
    item: NearbyCandidate,
    type: 'like' | 'superlike' | 'pass'
  ) => {
    if (!profile) return;
    setActingUid(item.profile.uid);
    try {
      const res = await recordInteraction({
        fromUid: profile.uid,
        fromName: profile.displayName,
        toUid: item.profile.uid,
        type,
      });

      if (type === 'pass') {
        setLastPassed(item);
        setResults((prev) => prev.filter((r) => r.profile.uid !== item.profile.uid));
      } else {
        setRelationships((prev) =>
          prev
            ? {
                ...prev,
                sentLikesByPeer: { ...prev.sentLikesByPeer, [item.profile.uid]: type },
                ...(res.matched && res.matchId
                  ? { matchesByPeer: { ...prev.matchesByPeer, [item.profile.uid]: res.matchId } }
                  : {}),
              }
            : prev
        );
        if (viewMode === 'cards' && !res.matched) {
          setResults((prev) => prev.filter((r) => r.profile.uid !== item.profile.uid));
        }
      }

      if (res.matched && res.matchId) {
        setMatchCelebration({
          matchId: res.matchId,
          peerName: item.profile.displayName,
          peerPhoto: item.profile.mainPhotoUrl,
        });
      }
    } finally {
      setActingUid(null);
    }
  };

  const handleUndoPass = () => {
    if (!lastPassed) return;
    setResults((prev) => {
      if (prev.some((p) => p.profile.uid === lastPassed.profile.uid)) return prev;
      return [lastPassed, ...prev];
    });
    setLastPassed(null);
  };

  const handleFriendRequest = async (target: UserProfile, introMessage?: string) => {
    if (!profile) return;
    setActingUid(target.uid);
    try {
      const res = await sendFriendRequest({
        fromUid: profile.uid,
        fromName: profile.displayName,
        fromPhotoUrl: profile.mainPhotoUrl,
        toUid: target.uid,
        introMessage,
      });
      await refreshRelationships();
      if (res.status === 'matched' && res.matchId) {
        if (introMessage) {
          navigate(`/messages/${res.matchId}`);
        } else {
          setMatchCelebration({
            matchId: res.matchId,
            peerName: target.displayName,
            peerPhoto: target.mainPhotoUrl,
          });
        }
      } else {
        showToast(
          introMessage
            ? t('card.messageRequestSentToast', { name: target.displayName })
            : t('card.friendRequestSentToast', { name: target.displayName })
        );
      }
    } finally {
      setActingUid(null);
    }
  };

  const handleAcceptFriendRequest = async (target: UserProfile) => {
    if (!profile) return;
    setActingUid(target.uid);
    try {
      const res = await acceptFriendRequest({
        currentUid: profile.uid,
        currentName: profile.displayName,
        requesterUid: target.uid,
      });
      await refreshRelationships();
      setMatchCelebration({
        matchId: res.matchId,
        peerName: target.displayName,
        peerPhoto: target.mainPhotoUrl,
      });
    } finally {
      setActingUid(null);
    }
  };

  const handleCancelFriendRequest = async (target: UserProfile) => {
    if (!profile) return;
    setActingUid(target.uid);
    try {
      await cancelFriendRequest(profile.uid, target.uid);
      await refreshRelationships();
      showToast(t('card.requestCanceledToast'));
    } finally {
      setActingUid(null);
    }
  };

  const handleToggleSave = async (target: UserProfile) => {
    if (!profile) return;
    const saved = await toggleSaveProfile(profile.uid, target.uid);
    setRelationships((prev) =>
      prev
        ? {
            ...prev,
            savedUids: { ...prev.savedUids, [target.uid]: saved },
          }
        : prev
    );
    showToast(saved ? t('card.savedToast') : t('card.unsavedToast'));
  };

  const displayedResults = useMemo(() => {
    if (!savedOnly) return results;
    return results.filter((item) => Boolean(relationships?.savedUids[item.profile.uid]));
  }, [results, savedOnly, relationships]);

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('discover.title')}</h1>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filters.sortBy}
              onChange={(e) => {
                const next = {
                  ...filters,
                  sortBy: e.target.value as GlobalDiscoverFilters['sortBy'],
                };
                setFilters(next);
                void loadProfiles(next);
              }}
              aria-label={t('discover.sortLabel')}
              className="px-3 py-2 rounded-xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 text-xs font-medium"
            >
              <option value="relevance">{t('discover.sortRelevance')}</option>
              <option value="active">{t('discover.sortActive')}</option>
              <option value="distance">{t('discover.sortDistance')}</option>
            </select>

            <div className="inline-flex rounded-xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-1">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg text-xs ${
                  viewMode === 'grid'
                    ? 'bg-[#FF5277] text-white'
                    : 'text-slate-600 dark:text-[#A7AFBF]'
                }`}
                aria-label={t('discover.gridView')}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`p-1.5 rounded-lg text-xs ${
                  viewMode === 'cards'
                    ? 'bg-[#FF5277] text-white'
                    : 'text-slate-600 dark:text-[#A7AFBF]'
                }`}
                aria-label={t('discover.cardsView')}
              >
                <Rows3 className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#202737] text-white text-xs font-medium whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t('discover.filters')}</span>
            </button>
          </div>
        </div>

        {/* Quick Search & Shortcut Chips */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadProfiles(filters);
            }}
            className="flex-1 flex items-center gap-2 rounded-2xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 px-3.5 py-2"
          >
            <Search className="w-4 h-4 text-[#A7AFBF] shrink-0" />
            <input
              type="text"
              value={filters.queryText || ''}
              onChange={(e) => setFilters({ ...filters, queryText: e.target.value })}
              placeholder={t('discover.searchPlaceholder')}
              className="flex-1 min-w-0 bg-transparent text-sm focus:outline-none"
            />
            {filters.queryText && (
              <button
                type="button"
                onClick={() => {
                  const next = { ...filters, queryText: '' };
                  setFilters(next);
                  void loadProfiles(next);
                }}
                aria-label={t('common.cancel')}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-[#FF5277] text-white text-xs font-semibold shrink-0"
            >
              {t('common.search')}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = { ...filters, onlineOnly: !filters.onlineOnly };
                setFilters(next);
                void loadProfiles(next);
              }}
              className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                filters.onlineOnly
                  ? 'bg-[#35C98A]/15 border-[#35C98A]/40 text-[#35C98A]'
                  : 'bg-white dark:bg-[#171C28] border-slate-200 dark:border-white/10 text-slate-600 dark:text-[#A7AFBF]'
              }`}
            >
              {t('discover.onlineOnly')}
            </button>
            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                savedOnly
                  ? 'bg-[#FF5277]/15 border-[#FF5277]/40 text-[#FF5277]'
                  : 'bg-white dark:bg-[#171C28] border-slate-200 dark:border-white/10 text-slate-600 dark:text-[#A7AFBF]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{t('discover.savedOnly')}</span>
            </button>
          </div>
        </div>

        {/* Toast / Undo Pass Banner */}
        {(feedbackToast || lastPassed) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#171C28] border border-white/10 px-4 py-3 text-xs text-white">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#35C98A] shrink-0" />
              <span>
                {feedbackToast ||
                  t('discover.passedNotice', { name: lastPassed?.profile.displayName })}
              </span>
            </span>
            {lastPassed && (
              <button
                type="button"
                onClick={handleUndoPass}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('discover.undoPass')}</span>
              </button>
            )}
          </div>
        )}

        {/* Filter Panel */}
        {showFilters && (
          <form
            onSubmit={handleApply}
            className="rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-5 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1 text-slate-600 dark:text-[#A7AFBF]">
                  {t('common.gender')}
                </label>
                <select
                  value={filters.gender}
                  onChange={(e) =>
                    setFilters({ ...filters, gender: e.target.value as PreferredGender })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm"
                >
                  <option value="everyone">{t('common.genders.everyone')}</option>
                  <option value="woman">{t('common.genders.woman')}</option>
                  <option value="man">{t('common.genders.man')}</option>
                  <option value="nonbinary">{t('common.genders.nonbinary')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-slate-600 dark:text-[#A7AFBF]">
                  {t('discover.minAge')} – {t('discover.maxAge')}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={18}
                    max={99}
                    value={filters.minAge}
                    onChange={(e) =>
                      setFilters({ ...filters, minAge: Math.max(18, Number(e.target.value)) })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm tabular-nums"
                  />
                  <input
                    type="number"
                    min={18}
                    max={99}
                    value={filters.maxAge}
                    onChange={(e) =>
                      setFilters({ ...filters, maxAge: Math.max(18, Number(e.target.value)) })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-slate-600 dark:text-[#A7AFBF]">
                  {t('common.country')}
                </label>
                <input
                  type="text"
                  value={filters.country}
                  onChange={(e) => setFilters({ ...filters, country: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-slate-600 dark:text-[#A7AFBF]">
                  {t('common.city')}
                </label>
                <input
                  type="text"
                  value={filters.city}
                  onChange={(e) => setFilters({ ...filters, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-slate-600 dark:text-[#A7AFBF]">
                  {t('common.languages')}
                </label>
                <select
                  value={filters.language}
                  onChange={(e) => setFilters({ ...filters, language: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm"
                >
                  <option value="">{t('common.all')}</option>
                  {SUPPORTED_PROFILE_LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-slate-600 dark:text-[#A7AFBF]">
                  {t('common.interests')}
                </label>
                <select
                  value={filters.interest}
                  onChange={(e) => setFilters({ ...filters, interest: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm"
                >
                  <option value="">{t('common.all')}</option>
                  {INTEREST_OPTIONS.map((i) => (
                    <option key={i} value={i}>
                      {t(`common.interestLabels.${i}`)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-slate-600 dark:text-[#A7AFBF]">
                  {t('common.relationshipGoals')}
                </label>
                <select
                  value={filters.relationshipGoal}
                  onChange={(e) => setFilters({ ...filters, relationshipGoal: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm"
                >
                  <option value="">{t('common.all')}</option>
                  <option value="serious">{t('common.goals.serious')}</option>
                  <option value="casual">{t('common.goals.casual')}</option>
                  <option value="friendship">{t('common.goals.friendship')}</option>
                  <option value="networking">{t('common.goals.networking')}</option>
                </select>
              </div>

              <div className="flex flex-col justify-end gap-2">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={filters.onlineOnly}
                    onChange={(e) => setFilters({ ...filters, onlineOnly: e.target.checked })}
                    className="accent-[#FF5277]"
                  />
                  <span>{t('discover.onlineOnly')}</span>
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={filters.verifiedOnly}
                    onChange={(e) => setFilters({ ...filters, verifiedOnly: e.target.checked })}
                    className="accent-[#35C98A]"
                  />
                  <span>{t('discover.verifiedOnly')}</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#202737] text-xs font-medium"
              >
                {t('discover.resetFilters')}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#FF5277] text-white text-xs font-semibold"
              >
                {t('discover.applyFilters')}
              </button>
            </div>
          </form>
        )}

        {/* Results */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-96 rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : displayedResults.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-10 text-center max-w-lg mx-auto space-y-3">
            <h2 className="font-display text-xl font-bold">{t('discover.emptyTitle')}</h2>
            <p className="text-sm text-slate-600 dark:text-[#A7AFBF]">{t('discover.emptyDesc')}</p>
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 rounded-xl bg-[#FF5277] text-white text-xs font-semibold"
            >
              {t('discover.resetFilters')}
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedResults.map((item) => {
              const rel = getPeerRelationshipState(relationships, item.profile.uid);
              return (
                <ProfileCard
                  key={item.profile.uid}
                  profile={item.profile}
                  compatibility={item.compatibility}
                  relationship={rel}
                  actionDisabled={actingUid === item.profile.uid}
                  onPass={() => handleInteract(item, 'pass')}
                  onSuperLike={() => handleInteract(item, 'superlike')}
                  onLike={() => handleInteract(item, 'like')}
                  onFriendRequest={() => handleFriendRequest(item.profile)}
                  onAcceptFriendRequest={() => handleAcceptFriendRequest(item.profile)}
                  onCancelFriendRequest={() => handleCancelFriendRequest(item.profile)}
                  onSendMessage={() => setIcebreakerTarget(item.profile)}
                  onToggleSave={() => handleToggleSave(item.profile)}
                />
              );
            })}
          </div>
        ) : (
          <div className="max-w-md mx-auto">
            {(() => {
              const current = displayedResults[0];
              const rel = getPeerRelationshipState(relationships, current.profile.uid);
              return (
                <ProfileCard
                  profile={current.profile}
                  compatibility={current.compatibility}
                  relationship={rel}
                  actionDisabled={actingUid === current.profile.uid}
                  onPass={() => handleInteract(current, 'pass')}
                  onSuperLike={() => handleInteract(current, 'superlike')}
                  onLike={() => handleInteract(current, 'like')}
                  onFriendRequest={() => handleFriendRequest(current.profile)}
                  onAcceptFriendRequest={() => handleAcceptFriendRequest(current.profile)}
                  onCancelFriendRequest={() => handleCancelFriendRequest(current.profile)}
                  onSendMessage={() => setIcebreakerTarget(current.profile)}
                  onToggleSave={() => handleToggleSave(current.profile)}
                />
              );
            })()}
          </div>
        )}

        {/* Icebreaker / Quick Message Modal */}
        {icebreakerTarget && (
          <IcebreakerModal
            target={icebreakerTarget}
            isMatched={Boolean(relationships?.matchesByPeer[icebreakerTarget.uid])}
            sending={sendingIcebreaker}
            onClose={() => setIcebreakerTarget(null)}
            onSend={async (msg) => {
              setSendingIcebreaker(true);
              try {
                await handleFriendRequest(icebreakerTarget, msg);
                setIcebreakerTarget(null);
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
