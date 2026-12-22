import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { useTranslation } from 'react-i18next';
import { auth, isEmbeddedIframe, logFirebaseAuthError } from '../../services/firebase';
import { isAdult18Plus } from '../../utils/validation';
import { formatGoogleAuthError, type GoogleAuthErrorDetail } from '../../utils/authErrors';
import { formatLocalizedDate } from '../../utils/localization';
import { useApp } from '../../contexts/AppContext';
import { NearMeLogo } from '../../components/NearMeLogo';
import { LanguageSelector } from '../../components/LanguageSelector';
import { GoogleSignInButton } from '../../components/GoogleSignInButton';
import { OfflineIndicator, PWAInstallButton } from '../../components/PWAInstallButton';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const RegisterPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    firebaseUser,
    account,
    language,
    lastAuthError,
    registerWithEmail,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signInWithGmail,
    signInWithGmailRedirect,
    clearLastAuthError,
  } = useApp();
  const isInIframe = isEmbeddedIframe();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [birthDate, setBirthDate] = useState('1998-01-01');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [age18Confirmed, setAge18Confirmed] = useState(false);
  const [errorDetail, setErrorDetail] = useState<GoogleAuthErrorDetail | null>(null);
  const [googleError, setGoogleError] = useState<GoogleAuthErrorDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    clearLastAuthError();
    setGoogleError(null);
  }, [clearLastAuthError]);

  useEffect(() => {
    if (!loading && firebaseUser && account) {
      navigate(account.onboardingCompleted ? '/nearby' : '/onboarding', { replace: true });
    }
  }, [loading, firebaseUser, account, navigate]);

  useEffect(() => {
    if (lastAuthError && !errorDetail) {
      setGoogleError(lastAuthError);
    }
  }, [lastAuthError, errorDetail]);

  const clearErrors = () => {
    if (errorDetail) setErrorDetail(null);
    if (googleError) setGoogleError(null);
    clearLastAuthError();
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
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
    if (password.length < 6) {
      setErrorDetail({ code: 'auth/weak-password', message: t('errors.weakPassword') });
      return;
    }
    if (password !== confirmPassword) {
      setErrorDetail({
        code: 'validation/password-mismatch',
        message: t('errors.passwordMismatch'),
      });
      return;
    }

    setLoading(true);
    try {
      const res = await registerWithEmail({
        displayName: cleanName,
        email: normalizedEmail,
        birthDate,
        password,
      });
      if (res.ok && res.redirectTo) {
        navigate(res.redirectTo, { replace: true });
      } else if (res.error) {
        setErrorDetail(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    clearErrors();
    if (!isAdult18Plus(birthDate)) {
      const msg = t('errors.under18');
      setGoogleError({ code: 'validation/under18', message: msg });
      return;
    }
    setLoading(true);
    try {
      const res = await signInWithGoogle(birthDate);
      if (res.ok && res.redirectTo) {
        navigate(res.redirectTo, { replace: true });
      } else if (res.error) {
        setGoogleError(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGmail = async () => {
    clearErrors();
    if (!isAdult18Plus(birthDate)) {
      const msg = t('errors.under18');
      setGoogleError({ code: 'validation/under18', message: msg });
      return;
    }
    setLoading(true);
    try {
      const res = await signInWithGmail(birthDate);
      if (res.ok && res.redirectTo) {
        navigate(res.redirectTo, { replace: true });
      } else if (res.error) {
        setGoogleError(res.error);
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
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-6 sm:p-8 space-y-6">
          <h1 className="font-display text-2xl font-bold">{t('auth.registerTitle')}</h1>

          {errorDetail && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#F05265]/15 border border-[#F05265]/30 text-xs text-[#F05265] space-y-2"
            >
              <p>{errorDetail.message}</p>
              {errorDetail.isEmailAlreadyInUse && (
                <div className="flex flex-wrap gap-3 pt-0.5">
                  <Link to="/login" className="font-semibold underline">
                    {language === 'fa' ? 'رفتن به صفحه ورود' : 'Go to sign in'}
                  </Link>
                  <Link to="/reset-password" className="font-semibold underline">
                    {language === 'fa' ? 'بازیابی رمز عبور' : 'Reset password'}
                  </Link>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleRegister} noValidate className="space-y-4">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-pw" className="block text-xs font-medium mb-1.5 text-slate-600 dark:text-[#A7AFBF]">
                  {t('auth.password')}
                </label>
                <div className="relative">
                  <input
                    id="reg-pw"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    dir="ltr"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearErrors();
                    }}
                    className="w-full pl-3.5 pr-9 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5277]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="reg-pw2" className="block text-xs font-medium mb-1.5 text-slate-600 dark:text-[#A7AFBF]">
                  {t('auth.confirmPassword')}
                </label>
                <div className="relative">
                  <input
                    id="reg-pw2"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    dir="ltr"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearErrors();
                    }}
                    className="w-full pl-3.5 pr-9 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5277]"
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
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
              className="w-full py-3 rounded-xl bg-[#FF5277] text-white text-sm font-semibold hover:bg-[#FF5277]/90 disabled:opacity-50 transition-colors"
            >
              {loading ? t('common.loading') : t('auth.registerBtn')}
            </button>
          </form>

          <div className="space-y-2.5">
            <GoogleSignInButton
              variant="google"
              label={loading ? t('common.loading') : t('auth.googleSignIn')}
              loading={loading}
              onClick={handleGoogle}
              testId="register-google-btn"
            />
            <GoogleSignInButton
              variant="gmail"
              label={loading ? t('common.loading') : t('auth.gmailSignIn')}
              loading={loading}
              onClick={handleGmail}
              testId="register-gmail-btn"
            />
          </div>

          {isInIframe && (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-[#A7AFBF] space-y-1.5">
              <p>
                {language === 'fa'
                  ? 'اگر در پنجره بازشده آدرس firebaseapp.com/__/auth/handler متوقف شد یا بسته شد، صفحه را در تب جدید باز کنید (در پیش‌نمایش قاب‌دار مرورگرها ورود گوگل را محدود می‌کنند).'
                  : 'If Google sign-in stalls on firebaseapp.com/__/auth/handler inside the embedded preview, open sign-in in a new tab.'}
              </p>
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center font-semibold text-[#FF5277] hover:underline"
              >
                {language === 'fa' ? 'باز کردن صفحه در تب جدید ↗' : 'Open sign-in in a new tab ↗'}
              </a>
            </div>
          )}

          {googleError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#F05265]/15 border border-[#F05265]/30 text-xs text-[#F05265] space-y-2"
            >
              <p>{googleError.message}</p>
              {googleError.isUnauthorizedDomain && googleError.unauthorizedHostname && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-black/20 px-2.5 py-1.5 font-mono text-[11px] text-white">
                  <span className="truncate">{googleError.unauthorizedHostname}</span>
                  <button
                    type="button"
                    onClick={() =>
                      void navigator.clipboard?.writeText(googleError.unauthorizedHostname || '')
                    }
                    className="shrink-0 font-sans font-semibold text-[#FF8EAA] hover:underline"
                  >
                    {language === 'fa' ? 'کپی دامنه' : 'Copy domain'}
                  </button>
                </div>
              )}
              {!isInIframe && !googleError.isUnauthorizedDomain && (
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void signInWithGoogleRedirect()}
                    className="font-semibold underline"
                  >
                    {language === 'fa'
                      ? 'تلاش با تغییر مسیر (بدون پاپ‌آپ)'
                      : 'Try Google redirect (no popup)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInWithGmailRedirect()}
                    className="font-semibold underline"
                  >
                    {language === 'fa'
                      ? 'ورود جیمیل با تغییر مسیر'
                      : 'Try Gmail redirect'}
                  </button>
                </div>
              )}
              {googleError.isIframePopupIssue && isInIframe && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center font-semibold underline"
                >
                  {language === 'fa' ? 'باز کردن صفحه در تب جدید' : 'Open sign-in in a new tab'}
                </a>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-[#A7AFBF]">{t('auth.phoneNotice')}</p>

          <div className="text-center text-xs text-slate-500 dark:text-[#A7AFBF]">
            <Link to="/login" className="text-[#FF5277] hover:underline">
              {t('welcome.alreadyMember')}
            </Link>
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
    language,
    lastAuthError,
    loginWithEmail,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signInWithGmail,
    signInWithGmailRedirect,
    clearLastAuthError,
  } = useApp();
  const isInIframe = isEmbeddedIframe();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorDetail, setErrorDetail] = useState<GoogleAuthErrorDetail | null>(null);
  const [googleError, setGoogleError] = useState<GoogleAuthErrorDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    clearLastAuthError();
    setGoogleError(null);
  }, [clearLastAuthError]);

  useEffect(() => {
    if (!loading && firebaseUser && account) {
      navigate(account.onboardingCompleted ? '/nearby' : '/onboarding', { replace: true });
    }
  }, [loading, firebaseUser, account, navigate]);

  useEffect(() => {
    if (lastAuthError && !errorDetail) {
      setGoogleError(lastAuthError);
    }
  }, [lastAuthError, errorDetail]);

  const clearErrors = () => {
    if (errorDetail) setErrorDetail(null);
    if (googleError) setGoogleError(null);
    clearLastAuthError();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorDetail({
        code: 'auth/missing-email',
        message: language === 'fa' ? 'لطفاً نشانی ایمیل را وارد کنید.' : 'Please enter your email address.',
      });
      return;
    }
    if (!EMAIL_RE.test(normalizedEmail)) {
      setErrorDetail({
        code: 'auth/invalid-email',
        message: language === 'fa' ? 'نشانی ایمیل معتبر نیست.' : 'Please enter a valid email address.',
      });
      return;
    }
    if (!password) {
      setErrorDetail({
        code: 'auth/missing-password',
        message: language === 'fa' ? 'لطفاً رمز عبور را وارد کنید.' : 'Please enter your password.',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await loginWithEmail(normalizedEmail, password);
      if (res.ok && res.redirectTo) {
        navigate(res.redirectTo, { replace: true });
      } else if (res.error) {
        setErrorDetail(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    clearErrors();
    setLoading(true);
    try {
      const res = await signInWithGoogle('1998-01-01');
      if (res.ok && res.redirectTo) {
        navigate(res.redirectTo, { replace: true });
      } else if (res.error) {
        setGoogleError(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGmailLogin = async () => {
    clearErrors();
    setLoading(true);
    try {
      const res = await signInWithGmail('1998-01-01');
      if (res.ok && res.redirectTo) {
        navigate(res.redirectTo, { replace: true });
      } else if (res.error) {
        setGoogleError(res.error);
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
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-6 sm:p-8 space-y-6">
          <h1 className="font-display text-2xl font-bold">{t('auth.loginTitle')}</h1>

          {errorDetail && (
            <div role="alert" className="p-3 rounded-xl bg-[#F05265]/15 border border-[#F05265]/30 text-xs text-[#F05265]">
              {errorDetail.message}
            </div>
          )}

          <form onSubmit={handleLogin} noValidate className="space-y-4">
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
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearErrors();
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5277]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-pw" className="text-xs font-medium text-slate-600 dark:text-[#A7AFBF]">
                  {t('auth.password')}
                </label>
                <Link to="/reset-password" className="text-xs text-[#9B7BFF] hover:underline">
                  {t('auth.forgotPassword')}
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-pw"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearErrors();
                  }}
                  className="w-full pl-3.5 pr-9 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5277]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#FF5277] text-white text-sm font-semibold hover:bg-[#FF5277]/90 disabled:opacity-50 transition-colors"
            >
              {loading ? t('common.loading') : t('auth.loginBtn')}
            </button>
          </form>

          <div className="space-y-2.5">
            <GoogleSignInButton
              variant="google"
              label={loading ? t('common.loading') : t('auth.googleSignIn')}
              loading={loading}
              onClick={handleGoogleLogin}
              testId="login-google-btn"
            />
            <GoogleSignInButton
              variant="gmail"
              label={loading ? t('common.loading') : t('auth.gmailSignIn')}
              loading={loading}
              onClick={handleGmailLogin}
              testId="login-gmail-btn"
            />
          </div>

          {isInIframe && (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-[#A7AFBF] space-y-1.5">
              <p>
                {language === 'fa'
                  ? 'اگر در پنجره بازشده آدرس firebaseapp.com/__/auth/handler متوقف شد یا بسته شد، صفحه را در تب جدید باز کنید (در پیش‌نمایش قاب‌دار مرورگرها ورود گوگل را محدود می‌کنند).'
                  : 'If Google sign-in stalls on firebaseapp.com/__/auth/handler inside the embedded preview, open sign-in in a new tab.'}
              </p>
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center font-semibold text-[#FF5277] hover:underline"
              >
                {language === 'fa' ? 'باز کردن صفحه در تب جدید ↗' : 'Open sign-in in a new tab ↗'}
              </a>
            </div>
          )}

          {googleError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#F05265]/15 border border-[#F05265]/30 text-xs text-[#F05265] space-y-2"
            >
              <p>{googleError.message}</p>
              {googleError.isUnauthorizedDomain && googleError.unauthorizedHostname && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-black/20 px-2.5 py-1.5 font-mono text-[11px] text-white">
                  <span className="truncate">{googleError.unauthorizedHostname}</span>
                  <button
                    type="button"
                    onClick={() =>
                      void navigator.clipboard?.writeText(googleError.unauthorizedHostname || '')
                    }
                    className="shrink-0 font-sans font-semibold text-[#FF8EAA] hover:underline"
                  >
                    {language === 'fa' ? 'کپی دامنه' : 'Copy domain'}
                  </button>
                </div>
              )}
              {!isInIframe && !googleError.isUnauthorizedDomain && (
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void signInWithGoogleRedirect()}
                    className="font-semibold underline"
                  >
                    {language === 'fa'
                      ? 'تلاش با تغییر مسیر (بدون پاپ‌آپ)'
                      : 'Try Google redirect (no popup)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInWithGmailRedirect()}
                    className="font-semibold underline"
                  >
                    {language === 'fa'
                      ? 'ورود جیمیل با تغییر مسیر'
                      : 'Try Gmail redirect'}
                  </button>
                </div>
              )}
              {googleError.isIframePopupIssue && isInIframe && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center font-semibold underline"
                >
                  {language === 'fa' ? 'باز کردن صفحه در تب جدید' : 'Open sign-in in a new tab'}
                </a>
              )}
            </div>
          )}

          <div className="text-center text-xs text-slate-500 dark:text-[#A7AFBF]">
            <Link to="/register" className="text-[#FF5277] hover:underline">
              {t('landing.ctaPrimary')}
            </Link>
          </div>
        </div>
      </main>
      <OfflineIndicator />
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const { t } = useTranslation();
  const { language } = useApp();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSent(false);
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalizedEmail)) {
      setError(language === 'fa' ? 'نشانی ایمیل معتبر نیست.' : 'Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, normalizedEmail);
      setSent(true);
    } catch (err) {
      logFirebaseAuthError('ResetPasswordPage.handleReset', err);
      setError(
        formatGoogleAuthError(err, language, t('errors.generic'), undefined, 'email').message
      );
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
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 p-6 sm:p-8 space-y-6">
          <h1 className="font-display text-2xl font-bold">{t('auth.resetTitle')}</h1>
          {sent && (
            <div className="p-3 rounded-xl bg-[#35C98A]/15 border border-[#35C98A]/30 text-xs text-[#35C98A]">
              {t('auth.resetSent')}
            </div>
          )}
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-[#F05265]/15 border border-[#F05265]/30 text-xs text-[#F05265]">
              {error}
            </div>
          )}
          <form onSubmit={handleReset} noValidate className="space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-xs font-medium mb-1.5 text-slate-600 dark:text-[#A7AFBF]">
                {t('auth.email')}
              </label>
              <input
                id="reset-email"
                type="email"
                required
                autoComplete="email"
                dir="ltr"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                  if (sent) setSent(false);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5277]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#FF5277] text-white text-sm font-semibold hover:bg-[#FF5277]/90 disabled:opacity-50 transition-colors"
            >
              {loading ? t('common.loading') : t('auth.resetBtn')}
            </button>
          </form>
          <div className="text-center text-xs">
            <Link to="/login" className="text-[#9B7BFF] hover:underline">
              {t('nav.login')}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};
