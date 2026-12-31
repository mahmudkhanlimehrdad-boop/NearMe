import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NearMeLogo } from '../../components/NearMeLogo';
import { LanguageSelector } from '../../components/LanguageSelector';
import { OfflineIndicator, PWAInstallButton } from '../../components/PWAInstallButton';
import socialCafeImg from '../../assets/images/social_feed_cafe_1798226458310.jpg';

export const WelcomePage: React.FC = () => {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-white dark:bg-black text-zinc-950 dark:text-zinc-50 flex flex-col">
      <header className="h-16 px-4 sm:px-6 max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
        <Link to="/">
          <NearMeLogo size={28} />
        </Link>
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton compact />
          <LanguageSelector compact />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-4xl w-full grid md:grid-cols-12 rounded-3xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <div className="hidden md:block md:col-span-5 relative bg-zinc-100 dark:bg-zinc-900">
            <img
              src={socialCafeImg}
              alt="NearMe community"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="md:col-span-7 p-6 sm:p-10 space-y-6 flex flex-col justify-center">
            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-balance">
                {t('welcome.title')}
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {t('welcome.subtitle')}
              </p>
            </div>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border-y border-zinc-200 dark:border-zinc-800">
              <div className="flex items-start gap-3 py-4">
                <UserCheck className="w-5 h-5 text-[#FF305C] shrink-0 mt-0.5" />
                <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {t('welcome.ageNotice')}
                </p>
              </div>
              <div className="flex items-start gap-3 py-4">
                <ShieldCheck className="w-5 h-5 text-zinc-900 dark:text-white shrink-0 mt-0.5" />
                <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {t('welcome.independentNotice')}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link
                to="/register"
                className="flex-1 py-3 px-5 rounded-xl bg-[#FF305C] text-white text-center text-sm font-semibold hover:bg-[#e11d48] transition-colors"
              >
                {t('welcome.continueRegister')}
              </Link>
              <Link
                to="/login"
                className="flex-1 py-3 px-5 rounded-xl border border-zinc-300 dark:border-zinc-800 text-center text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
              >
                {t('welcome.alreadyMember')}
              </Link>
            </div>
          </div>
        </div>
      </main>
      <OfflineIndicator />
    </div>
  );
};
