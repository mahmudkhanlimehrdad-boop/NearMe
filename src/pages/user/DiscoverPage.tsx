import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BadgeCheck,
  Bookmark,
  CheckCircle2,
  LayoutGrid,
  RotateCcw,
  Rows3,
  Search,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { NearbyCandidate, PreferredGender, UserProfile } from '../../types/nearme';
import { useApp } from '../../contexts/AppContext';
import { AppShell } from '../../components/AppShell';
import { ProfileCard } from '../../components/ProfileCard';
import { StoriesStrip } from '../../components/StoriesStrip';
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
  undoLike,
  type RelationshipSnapshot,
} from '../../services/matchService';
import { INTEREST_OPTIONS, SUPPORTED_PROFILE_LANGUAGES } from '../../utils/validation';

export const DiscoverPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile, preferences, setMatchCelebration } = useApp();

  const [viewMode, setViewMode] = useState<'grid' | 'feed'>('grid');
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
  const [errorToast, setErrorToast] = useState('');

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
    setErrorToast('');
    setFeedbackToast(msg);
    window.setTimeout(() => {
      setFeedbackToast((curr) => (curr === msg ? '' : curr));
    }, 3500);
  }, []);

  const showError = useCallback(
    (msg?: string) => {
      const resolved = msg || t('errors.actionFailed');
      setFeedbackToast('');
      setErrorToast(resolved);
      window.setTimeout(() => {
        setErrorToast((curr) => (curr === resolved ? '' : curr));
      }, 4500);
    },
    [t]
  );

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
      } catch {
        showError();
      } finally {
        setLoading(false);
      }
    },
    [profile, preferences, showError]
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
      }

      if (res.matched && res.matchId) {
        setMatchCelebration({
          matchId: res.matchId,
          peerName: item.profile.displayName,
          peerPhoto: item.profile.mainPhotoUrl,
        });
      } else if (type === 'like') {
        showToast(t('card.likeSentToast', { name: item.profile.displayName }));
      } else if (type === 'superlike') {
        showToast(t('card.superlikeSentToast', { name: item.profile.displayName }));
      }
    } catch {
      showError();
    } finally {
      setActingUid(null);
    }
  };

  const handleUndoPass = () => {
    if (!lastPassed || !profile) return;
    const restored = lastPassed;
    setResults((prev) =>
      prev.some((p) => p.profile.uid === restored.profile.uid) ? prev : [restored, ...prev]
    );
    setLastPassed(null);
    void undoLike(profile.uid, restored.profile.uid).catch(() => {});
  };

  const handleFriendRequest = async (
    target: UserProfile,
    introMessage?: string
  ): Promise<boolean> => {
    if (!profile) return false;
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
      return true;
    } catch {
      showError(introMessage ? t('errors.messageFailed') : t('errors.actionFailed'));
      return false;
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
    } catch {
      showError();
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
    } catch {
      showError();
    } finally {
      setActingUid(null);
    }
  };

  const handleToggleSave = async (target: UserProfile) => {
    if (!profile) return;
    try {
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
    } catch {
      showError();
    }
  };

  const displayedResults = useMemo(() => {
    if (!savedOnly) return results;
    return results.filter((item) => Boolean(relationships?.savedUids[item.profile.uid]));
  }, [results, savedOnly, relationships]);

  return (
    <AppShell>
      <div className="nm-fade-up max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        {/* Explore Header & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-extrabold tracking-tight">
            {t('discover.title')}
          </h1>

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
              className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-900 dark:text-white"
            >
              <option value="relevance">{t('discover.sortRelevance')}</option>
              <option value="active">{t('discover.sortActive')}</option>
              <option value="distance">{t('discover.sortDistance')}</option>
            </select>

            <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
                aria-label={t('discover.gridView')}
                title={t('discover.gridView')}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('feed')}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'feed'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
                aria-label={t('discover.cardsView')}
                title={t('discover.cardsView')}
              >
                <Rows3 className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                showFilters
                  ? 'bg-[#FF305C] text-white'
                  : 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t('discover.filters')}</span>
            </button>
          </div>
        </div>

        {/* Instagram-Style Stories Strip */}
        {!loading && displayedResults.length > 0 && <StoriesStrip items={displayedResults} />}

        {/* Search & Quick Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadProfiles(filters);
            }}
            className="flex-1 flex items-center gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-transparent focus-within:border-zinc-300 dark:focus-within:border-zinc-700 px-3.5 py-2 transition-colors"
          >
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={filters.queryText || ''}
              onChange={(e) => setFilters({ ...filters, queryText: e.target.value })}
              placeholder={t('discover.searchPlaceholder')}
              className="flex-1 min-w-0 bg-transparent text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none"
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
                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="px-3 py-1 rounded-lg bg-[#FF305C] text-white text-xs font-semibold shrink-0 hover:bg-[#e11d48] transition-colors"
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
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
              }`}
            >
              {t('discover.onlineOnly')}
            </button>
            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                savedOnly
                  ? 'bg-[#FF305C]/10 border-[#FF305C]/30 text-[#FF305C]'
                  : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{t('discover.savedOnly')}</span>
            </button>
          </div>
        </div>

        {/* Toast / Undo Banner */}
        {(errorToast || feedbackToast || lastPassed) && (
          <div className="fixed bottom-20 md:bottom-6 inset-x-4 z-40 max-w-md mx-auto pointer-events-none">
            <div
              role={errorToast ? 'alert' : 'status'}
              className={`pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs text-white shadow-2xl border backdrop-blur-md ${
                errorToast
                  ? 'bg-rose-950/95 border-rose-500/40'
                  : 'bg-zinc-900/95 border-white/10'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {errorToast ? (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <span className="break-words">
                  {errorToast ||
                    feedbackToast ||
                    t('discover.passedNotice', { name: lastPassed?.profile.displayName })}
                </span>
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {!errorToast && lastPassed && (
                  <button
                    type="button"
                    onClick={handleUndoPass}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t('discover.undoPass')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setErrorToast('');
                    setFeedbackToast('');
                    setLastPassed(null);
                  }}
                  aria-label={t('common.close')}
                  className="p-1 rounded-lg text-white/70 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Filter Panel */}
        {showFilters && (
          <form
            onSubmit={handleApply}
            className="nm-modal-in rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1 text-zinc-500 dark:text-zinc-400">
                  {t('common.gender')}
                </label>
                <select
                  value={filters.gender}
                  onChange={(e) =>
                    setFilters({ ...filters, gender: e.target.value as PreferredGender })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
                >
                  <option value="everyone">{t('common.genders.everyone')}</option>
                  <option value="woman">{t('common.genders.woman')}</option>
                  <option value="man">{t('common.genders.man')}</option>
                  <option value="nonbinary">{t('common.genders.nonbinary')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-zinc-500 dark:text-zinc-400">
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
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
                  />
                  <input
                    type="number"
                    min={18}
                    max={99}
                    value={filters.maxAge}
                    onChange={(e) =>
                      setFilters({ ...filters, maxAge: Math.max(18, Number(e.target.value)) })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-zinc-500 dark:text-zinc-400">
                  {t('common.country')}
                </label>
                <input
                  type="text"
                  value={filters.country}
                  onChange={(e) => setFilters({ ...filters, country: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-zinc-500 dark:text-zinc-400">
                  {t('common.city')}
                </label>
                <input
                  type="text"
                  value={filters.city}
                  onChange={(e) => setFilters({ ...filters, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-zinc-500 dark:text-zinc-400">
                  {t('common.languages')}
                </label>
                <select
                  value={filters.language}
                  onChange={(e) => setFilters({ ...filters, language: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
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
                <label className="block text-xs font-medium mb-1 text-zinc-500 dark:text-zinc-400">
                  {t('common.interests')}
                </label>
                <select
                  value={filters.interest}
                  onChange={(e) => setFilters({ ...filters, interest: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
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
                <label className="block text-xs font-medium mb-1 text-zinc-500 dark:text-zinc-400">
                  {t('common.relationshipGoals')}
                </label>
                <select
                  value={filters.relationshipGoal}
                  onChange={(e) => setFilters({ ...filters, relationshipGoal: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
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
                    className="accent-[#FF305C]"
                  />
                  <span>{t('discover.onlineOnly')}</span>
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={filters.verifiedOnly}
                    onChange={(e) => setFilters({ ...filters, verifiedOnly: e.target.checked })}
                    className="accent-[#3897F0]"
                  />
                  <span>{t('discover.verifiedOnly')}</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-xs font-medium"
              >
                {t('discover.resetFilters')}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#FF305C] text-white text-xs font-semibold hover:bg-[#e11d48]"
              >
                {t('discover.applyFilters')}
              </button>
            </div>
          </form>
        )}

        {/* Explore Results */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="aspect-square rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse"
              />
            ))}
          </div>
        ) : displayedResults.length === 0 ? (
          <div className="rounded-3xl border border-zinc-200 dark:border-zinc-800 p-8 sm:p-10 text-center max-w-md mx-auto space-y-3">
            <h2 className="font-display text-xl font-bold">{t('discover.emptyTitle')}</h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">{t('discover.emptyDesc')}</p>
            <button
              type="button"
              onClick={handleReset}
              className="nm-btn-glow px-5 py-2.5 rounded-xl bg-[#FF305C] text-white text-xs font-semibold hover:bg-[#e11d48]"
            >
              {t('discover.resetFilters')}
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          /* Instagram Explore Responsive Photo Mosaic */
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
            {displayedResults.map((item) => {
              const { profile: p } = item;
              const hasPhoto = Boolean(p.mainPhotoUrl) && p.mainPhotoVisibility !== 'private';
              return (
                <Link
                  key={p.uid}
                  to={`/profile/${p.uid}`}
                  data-testid={`explore-tile-${p.uid}`}
                  className="group relative aspect-square overflow-hidden bg-zinc-100 dark:bg-zinc-900 rounded-lg block transition-shadow duration-200 hover:shadow-[0_12px_28px_-12px_rgba(255,48,92,0.35)]"
                >
                  {hasPhoto ? (
                    <img
                      src={p.mainPhotoUrl}
                      alt={p.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <User className="w-8 h-8 text-zinc-400" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-end p-2 sm:p-3 text-white">
                    <p className="text-[11px] sm:text-xs font-bold flex items-center gap-1 truncate">
                      <span className="truncate">
                        {p.displayName}, <span className="tabular-nums">{p.age}</span>
                      </span>
                      {p.verificationStatus === 'verified' && (
                        <BadgeCheck className="w-3.5 h-3.5 text-[#3897F0] shrink-0" />
                      )}
                    </p>
                    <p className="hidden sm:block text-[11px] text-white/80 truncate tabular-nums">
                      {p.city || p.country}
                      {item.compatibility ? ` · ${item.compatibility.score}%` : ''}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          /* Single-Column Instagram Post Feed */
          <div className="max-w-[520px] mx-auto space-y-6">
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
        )}

        {icebreakerTarget && (
          <IcebreakerModal
            target={icebreakerTarget}
            isMatched={Boolean(relationships?.matchesByPeer[icebreakerTarget.uid])}
            sending={sendingIcebreaker}
            onClose={() => setIcebreakerTarget(null)}
            onSend={async (msg) => {
              setSendingIcebreaker(true);
              try {
                const ok = await handleFriendRequest(icebreakerTarget, msg);
                if (!ok) throw new Error('send_failed');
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
