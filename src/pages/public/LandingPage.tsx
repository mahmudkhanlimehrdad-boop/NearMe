import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Lock, MapPin, MessageCircle, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../contexts/AppContext';
import { NearMeLogo } from '../../components/NearMeLogo';
import { LanguageSelector } from '../../components/LanguageSelector';
import { OfflineIndicator, PWAInstallButton } from '../../components/PWAInstallButton';
import socialCafeImg from '../../assets/images/social_feed_cafe_1798226458310.jpg';
import socialEveningImg from '../../assets/images/social_portrait_evening_1798226458593.jpg';
import socialTravelImg from '../../assets/images/social_portrait_travel_1798226460200.jpg';
import socialGalleryImg from '../../assets/images/social_night_gallery_1798226459391.jpg';
import compassPrivacyImg from '../../assets/images/nearme_compass_empty_1795103946118.jpg';

export const LandingPage: React.FC = () => {
  const { t } = useTranslation();
  const { firebaseUser, firebaseStatus, theme, toggleTheme } = useApp();

  return (
    <div className="min-h-screen bg-white dark:bg-black nm-ambient-bg text-zinc-950 dark:text-zinc-50 flex flex-col overflow-x-clip">
      {/* 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800/80 bg-white/95 dark:bg-black/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          <Link to="/" className="shrink-0">
            <NearMeLogo size={28} />
          </Link>

          <nav
            aria-label="Public navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-400"
          >
            <Link
              to="/welcome"
              className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.welcome')}
            </Link>
            <Link
              to="/privacy"
              className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.privacy')}
            </Link>
            <Link
              to="/terms"
              className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.terms')}
            </Link>
            <Link
              to="/contact"
              className="hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.contact')}
            </Link>
          </nav>

          <Link
            to={firebaseUser ? '/nearby' : '/login'}
            className="px-4 py-2 rounded-xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            {firebaseUser ? t('landing.ctaExplore') : t('landing.ctaSecondary')}
          </Link>
        </div>
      </header>

      <main className="flex-1">
        {/* Editorial Social Collage Hero */}
        <section className="nm-fade-up max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12 lg:py-20">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-5 space-y-6">
              <p className="text-xs font-semibold tracking-wide text-[#FF305C]">
                {t('landing.kicker')}
              </p>

              <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-balance">
                {t('landing.heroTitle')}
              </h1>

              <p className="text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-md">
                {t('landing.heroSubtitle')}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={firebaseUser ? '/nearby' : '/register'}
                  className="nm-btn-glow inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FF305C] text-white text-sm font-semibold hover:bg-[#e11d48] whitespace-nowrap"
                >
                  <span>{firebaseUser ? t('landing.ctaExplore') : t('landing.ctaPrimary')}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </Link>
                <Link
                  to="/welcome"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-zinc-300 dark:border-zinc-800 text-sm font-medium text-zinc-900 dark:text-white hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors whitespace-nowrap"
                >
                  {t('nav.welcome')}
                </Link>
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800/80 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                <LanguageSelector compact />
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{theme === 'dark' ? t('common.themeLight') : t('common.themeDark')}</span>
                </button>
                <PWAInstallButton compact />
              </div>
              <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                {firebaseStatus === 'connected'
                  ? t('auth.firebaseConnected')
                  : firebaseStatus === 'checking'
                    ? t('auth.firebaseChecking')
                    : t('auth.firebaseError')}
              </p>
            </div>

            {/* Right: Curated Instagram-Style Photo Mosaic */}
            <div className="lg:col-span-7">
              <div className="grid grid-cols-12 gap-3 sm:gap-4 items-stretch">
                <div className="col-span-7 space-y-3 sm:space-y-4">
                  <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-900">
                    <img
                      src={socialCafeImg}
                      alt="Adults sharing coffee on a sunlit city terrace"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-500"
                    />
                  </div>
                  <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-900">
                    <img
                      src={socialGalleryImg}
                      alt="Evening conversation inside a contemporary art gallery"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-500"
                    />
                  </div>
                </div>

                <div className="col-span-5 flex flex-col gap-3 sm:gap-4">
                  <div className="flex-1 rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-900 min-h-[120px] sm:min-h-[180px] shadow-md">
                    <img
                      src={socialEveningImg}
                      alt="Member smiling on a twilight rooftop overlooking the city"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top hover:scale-[1.04] transition-transform duration-500"
                    />
                  </div>
                  <div className="flex-1 rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-900 min-h-[120px] sm:min-h-[180px] shadow-md">
                    <img
                      src={socialTravelImg}
                      alt="Traveler smiling along a sunlit European street"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top hover:scale-[1.04] transition-transform duration-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Clean Hairline Capabilities Trio */}
        <section className="border-y border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-950/60">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 space-y-12">
            <div className="max-w-xl space-y-2.5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-balance">
                {t('landing.sectionArchitectureTitle')}
              </h2>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
                {t('landing.sectionArchitectureDesc')}
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-8 md:gap-0 md:divide-x md:divide-zinc-200 md:dark:divide-zinc-800/80 md:rtl:divide-x-reverse">
              <article className="md:pe-8 space-y-3">
                <MapPin className="w-5 h-5 text-[#FF305C]" strokeWidth={2} />
                <h3 className="font-display text-lg font-semibold">{t('landing.cap1Title')}</h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {t('landing.cap1Desc')}
                </p>
              </article>

              <article className="md:px-8 space-y-3">
                <Lock className="w-5 h-5 text-zinc-900 dark:text-white" strokeWidth={2} />
                <h3 className="font-display text-lg font-semibold">{t('landing.cap2Title')}</h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {t('landing.cap2Desc')}
                </p>
              </article>

              <article className="md:ps-8 space-y-3">
                <MessageCircle className="w-5 h-5 text-[#FF305C]" strokeWidth={2} />
                <h3 className="font-display text-lg font-semibold">{t('landing.cap3Title')}</h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {t('landing.cap3Desc')}
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* Privacy Showcase */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 aspect-[4/3] rounded-2xl overflow-hidden bg-zinc-100 dark:bg-zinc-900">
              <img
                src={compassPrivacyImg}
                alt="NearMe privacy compass"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                <ShieldCheck className="w-4 h-4 text-[#FF305C]" />
                <span>{t('profile.contactPrivacy')}</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-balance">
                {t('landing.sectionPrivacyTitle')}
              </h2>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                {t('landing.sectionPrivacyDesc')}
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  to="/register"
                  className="px-5 py-2.5 rounded-xl bg-[#FF305C] text-white text-sm font-semibold hover:bg-[#e11d48] transition-colors"
                >
                  {t('landing.ctaPrimary')}
                </Link>
                <Link
                  to="/privacy"
                  className="px-5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-800 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
                >
                  {t('nav.privacy')}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 dark:border-zinc-800/80 py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <p>{t('landing.footerCopy')}</p>
          <div className="flex items-center gap-5">
            <Link to="/terms" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              {t('nav.terms')}
            </Link>
            <Link to="/privacy" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              {t('nav.privacy')}
            </Link>
            <Link to="/contact" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              {t('nav.contact')}
            </Link>
          </div>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
};
