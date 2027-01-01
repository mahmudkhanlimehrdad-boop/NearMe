import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Camera,
  ChevronRight,
  Crown,
  Edit3,
  Globe,
  LogOut,
  MapPin,
  Settings,
  Share2,
  Shield,
  Sliders,
  User,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../contexts/AppContext';
import { AppShell } from '../../components/AppShell';
import { getUserPhotos, requestSelfieVerification } from '../../services/profileService';
import { calculateProfileCompletion } from '../../utils/validation';

export const ProfileHubPage: React.FC = () => {
  const { t } = useTranslation();
  const { firebaseUser, account, profile, logout, refreshUserData } = useApp();
  const [photoCount, setPhotoCount] = useState(0);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (!firebaseUser) return;
    void getUserPhotos(firebaseUser.uid, firebaseUser.uid)
      .then((list) => setPhotoCount(list.length))
      .catch(() => {});
  }, [firebaseUser]);

  const completion = calculateProfileCompletion(profile, photoCount);

  const handleRequestVerification = async () => {
    if (!firebaseUser) return;
    setVerifying(true);
    try {
      await requestSelfieVerification(firebaseUser.uid);
      await refreshUserData();
    } finally {
      setVerifying(false);
    }
  };

  const links = [
    { to: '/profile/edit', label: t('profile.editProfile'), icon: Edit3 },
    { to: '/profile/photos', label: t('profile.photoGallery'), icon: Camera },
    { to: '/profile/contacts', label: t('profile.myContacts'), icon: Share2 },
    { to: '/profile/privacy', label: t('profile.contactPrivacy'), icon: Shield },
    { to: '/profile/location', label: t('profile.locationSettings'), icon: MapPin },
    { to: '/profile/preferences', label: t('profile.datingPreferences'), icon: Sliders },
    { to: '/profile/language', label: t('profile.languageSettings'), icon: Globe },
    { to: '/profile/settings', label: t('profile.accountSettings'), icon: Settings },
    { to: '/subscription', label: t('profile.subscriptionBilling'), icon: Crown },
  ];

  const tierLabel = account?.membershipTier === 'vip' ? 'VIP' : t('subscription.freeName');

  return (
    <AppShell>
      <div className="nm-fade-up max-w-[960px] mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        {/* Instagram-style Profile Header */}
        <header className="flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-10 lg:gap-12">
          <div className="flex items-center gap-4 sm:gap-5 sm:block shrink-0">
            <div className="nm-story-ring p-[3px] rounded-full w-20 h-20 sm:w-32 sm:h-32 lg:w-36 lg:h-36 shrink-0 shadow-[0_12px_32px_-12px_rgba(255,48,92,0.45)] transition-transform duration-300 hover:scale-[1.03]">
              <div className="w-full h-full rounded-full bg-white dark:bg-black p-[3px]">
                <div className="w-full h-full rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center">
                  {profile?.mainPhotoUrl ? (
                    <img
                      src={profile.mainPhotoUrl}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-9 h-9 sm:w-12 sm:h-12 lg:w-14 lg:h-14 text-zinc-400 dark:text-zinc-600" />
                  )}
                </div>
              </div>
            </div>

            {/* Mobile Stats next to avatar */}
            <div className="flex-1 min-w-0 grid grid-cols-3 gap-1.5 text-center sm:hidden">
              <div className="min-w-0">
                <p className="font-bold text-base text-zinc-900 dark:text-white tabular-nums">
                  {photoCount}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {t('profile.photoGallery')}
                </p>
              </div>
              <div className="min-w-0">
                <p className="font-bold text-base text-zinc-900 dark:text-white tabular-nums">
                  {completion}%
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {t('profile.completion')}
                </p>
              </div>
              <div className="min-w-0">
                <p className="font-bold text-base text-zinc-900 dark:text-white truncate">
                  {tierLabel}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {t('profile.subscriptionBilling')}
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-4">
            {/* Name & Actions Row */}
            <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white truncate">
                  {profile?.displayName || t('profile.myProfile')}
                </h1>
                {profile?.verificationStatus === 'verified' && (
                  <BadgeCheck className="w-5 h-5 text-[#3897F0] shrink-0" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  to="/profile/edit"
                  className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-800 text-zinc-900 dark:text-white text-xs sm:text-[13px] font-semibold transition-all active:scale-[0.97]"
                >
                  {t('profile.editProfile')}
                </Link>
                {firebaseUser && (
                  <Link
                    to={`/profile/${firebaseUser.uid}`}
                    className="px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-800 text-zinc-900 dark:text-white text-xs sm:text-[13px] font-semibold transition-all active:scale-[0.97]"
                  >
                    {t('nearby.viewProfile')}
                  </Link>
                )}
              </div>
            </div>

            {/* Desktop Unboxed Stats Row */}
            <div className="hidden sm:flex flex-wrap items-center gap-x-7 gap-y-2 text-sm">
              <div className="flex items-baseline gap-1.5">
                <span className="font-bold text-zinc-900 dark:text-white tabular-nums">
                  {photoCount}
                </span>
                <span className="text-zinc-500 dark:text-zinc-400">{t('profile.photoGallery')}</span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-bold text-zinc-900 dark:text-white tabular-nums">
                  {completion}%
                </span>
                <span className="text-zinc-500 dark:text-zinc-400">{t('profile.completion')}</span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-bold text-zinc-900 dark:text-white">{tierLabel}</span>
              </div>
            </div>

            {/* Bio / Location / Completion */}
            <div className="space-y-2.5 max-w-md">
              {(profile?.city || profile?.country) && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#FF305C] shrink-0" />
                  <span className="truncate">
                    {[profile?.city, profile?.country].filter(Boolean).join(' · ')}
                  </span>
                </p>
              )}

              <div className="space-y-2 pt-0.5">
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2 rounded-full bg-zinc-200/80 dark:bg-zinc-900 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF305C] via-rose-500 to-fuchsia-500 nm-progress-shimmer transition-all duration-500"
                      style={{ width: `${completion}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 tabular-nums shrink-0">
                    {completion}%
                  </span>
                </div>
                {account?.selfieVerificationStatus === 'none' && (
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={handleRequestVerification}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3897F0] hover:underline disabled:opacity-50 pt-0.5"
                  >
                    <BadgeCheck className="w-4 h-4 shrink-0" />
                    <span>{t('profile.requestSelfieVerify')}</span>
                  </button>
                )}
                {account?.selfieVerificationStatus === 'pending' && (
                  <p className="text-xs font-medium text-amber-500 pt-0.5">
                    {t('profile.pendingVerification')}
                  </p>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Responsive Highlight-style Quick Action Grid (zero clipping on all viewports) */}
        <section
          aria-label={t('profile.myProfile')}
          className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-9 gap-x-2 gap-y-4 sm:gap-3 pt-1"
        >
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex flex-col items-center gap-2 min-w-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF305C] rounded-2xl p-1"
              >
                <div className="w-14 h-14 xl:w-16 xl:h-16 rounded-full border border-zinc-200 dark:border-zinc-800 p-1 group-hover:border-[#FF305C] group-hover:shadow-[0_8px_20px_-8px_rgba(255,48,92,0.5)] transition-all duration-200 group-hover:-translate-y-0.5 group-active:scale-95">
                  <div className="w-full h-full rounded-full bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center text-zinc-700 dark:text-zinc-200 group-hover:text-[#FF305C] transition-colors">
                    <Icon className="w-5 h-5 transition-transform duration-200 group-hover:scale-110" />
                  </div>
                </div>
                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-950 dark:group-hover:text-white text-center leading-tight line-clamp-2 max-w-full transition-colors">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </section>

        {/* Clean Hairline Account Menu */}
        <nav className="rounded-2xl border border-zinc-200 dark:border-zinc-800/90 bg-white/70 dark:bg-zinc-950/70 backdrop-blur-sm divide-y divide-zinc-200 dark:divide-zinc-800/80 overflow-hidden">
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="group py-3.5 px-4 flex items-center justify-between gap-3 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-900/70 transition-all duration-150"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Icon className="w-5 h-5 text-zinc-500 dark:text-zinc-400 group-hover:text-[#FF305C] transition-colors shrink-0" />
                  <span className="text-sm font-medium truncate">{item.label}</span>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-400 dark:text-zinc-600 group-hover:text-zinc-900 dark:group-hover:text-white group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 transition-all shrink-0 rtl:rotate-180" />
              </Link>
            );
          })}
        </nav>

        {/* Sign Out */}
        <button
          type="button"
          onClick={logout}
          className="w-full py-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-[#FF305C] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-[#FF305C]/40 transition-all active:scale-[0.99]"
        >
          <LogOut className="w-4 h-4" />
          <span>{t('auth.logout')}</span>
        </button>
      </div>
    </AppShell>
  );
};
