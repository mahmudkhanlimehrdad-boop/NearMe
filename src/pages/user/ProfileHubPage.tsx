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
      <div className="max-w-[935px] mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        {/* Instagram-style Profile Header */}
        <header className="flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-12">
          <div className="flex items-center gap-5 sm:block shrink-0">
            <div className="nm-story-ring p-[3px] rounded-full w-24 h-24 sm:w-36 sm:h-36 shrink-0">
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
                    <User className="w-10 h-10 sm:w-14 sm:h-14 text-zinc-400 dark:text-zinc-600" />
                  )}
                </div>
              </div>
            </div>

            {/* Mobile Stats next to avatar */}
            <div className="flex-1 grid grid-cols-3 gap-2 text-center sm:hidden">
              <div>
                <p className="font-semibold text-base text-zinc-900 dark:text-white tabular-nums">
                  {photoCount}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {t('profile.photoGallery')}
                </p>
              </div>
              <div>
                <p className="font-semibold text-base text-zinc-900 dark:text-white tabular-nums">
                  {completion}%
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {t('profile.completion')}
                </p>
              </div>
              <div>
                <p className="font-semibold text-base text-zinc-900 dark:text-white truncate">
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
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white truncate">
                  {profile?.displayName || t('profile.myProfile')}
                </h1>
                {profile?.verificationStatus === 'verified' && (
                  <BadgeCheck className="w-5 h-5 text-[#3897F0] shrink-0" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/profile/edit"
                  className="px-4 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-900 dark:text-white text-xs sm:text-[13px] font-semibold transition-colors"
                >
                  {t('profile.editProfile')}
                </Link>
                {firebaseUser && (
                  <Link
                    to={`/profile/${firebaseUser.uid}`}
                    className="px-4 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-900 dark:text-white text-xs sm:text-[13px] font-semibold transition-colors"
                  >
                    {t('nearby.viewProfile')}
                  </Link>
                )}
              </div>
            </div>

            {/* Desktop Unboxed Stats Row */}
            <div className="hidden sm:flex items-center gap-8 text-sm">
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
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {[profile?.city, profile?.country].filter(Boolean).join(' · ')}
                </p>
              )}

              <div className="space-y-1.5 pt-0.5">
                <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#FF305C] transition-all duration-300"
                    style={{ width: `${completion}%` }}
                  />
                </div>
                {account?.selfieVerificationStatus === 'none' && (
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={handleRequestVerification}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3897F0] hover:underline disabled:opacity-50 pt-1"
                  >
                    <BadgeCheck className="w-4 h-4" />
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

        {/* Highlight-style Quick Action Circles */}
        <section
          aria-label={t('profile.myProfile')}
          className="flex items-start gap-4 sm:gap-6 overflow-x-auto no-scrollbar pb-2"
        >
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="flex flex-col items-center gap-2 shrink-0 w-[72px] sm:w-[80px] group"
              >
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border border-zinc-200 dark:border-zinc-800 p-1 group-hover:border-[#FF305C] transition-colors">
                  <div className="w-full h-full rounded-full bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center text-zinc-800 dark:text-zinc-200 group-hover:text-[#FF305C] transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                </div>
                <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300 text-center leading-tight line-clamp-2">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </section>

        {/* Clean Hairline Account Menu */}
        <nav className="border-t border-b border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="py-3.5 px-1 flex items-center justify-between gap-3 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-950 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Icon className="w-5 h-5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                  <span className="text-sm font-medium truncate">{item.label}</span>
                </div>
                <ChevronRight className="w-4 h-4 text-zinc-400 dark:text-zinc-600 shrink-0 rtl:rotate-180" />
              </Link>
            );
          })}
        </nav>

        {/* Sign Out */}
        <button
          type="button"
          onClick={logout}
          className="w-full py-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-[#FF305C] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>{t('auth.logout')}</span>
        </button>
      </div>
    </AppShell>
  );
};
