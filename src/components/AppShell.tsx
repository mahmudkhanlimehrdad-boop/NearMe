import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  Compass,
  Crown,
  Heart,
  MapPin,
  MessageCircle,
  Moon,
  Shield,
  Sun,
  User,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../contexts/AppContext';
import { NearMeLogo } from './NearMeLogo';
import { LanguageSelector } from './LanguageSelector';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation();
  const location = useLocation();
  const {
    profile,
    account,
    unreadMessagesCount,
    unreadNotificationsCount,
    theme,
    toggleTheme,
    isAdmin,
    matchCelebration,
    setMatchCelebration,
  } = useApp();

  const navItems = [
    { path: '/nearby', label: t('nav.nearby'), icon: MapPin, badge: 0 },
    { path: '/discover', label: t('nav.discover'), icon: Compass, badge: 0 },
    { path: '/likes', label: t('nav.likes'), icon: Heart, badge: 0 },
    { path: '/messages', label: t('nav.messages'), icon: MessageCircle, badge: unreadMessagesCount },
    { path: '/profile', label: t('nav.profile'), icon: User, badge: 0 },
  ];

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <div className="min-h-dvh flex flex-col md:flex-row bg-white dark:bg-black nm-ambient-bg text-zinc-950 dark:text-zinc-50 overflow-x-clip">
      {/* Desktop Instagram-Style Navigation Rail */}
      <aside className="hidden md:flex md:w-[76px] lg:w-[248px] xl:w-[268px] md:flex-col md:fixed md:inset-y-0 md:start-0 border-e border-zinc-200/90 dark:border-zinc-800/80 bg-white/95 dark:bg-black/95 backdrop-blur-md z-30 overflow-hidden">
        <div className="h-[72px] px-4 lg:px-6 flex items-center justify-center lg:justify-start shrink-0">
          <Link to="/nearby" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF305C] rounded-lg transition-transform duration-200 hover:scale-[1.03]">
            <span className="hidden lg:inline-flex">
              <NearMeLogo size={30} />
            </span>
            <span className="inline-flex lg:hidden">
              <NearMeLogo size={30} showWordmark={false} />
            </span>
          </Link>
        </div>

        <nav
          aria-label="Main navigation"
          className="flex-1 px-2.5 lg:px-3 py-2 space-y-1 overflow-y-auto overflow-x-hidden no-scrollbar"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-label={item.label}
                title={item.label}
                className={`group flex items-center justify-center lg:justify-between px-3 py-3 rounded-xl text-[15px] transition-all duration-200 whitespace-nowrap min-h-[48px] active:scale-[0.98] ${
                  active
                    ? 'font-bold text-zinc-950 dark:text-white bg-zinc-100/90 dark:bg-zinc-900/90 shadow-sm'
                    : 'font-normal text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100/70 dark:hover:bg-zinc-900/70'
                }`}
              >
                <span className="flex items-center gap-4 min-w-0">
                  <span className="relative shrink-0 transition-transform duration-150 group-hover:scale-105">
                    {item.path === '/profile' && profile?.mainPhotoUrl ? (
                      <span
                        className={`block w-7 h-7 rounded-full overflow-hidden ${
                          active
                            ? 'ring-2 ring-zinc-950 dark:ring-white ring-offset-2 ring-offset-white dark:ring-offset-black'
                            : 'ring-1 ring-zinc-200 dark:ring-zinc-700'
                        }`}
                      >
                        <img
                          src={profile.mainPhotoUrl}
                          alt={profile.displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </span>
                    ) : (
                      <Icon
                        className={`w-6 h-6 ${active ? 'text-[#FF305C]' : ''}`}
                        strokeWidth={active ? 2.4 : 1.8}
                      />
                    )}
                    {item.badge > 0 && (
                      <span className="lg:hidden absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF305C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-black">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span className="hidden lg:inline truncate">{item.label}</span>
                </span>
                {item.badge > 0 && (
                  <span className="hidden lg:flex min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF305C] text-white text-[11px] font-bold items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}

          <div className="pt-4 mt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-1">
            <Link
              to="/notifications"
              aria-label={t('nav.notifications')}
              title={t('nav.notifications')}
              className={`group flex items-center justify-center lg:justify-between px-3 py-3 rounded-xl text-[15px] transition-colors min-h-[48px] ${
                isActive('/notifications')
                  ? 'font-bold text-zinc-950 dark:text-white'
                  : 'font-normal text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
              }`}
            >
              <span className="flex items-center gap-4 min-w-0">
                <span className="relative shrink-0 transition-transform duration-150 group-hover:scale-105">
                  <Bell
                    className={`w-6 h-6 ${isActive('/notifications') ? 'text-[#FF305C]' : ''}`}
                    strokeWidth={isActive('/notifications') ? 2.4 : 1.8}
                  />
                  {unreadNotificationsCount > 0 && (
                    <span className="lg:hidden absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF305C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-black">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </span>
                <span className="hidden lg:inline truncate">{t('nav.notifications')}</span>
              </span>
              {unreadNotificationsCount > 0 && (
                <span className="hidden lg:flex min-w-[20px] h-5 px-1.5 rounded-full bg-[#FF305C] text-white text-[11px] font-bold items-center justify-center tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </Link>

            <Link
              to="/subscription"
              aria-label={t('nav.subscription')}
              title={t('nav.subscription')}
              className={`group flex items-center justify-center lg:justify-between px-3 py-3 rounded-xl text-[15px] transition-colors min-h-[48px] ${
                isActive('/subscription')
                  ? 'font-bold text-zinc-950 dark:text-white'
                  : 'font-normal text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
              }`}
            >
              <span className="flex items-center gap-4 min-w-0">
                <Crown
                  className="w-6 h-6 shrink-0 text-amber-500 transition-transform duration-150 group-hover:scale-105"
                  strokeWidth={isActive('/subscription') ? 2.4 : 1.8}
                />
                <span className="hidden lg:inline truncate">{t('nav.subscription')}</span>
              </span>
              <span className="hidden lg:inline text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                {account?.membershipTier === 'vip' ? 'VIP' : t('subscription.freeName')}
              </span>
            </Link>

            {isAdmin && (
              <Link
                to="/admin"
                aria-label={t('nav.admin')}
                title={t('nav.admin')}
                className={`group flex items-center justify-center lg:justify-start gap-4 px-3 py-3 rounded-xl text-[15px] transition-colors min-h-[48px] ${
                  isActive('/admin')
                    ? 'font-bold text-zinc-950 dark:text-white'
                    : 'font-normal text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                }`}
              >
                <Shield
                  className="w-6 h-6 shrink-0"
                  strokeWidth={isActive('/admin') ? 2.4 : 1.8}
                />
                <span className="hidden lg:inline truncate">{t('nav.admin')}</span>
              </Link>
            )}
          </div>
        </nav>

        <div className="p-3 lg:p-4 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-3 overflow-hidden shrink-0">
          {profile && (
            <Link
              to="/profile"
              className="hidden lg:flex items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors min-w-0"
            >
              <div className="w-9 h-9 rounded-full p-[2px] nm-story-ring shrink-0">
                <div className="w-full h-full rounded-full overflow-hidden bg-zinc-100 dark:bg-zinc-900 ring-2 ring-white dark:ring-black flex items-center justify-center">
                  {profile.mainPhotoUrl ? (
                    <img
                      src={profile.mainPhotoUrl}
                      alt={profile.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4 text-zinc-400" />
                  )}
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate">{profile.displayName}</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {profile.verificationStatus === 'verified'
                    ? t('profile.verified')
                    : t('profile.unverified')}
                </p>
              </div>
            </Link>
          )}

          <div className="flex items-center justify-center lg:justify-between gap-2 min-w-0">
            <span className="hidden lg:inline-flex min-w-0 max-w-full">
              <LanguageSelector compact />
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('common.themeLight') : t('common.themeDark')}
              title={theme === 'dark' ? t('common.themeLight') : t('common.themeDark')}
              className="min-w-[40px] min-h-[40px] shrink-0 flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-all active:scale-95"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
          <div className="hidden lg:block w-full min-w-0 overflow-hidden">
            <PWAInstallButton />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 max-w-full md:ps-[76px] lg:ps-[248px] xl:ps-[268px] flex flex-col min-h-dvh">
        {/* Compact Instagram-Style Mobile Top Bar */}
        <header className="md:hidden sticky top-0 z-30 h-14 px-2.5 sm:px-3.5 flex items-center justify-between gap-1.5 bg-white/95 dark:bg-black/95 backdrop-blur-md border-b border-zinc-200/90 dark:border-zinc-800/80">
          <Link to="/nearby" className="shrink-0">
            <NearMeLogo size={25} />
          </Link>
          <div className="flex items-center gap-1 min-w-0 shrink-0">
            <PWAInstallButton compact />
            <LanguageSelector compact />
            <Link
              to="/notifications"
              aria-label={t('nav.notifications')}
              className="relative min-w-[36px] min-h-[36px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
            >
              <Bell className="w-[18px] h-[18px] sm:w-5 sm:h-5" strokeWidth={1.9} />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-[#FF305C] ring-2 ring-white dark:ring-black nm-online-pulse" />
              )}
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('common.themeLight') : t('common.themeDark')}
              className="min-w-[36px] min-h-[36px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 pb-20 md:pb-8">{children}</main>
      </div>

      {/* Mobile Bottom Tab Bar (clean Instagram 5-slot ergonomics) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-black/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800/80 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-14">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-label={item.label}
                className={`relative flex flex-col items-center justify-center min-h-[48px] px-0.5 gap-0.5 text-[10px] leading-none transition-colors min-w-0 ${
                  active
                    ? 'text-zinc-950 dark:text-white font-semibold'
                    : 'text-zinc-500 dark:text-zinc-400 font-normal'
                }`}
              >
                <span className="relative shrink-0">
                  {item.path === '/profile' && profile?.mainPhotoUrl ? (
                    <span
                      className={`block w-6 h-6 rounded-full overflow-hidden ${
                        active
                          ? 'ring-2 ring-zinc-950 dark:ring-white ring-offset-1 ring-offset-white dark:ring-offset-black'
                          : ''
                      }`}
                    >
                      <img
                        src={profile.mainPhotoUrl}
                        alt={profile.displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </span>
                  ) : (
                    <Icon
                      className={`w-[22px] h-[22px] ${active ? 'text-[#FF305C]' : ''}`}
                      strokeWidth={active ? 2.4 : 1.8}
                    />
                  )}
                  {item.badge > 0 && (
                    <span className="absolute -top-1 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-[#FF305C] text-white text-[9px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-black">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Match Celebration Modal */}
      {matchCelebration && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
        >
          <div className="nm-modal-in max-w-sm w-full rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-8 text-center space-y-5 shadow-2xl">
            <div className="mx-auto w-24 h-24 rounded-full p-[3px] nm-story-ring flex items-center justify-center shadow-[0_0_40px_-8px_rgba(255,48,92,0.55)]">
              <div className="w-full h-full rounded-full overflow-hidden bg-zinc-100 dark:bg-zinc-900 ring-4 ring-white dark:ring-zinc-950 flex items-center justify-center">
                {matchCelebration.peerPhoto ? (
                  <img
                    src={matchCelebration.peerPhoto}
                    alt={matchCelebration.peerName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Heart className="w-10 h-10 text-[#FF305C] fill-[#FF305C]" />
                )}
              </div>
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
                {t('likes.matchCelebrationTitle')}
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {t('likes.matchCelebrationDesc', { name: matchCelebration.peerName })}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <Link
                to={`/messages/${matchCelebration.matchId}`}
                onClick={() => setMatchCelebration(null)}
                className="nm-btn-glow w-full py-3 px-4 rounded-xl bg-[#FF305C] text-white text-sm font-semibold hover:bg-[#e11d48]"
              >
                {t('likes.startChat')}
              </Link>
              <button
                type="button"
                onClick={() => setMatchCelebration(null)}
                className="w-full py-3 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-white text-sm font-medium hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              >
                {t('likes.keepBrowsing')}
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
};
