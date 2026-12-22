import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Mail, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isAdult18Plus } from '../../utils/validation';
import type { GoogleAuthErrorDetail } from '../../utils/authErrors';
import { formatLocalizedDate } from '../../utils/localization';
import { useApp } from '../../contexts/AppContext';
import { NearMeLogo } from '../../components/NearMeLogo';
import { LanguageSelector } from '../../components/LanguageSelector';
import { MagicLinkPreviewCard } from '../../components/MagicLinkPreviewCard';
import { OfflineIndicator, PWAInstallButton } from '../../components/PWAInstallButton';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const RegisterPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    firebaseUser,
    account,
    profileLoadError,
    language,
    sendMagicLink,
    refreshUserData,
    logout,
    clearLastAuthError,
  } = useApp();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [birthDate, setBirthDate] = useState('1998-01-01');
  const [age18Confirmed, setAge18Confirmed] = useState(false);
  const [errorDetail, setErrorDetail] = useState<GoogleAuthErrorDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [sentInfo, setSentInfo] = useState<{ email: string; actionUrl: string } | null>(null);

  useEffect(() => {
    clearLastAuthError();
  }, [clearLastAuthError]);

  useEffect(() => {
    if (!loading && firebaseUser && account) {
      navigate(account.onboardingCompleted ? '/nearby' : '/onboarding', { replace: true });
    }
  }, [loading, firebaseUser, account, navigate]);

  const clearErrors = () => {
    if (errorDetail) setErrorDetail(null);
    clearLastAuthError();
  };

  const handleSendLink = async (e?: React.FormEvent) => {
    e?.preventDefault();
    clearErrors();

    const cleanName = displayName.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!cleanName || !normalizedEmail || !birthDate) {
      setErrorDetail({ code: 'validation/required', message: t('errors.required') });
      return;
    }
    if (cleanName.length < 2) {
      setErrorDetail({
        code: 'validation/display-name',
        message:
          language === 'fa'
            ? 'نام نمایشی باید حداقل ۲ کاراکتر باشد.'
            : 'Display name must be at least 2 characters.',
      });
      return;
    }
    if (!EMAIL_RE.test(normalizedEmail)) {
      setErrorDetail({
        code: 'auth/invalid-email',
        message:
          language === 'fa'
            ? 'لطفاً یک نشانی ایمیل معتبر وارد کنید.'
            : 'Please enter a valid email address.',
      });
      return;
    }
    if (!isAdult18Plus(birthDate)) {
      setErrorDetail({ code: 'validation/under18', message: t('errors.under18') });
      return;
    }
    if (!age18Confirmed) {
      setErrorDetail({
        code: 'validation/age-confirm',
        message:
          language === 'fa'
            ? 'لطفاً برای ادامه، تأییدیه حداقل سن ۱۸ سال را علامت بزنید.'
            : 'Please confirm that you are at least 18 years old to continue.',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await sendMagicLink({
        displayName: cleanName,
        email: normalizedEmail,
        birthDate,
        mode: 'register',
      });
      if (res.ok && res.email && res.actionUrl) {
        setSentInfo({ email: res.email, actionUrl: res.actionUrl });
      } else if (res.error) {
        setErrorDetail(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-[#0D1018] text-slate-900 dark:text-white flex flex-col">
      <header className="h-16 px-6 max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <Link to="/">
          <NearMeLogo />
        </Link>
        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton compact />
          <LanguageSelector compact />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 overflow-hidden shadow-xl">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#FF5277] via-[#D664B8] to-[#9B7BFF]" />

          <div className="p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#FF5277]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('auth.magicLink.badge')}</span>
              </div>
              <h1 className="font-display text-2xl font-bold">{t('auth.registerTitle')}</h1>
              <p className="text-xs text-slate-500 dark:text-[#A7AFBF] leading-relaxed">
                {t('auth.magicLink.registerSubtitle')}
              </p>
            </div>

            {firebaseUser && !account && profileLoadError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#F05265]/15 border border-[#F05265]/30 text-xs text-[#F05265] space-y-2.5"
              >
                <p>{profileLoadError.message}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshUserData()}
                    className="px-3 py-1.5 rounded-lg bg-[#FF5277] text-white text-[11px] font-semibold hover:opacity-90"
                  >
                    {language === 'fa' ? 'تلاش مجدد' : 'Retry'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-[11px] font-semibold hover:bg-slate-700"
                  >
                    {language === 'fa' ? 'خروج' : 'Sign out'}
                  </button>
                </div>
              </div>
            )}

            {errorDetail && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#F05265]/15 border border-[#F05265]/30 text-xs text-[#F05265] space-y-2"
              >
                <p>{errorDetail.message}</p>
                {errorDetail.isUnauthorizedDomain && errorDetail.unauthorizedHostname && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-black/20 px-2.5 py-1.5 font-mono text-[11px] text-white">
                    <span className="truncate">{errorDetail.unauthorizedHostname}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void navigator.clipboard?.writeText(errorDetail.unauthorizedHostname || '')
                      }
                      className="shrink-0 font-sans font-semibold text-[#FF8EAA] hover:underline"
                    >
                      {language === 'fa' ? 'کپی دامنه' : 'Copy domain'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {sentInfo ? (
              <MagicLinkPreviewCard
                email={sentInfo.email}
                mode="register"
                displayName={displayName.trim()}
                language={language}
                actionUrl={sentInfo.actionUrl}
                resending={loading}
                onResend={() => handleSendLink()}
                onChangeEmail={() => {
                  setSentInfo(null);
                  clearErrors();
                }}
              />
            ) : (
              <form onSubmit={handleSendLink} noValidate className="space-y-4">
                <div>
                  <label htmlFor="reg-name" className="block text-xs font-medium mb-1.5 text-slate-600 dark:text-[#A7AFBF]">
                    {t('auth.displayName')}
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => {
                      setDisplayName(e.target.value);
                      clearErrors();
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5277]"
                  />
                </div>

                <div>
                  <label htmlFor="reg-email" className="block text-xs font-medium mb-1.5 text-slate-600 dark:text-[#A7AFBF]">
                    {t('auth.email')}
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    dir="ltr"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearErrors();
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5277]"
                  />
                </div>

                <div>
                  <label htmlFor="reg-dob" className="block text-xs font-medium mb-1.5 text-slate-600 dark:text-[#A7AFBF]">
                    {t('auth.birthDate')} ({formatLocalizedDate(birthDate, language)})
                  </label>
                  <input
                    id="reg-dob"
                    type="date"
                    required
                    value={birthDate}
                    onChange={(e) => {
                      setBirthDate(e.target.value);
                      clearErrors();
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5277]"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-[#A7AFBF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={age18Confirmed}
                    onChange={(e) => {
                      setAge18Confirmed(e.target.checked);
                      clearErrors();
                    }}
                    className="mt-0.5 rounded accent-[#FF5277]"
                  />
                  <span>{t('auth.age18Confirm')}</span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#FF5277] to-[#9B7BFF] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-2 shadow-lg shadow-[#FF5277]/20 transition-opacity"
                >
                  <Mail className="w-4 h-4" />
                  <span>{loading ? t('common.loading') : t('auth.magicLink.sendRegisterBtn')}</span>
                </button>
              </form>
            )}

            <div className="text-center text-xs text-slate-500 dark:text-[#A7AFBF] pt-1">
              <Link to="/login" className="text-[#FF5277] hover:underline font-medium">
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

export const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    firebaseUser,
    account,
    profileLoadError,
    language,
    sendMagicLink,
    refreshUserData,
    logout,
    clearLastAuthError,
  } = useApp();

  const [email, setEmail] = useState('');
  const [errorDetail, setErrorDetail] = useState<GoogleAuthErrorDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [sentInfo, setSentInfo] = useState<{ email: string; actionUrl: string } | null>(null);

  useEffect(() => {
    clearLastAuthError();
  }, [clearLastAuthError]);

  useEffect(() => {
    if (!loading && firebaseUser && account) {
      navigate(account.onboardingCompleted ? '/nearby' : '/onboarding', { replace: true });
    }
  }, [loading, firebaseUser, account, navigate]);

  const clearErrors = () => {
    if (errorDetail) setErrorDetail(null);
    clearLastAuthError();
  };

  const handleSendLink = async (e?: React.FormEvent) => {
    e?.preventDefault();
    clearErrors();

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorDetail({
        code: 'auth/missing-email',
        message:
          language === 'fa' ? 'لطفاً نشانی ایمیل را وارد کنید.' : 'Please enter your email address.',
      });
      return;
    }
    if (!EMAIL_RE.test(normalizedEmail)) {
      setErrorDetail({
        code: 'auth/invalid-email',
        message:
          language === 'fa' ? 'نشانی ایمیل معتبر نیست.' : 'Please enter a valid email address.',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await sendMagicLink({
        email: normalizedEmail,
        mode: 'login',
      });
      if (res.ok && res.email && res.actionUrl) {
        setSentInfo({ email: res.email, actionUrl: res.actionUrl });
      } else if (res.error) {
        setErrorDetail(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-[#0D1018] text-slate-900 dark:text-white flex flex-col">
      <header className="h-16 px-6 max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <Link to="/">
          <NearMeLogo />
        </Link>
        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton compact />
          <LanguageSelector compact />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 overflow-hidden shadow-xl">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#FF5277] via-[#D664B8] to-[#9B7BFF]" />

          <div className="p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#9B7BFF]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('auth.magicLink.badge')}</span>
              </div>
              <h1 className="font-display text-2xl font-bold">{t('auth.loginTitle')}</h1>
              <p className="text-xs text-slate-500 dark:text-[#A7AFBF] leading-relaxed">
                {t('auth.magicLink.loginSubtitle')}
              </p>
            </div>

            {firebaseUser && !account && profileLoadError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#F05265]/15 border border-[#F05265]/30 text-xs text-[#F05265] space-y-2.5"
              >
                <p>{profileLoadError.message}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshUserData()}
                    className="px-3 py-1.5 rounded-lg bg-[#FF5277] text-white text-[11px] font-semibold hover:opacity-90"
                  >
                    {language === 'fa' ? 'تلاش مجدد' : 'Retry'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-[11px] font-semibold hover:bg-slate-700"
                  >
                    {language === 'fa' ? 'خروج' : 'Sign out'}
                  </button>
                </div>
              </div>
            )}

            {errorDetail && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#F05265]/15 border border-[#F05265]/30 text-xs text-[#F05265] space-y-2"
              >
                <p>{errorDetail.message}</p>
                {errorDetail.isUnauthorizedDomain && errorDetail.unauthorizedHostname && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-black/20 px-2.5 py-1.5 font-mono text-[11px] text-white">
                    <span className="truncate">{errorDetail.unauthorizedHostname}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void navigator.clipboard?.writeText(errorDetail.unauthorizedHostname || '')
                      }
                      className="shrink-0 font-sans font-semibold text-[#FF8EAA] hover:underline"
                    >
                      {language === 'fa' ? 'کپی دامنه' : 'Copy domain'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {sentInfo ? (
              <MagicLinkPreviewCard
                email={sentInfo.email}
                mode="login"
                language={language}
                actionUrl={sentInfo.actionUrl}
                resending={loading}
                onResend={() => handleSendLink()}
                onChangeEmail={() => {
                  setSentInfo(null);
                  clearErrors();
                }}
              />
            ) : (
              <form onSubmit={handleSendLink} noValidate className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-medium mb-1.5 text-slate-600 dark:text-[#A7AFBF]">
                    {t('auth.email')}
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    dir="ltr"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearErrors();
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5277]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#FF5277] to-[#9B7BFF] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-2 shadow-lg shadow-[#FF5277]/20 transition-opacity"
                >
                  <Mail className="w-4 h-4" />
                  <span>{loading ? t('common.loading') : t('auth.magicLink.sendLoginBtn')}</span>
                </button>
              </form>
            )}

            <div className="text-center text-xs text-slate-500 dark:text-[#A7AFBF] pt-1">
              <Link to="/register" className="text-[#FF5277] hover:underline font-medium">
                {t('landing.ctaPrimary')}
              </Link>
            </div>
          </div>
        </div>
      </main>
      <OfflineIndicator />
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => <Navigate to="/login" replace />;
