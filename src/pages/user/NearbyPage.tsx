import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  LayoutGrid,
  MapPin,
  Pause,
  Radar,
  RefreshCw,
  RotateCcw,
  Shield,
  User,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { NearbyCandidate, UserProfile } from '../../types/nearme';
import { useApp } from '../../contexts/AppContext';
import { AppShell } from '../../components/AppShell';
import { ProfileCard } from '../../components/ProfileCard';
import { StoriesStrip } from '../../components/StoriesStrip';
import { IcebreakerModal } from '../../components/IcebreakerModal';
import {
  disableNearbyLocation,
  searchNearbyProfiles,
  updateNearbyLocation,
} from '../../services/discoveryService';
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
import {
  deterministicRadarPosition,
  formatApproxDistance,
  getNextRadiusSuggestions,
  RADIUS_OPTIONS_KM,
} from '../../utils/geo';
import compassEmptyImg from '../../assets/images/nearme_compass_empty_1795103946118.jpg';

export const NearbyPage: React.FC<{ initialMode?: 'cards' | 'radar' }> = ({
  initialMode = 'cards',
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile, preferences, setMatchCelebration, refreshUserData } = useApp();

  const [mode, setMode] = useState<'cards' | 'radar'>(initialMode);
  const [radiusKm, setRadiusKm] = useState<number>(preferences?.searchRadiusKm || 10);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [nearbyEnabled, setNearbyEnabled] = useState<boolean>(Boolean(preferences?.nearbyEnabled));
  const [permissionError, setPermissionError] = useState('');
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<NearbyCandidate[]>([]);
  const [relationships, setRelationships] = useState<RelationshipSnapshot | null>(null);
  const [selectedRadarCandidate, setSelectedRadarCandidate] = useState<NearbyCandidate | null>(null);
  const [actingUid, setActingUid] = useState<string | null>(null);
  const [lastPassed, setLastPassed] = useState<NearbyCandidate | null>(null);
  const [icebreakerTarget, setIcebreakerTarget] = useState<UserProfile | null>(null);
  const [sendingIcebreaker, setSendingIcebreaker] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState('');
  const [errorToast, setErrorToast] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (preferences) {
      setRadiusKm(preferences.searchRadiusKm || 10);
      setNearbyEnabled(Boolean(preferences.nearbyEnabled));
    }
  }, [preferences]);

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

  const refreshRelationships = useCallback(async () => {
    if (!profile) return;
    const snap = await getRelationshipSnapshot(profile.uid);
    setRelationships(snap);
  }, [profile]);

  const runNearbySearch = useCallback(
    async (centerLat: number, centerLng: number, targetRadius: number) => {
      if (!profile) return;
      setLoading(true);
      try {
        const [res, relSnap] = await Promise.all([
          searchNearbyProfiles({
            viewerProfile: profile,
            viewerPrefs: preferences,
            centerLat,
            centerLng,
            radiusKm: targetRadius,
          }),
          getRelationshipSnapshot(profile.uid),
        ]);
        setCandidates(res);
        setRelationships(relSnap);
      } catch {
        showError();
      } finally {
        setLoading(false);
      }
    },
    [profile, preferences, showError]
  );

  const requestAndEnableNearby = useCallback(
    async (targetRadius: number = radiusKm) => {
      if (!profile) return;
      if (!('geolocation' in navigator)) {
        setPermissionError(t('nearby.permissionDenied'));
        return;
      }
      setPermissionError('');
      setLoading(true);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          setCoords({ lat: latitude, lng: longitude });
          setNearbyEnabled(true);
          try {
            await updateNearbyLocation(profile.uid, latitude, longitude, targetRadius);
            await refreshUserData();
            await runNearbySearch(latitude, longitude, targetRadius);
          } catch {
            setLoading(false);
          }
        },
        () => {
          setPermissionError(t('nearby.permissionDenied'));
          setLoading(false);
        },
        { enableHighAccuracy: false, timeout: 10000 }
      );
    },
    [profile, radiusKm, refreshUserData, runNearbySearch, t]
  );

  useEffect(() => {
    if (nearbyEnabled && profile && !coords && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setCoords(next);
          void runNearbySearch(next.lat, next.lng, radiusKm);
        },
        () => {
          setPermissionError(t('nearby.permissionDenied'));
        },
        { enableHighAccuracy: false, timeout: 8000 }
      );
    }
  }, [nearbyEnabled, profile, coords, radiusKm, runNearbySearch, t]);

  const handlePauseNearby = async () => {
    if (!profile) return;
    try {
      await disableNearbyLocation(profile.uid);
      setNearbyEnabled(false);
      setCandidates([]);
      await refreshUserData();
    } catch {
      showError();
    }
  };

  const handleRadiusChange = async (newRadius: number) => {
    setRadiusKm(newRadius);
    if (profile && coords && nearbyEnabled) {
      try {
        await updateNearbyLocation(profile.uid, coords.lat, coords.lng, newRadius);
        await runNearbySearch(coords.lat, coords.lng, newRadius);
      } catch {
        showError();
      }
    }
  };

  const handleAction = async (
    candidate: NearbyCandidate,
    type: 'like' | 'superlike' | 'pass'
  ) => {
    if (!profile) return;
    setActingUid(candidate.profile.uid);
    try {
      const res = await recordInteraction({
        fromUid: profile.uid,
        fromName: profile.displayName,
        toUid: candidate.profile.uid,
        type,
      });

      if (type === 'pass') {
        setLastPassed(candidate);
        setCandidates((prev) => prev.filter((c) => c.profile.uid !== candidate.profile.uid));
        if (selectedRadarCandidate?.profile.uid === candidate.profile.uid) {
          setSelectedRadarCandidate(null);
        }
      } else {
        setRelationships((prev) =>
          prev
            ? {
                ...prev,
                sentLikesByPeer: { ...prev.sentLikesByPeer, [candidate.profile.uid]: type },
                ...(res.matched && res.matchId
                  ? { matchesByPeer: { ...prev.matchesByPeer, [candidate.profile.uid]: res.matchId } }
                  : {}),
              }
            : prev
        );
      }

      if (res.matched && res.matchId) {
        setMatchCelebration({
          matchId: res.matchId,
          peerName: candidate.profile.displayName,
          peerPhoto: candidate.profile.mainPhotoUrl,
        });
      } else if (type === 'like') {
        showToast(t('card.likeSentToast', { name: candidate.profile.displayName }));
      } else if (type === 'superlike') {
        showToast(t('card.superlikeSentToast', { name: candidate.profile.displayName }));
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
    setCandidates((prev) =>
      prev.some((c) => c.profile.uid === restored.profile.uid) ? prev : [restored, ...prev]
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

  const expansionSuggestions = getNextRadiusSuggestions(radiusKm);

  return (
    <AppShell>
      <div className="nm-fade-up max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              {t('nearby.title')}
            </h1>
            {nearbyEnabled && coords && (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {t('nearby.resultsCount', { count: candidates.length, radius: radiusKm })}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5">
              <button
                type="button"
                onClick={() => setMode('cards')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'cards'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{t('nearby.cardsMode')}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('radar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === 'radar'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <Radar className="w-3.5 h-3.5" />
                <span>{t('nearby.radarMode')}</span>
              </button>
            </div>

            {nearbyEnabled ? (
              <>
                <button
                  type="button"
                  onClick={() => coords && runNearbySearch(coords.lat, coords.lng, radiusKm)}
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  aria-label="Refresh"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handlePauseNearby}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium whitespace-nowrap hover:bg-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>{t('nearby.disableBtn')}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => requestAndEnableNearby(radiusKm)}
                className="nm-btn-glow inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF305C] text-white text-xs font-semibold hover:bg-[#e11d48] whitespace-nowrap"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{t('nearby.enableBtn')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Stories Strip */}
        {nearbyEnabled && candidates.length > 0 && (
          <StoriesStrip items={candidates} showDistance />
        )}

        {/* Compact Radius Strip */}
        <div className="border-y border-zinc-200 dark:border-zinc-800/80 py-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {t('nearby.radiusLabel')}:{' '}
              <strong className="text-zinc-950 dark:text-white tabular-nums">{radiusKm} km</strong>
            </span>
            <div className="flex flex-wrap gap-1">
              {RADIUS_OPTIONS_KM.map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => handleRadiusChange(km)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                    radiusKm === km
                      ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
                      : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                  }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>
          <input
            type="range"
            min={1}
            max={50}
            value={radiusKm}
            onChange={(e) => handleRadiusChange(Number(e.target.value))}
            aria-label={t('nearby.radiusLabel')}
            className="w-full accent-[#FF305C]"
          />
        </div>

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

        {permissionError && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-700 dark:text-amber-400 flex flex-wrap items-center justify-between gap-3"
          >
            <span>{permissionError}</span>
            <Link to="/discover" className="font-semibold underline">
              {t('nav.discover')}
            </Link>
          </div>
        )}

        {/* Opt-in Prompt when Paused */}
        {!nearbyEnabled ? (
          <div className="nm-card-hover rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-950/70 backdrop-blur-sm p-6 sm:p-10 text-center max-w-lg mx-auto space-y-5">
            <img
              src={compassEmptyImg}
              alt="Nearby Compass"
              className="w-48 sm:w-56 h-36 sm:h-40 object-cover rounded-2xl mx-auto shadow-lg"
            />
            <div className="space-y-2">
              <h2 className="font-display text-xl font-bold">{t('nearby.enablePromptTitle')}</h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {t('nearby.enablePromptDesc')}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => requestAndEnableNearby(radiusKm)}
                className="nm-btn-glow px-6 py-3 rounded-xl bg-[#FF305C] text-white text-sm font-semibold hover:bg-[#e11d48]"
              >
                {t('nearby.enableBtn')}
              </button>
              <Link
                to="/discover"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-zinc-300 dark:border-zinc-800 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                <Compass className="w-4 h-4" />
                <span>{t('nav.discover')}</span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            {!loading && candidates.length < 3 && expansionSuggestions.length > 0 && (
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                  {t('nearby.expandPrompt')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {expansionSuggestions.map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => handleRadiusChange(km)}
                      className="px-3 py-1.5 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold tabular-nums whitespace-nowrap"
                    >
                      {t('nearby.expandBtn', { km })}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!loading && candidates.length === 0 ? (
              <div className="rounded-3xl border border-zinc-200 dark:border-zinc-800 p-8 text-center max-w-lg mx-auto space-y-4">
                <img
                  src={compassEmptyImg}
                  alt="Empty Nearby Radar"
                  className="w-52 h-36 object-cover rounded-2xl mx-auto"
                />
                <h2 className="font-display text-xl font-bold">{t('nearby.emptyTitle')}</h2>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{t('nearby.emptyDesc')}</p>
                <Link
                  to="/discover"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF305C] text-white text-xs font-semibold hover:bg-[#e11d48]"
                >
                  <Compass className="w-4 h-4" />
                  <span>{t('nav.discover')}</span>
                </Link>
              </div>
            ) : mode === 'cards' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {candidates.map((item) => (
                  <ProfileCard
                    key={item.profile.uid}
                    profile={item.profile}
                    distanceKm={item.distanceKm}
                    compatibility={item.compatibility}
                    relationship={getPeerRelationshipState(relationships, item.profile.uid)}
                    actionDisabled={actingUid === item.profile.uid}
                    onPass={() => handleAction(item, 'pass')}
                    onSuperLike={() => handleAction(item, 'superlike')}
                    onLike={() => handleAction(item, 'like')}
                    onFriendRequest={() => handleFriendRequest(item.profile)}
                    onAcceptFriendRequest={() => handleAcceptFriendRequest(item.profile)}
                    onCancelFriendRequest={() => handleCancelFriendRequest(item.profile)}
                    onSendMessage={() => setIcebreakerTarget(item.profile)}
                    onToggleSave={() => handleToggleSave(item.profile)}
                  />
                ))}
              </div>
            ) : (
              /* Obsidian Radar Visualization Mode */
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                <div className="lg:col-span-2 rounded-3xl bg-zinc-950 border border-zinc-800 p-6 flex flex-col items-center space-y-4">
                  <div className="relative w-full max-w-[420px] aspect-square rounded-full border border-white/10 bg-black overflow-hidden">
                    <div className="absolute inset-[15%] rounded-full border border-white/10 pointer-events-none" />
                    <div className="absolute inset-[32%] rounded-full border border-white/10 pointer-events-none" />
                    <div className="absolute inset-[48%] rounded-full border border-white/15 pointer-events-none" />

                    <div
                      className="absolute inset-0 rounded-full animate-radar-sweep pointer-events-none"
                      style={{
                        background:
                          'conic-gradient(from 0deg, rgba(255,48,92,0.24) 0deg, rgba(255,48,92,0.02) 55deg, transparent 85deg)',
                      }}
                    />

                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full p-[2px] nm-story-ring z-10">
                      <div className="w-full h-full rounded-full overflow-hidden bg-zinc-900 flex items-center justify-center">
                        {profile?.mainPhotoUrl ? (
                          <img
                            src={profile.mainPhotoUrl}
                            alt={profile.displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-5 h-5 text-white" />
                        )}
                      </div>
                    </div>

                    {candidates.map((cand) => {
                      const pos = deterministicRadarPosition(
                        cand.profile.uid,
                        cand.distanceKm,
                        radiusKm
                      );
                      const isSelected = selectedRadarCandidate?.profile.uid === cand.profile.uid;
                      return (
                        <button
                          key={cand.profile.uid}
                          type="button"
                          onClick={() => setSelectedRadarCandidate(cand)}
                          style={{ left: `${pos.xPercent}%`, top: `${pos.yPercent}%` }}
                          className={`absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full overflow-hidden border-2 transition-transform hover:scale-110 z-20 ${
                            isSelected ? 'border-[#FF305C] scale-110' : 'border-white/70'
                          }`}
                          aria-label={`${cand.profile.displayName} ${formatApproxDistance(cand.distanceKm)}`}
                        >
                          {cand.profile.mainPhotoUrl ? (
                            <img
                              src={cand.profile.mainPhotoUrl}
                              alt={cand.profile.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-zinc-800 flex items-center justify-center">
                              <User className="w-4 h-4 text-white" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[11px] text-zinc-400 flex items-center gap-1.5 text-center">
                    <Shield className="w-3.5 h-3.5 text-[#FF305C] shrink-0" />
                    <span>{t('nearby.radarDisclaimer')}</span>
                  </p>
                </div>

                <div>
                  {selectedRadarCandidate ? (
                    <ProfileCard
                      profile={selectedRadarCandidate.profile}
                      distanceKm={selectedRadarCandidate.distanceKm}
                      compatibility={selectedRadarCandidate.compatibility}
                      relationship={getPeerRelationshipState(
                        relationships,
                        selectedRadarCandidate.profile.uid
                      )}
                      actionDisabled={actingUid === selectedRadarCandidate.profile.uid}
                      onPass={() => handleAction(selectedRadarCandidate, 'pass')}
                      onSuperLike={() => handleAction(selectedRadarCandidate, 'superlike')}
                      onLike={() => handleAction(selectedRadarCandidate, 'like')}
                      onFriendRequest={() => handleFriendRequest(selectedRadarCandidate.profile)}
                      onAcceptFriendRequest={() =>
                        handleAcceptFriendRequest(selectedRadarCandidate.profile)
                      }
                      onCancelFriendRequest={() =>
                        handleCancelFriendRequest(selectedRadarCandidate.profile)
                      }
                      onSendMessage={() => setIcebreakerTarget(selectedRadarCandidate.profile)}
                      onToggleSave={() => handleToggleSave(selectedRadarCandidate.profile)}
                    />
                  ) : (
                    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      {candidates.length > 0 ? t('nearby.viewProfile') : t('nearby.emptyTitle')}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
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
