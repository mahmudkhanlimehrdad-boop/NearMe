import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound, LogIn, Mail, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isAdult18Plus } from '../../utils/validation';
import type { GoogleAuthErrorDetail } from '../../utils/authErrors';
import { useApp } from '../../contexts/AppContext';
import { NearMeLogo } from '../../components/NearMeLogo';
import { LanguageSelector } from '../../components/LanguageSelector';
import { OfflineIndicator, PWAInstallButton } from '../../components/PWAInstallButton';
import socialEveningImg from '../../assets/images/social_portrait_evening_1798226458593.jpg';
import socialTravelImg from '../../assets/images/social_portrait_travel_1798226460200.jpg';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputClass =
  'w-full px-3.5 py-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF305C] focus:border-transparent transition-shadow';

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
  if (local.length >= 2) return local.slice(0, 40);
  return 'NearMe User';
}

const AuthLayout: React.FC<{
  children: React.ReactNode;
  moodImage?: string;
  moodAlt?: string;
}> = ({ children, moodImage = socialEveningImg, moodAlt = 'NearMe social moments' }) => (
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

    <main className="flex-1 flex items-center justify-center px-4 py-6 sm:p-6">
      <div className="max-w-4xl w-full grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Desktop Editorial Visual Column */}
        <div className="hidden lg:block lg:col-span-6">
          <div className="aspect-[4/5] rounded-3xl overflow-hidden bg-zinc-100 dark:bg-zinc-900 relative">
            <img
              src={moodImage}
              alt={moodAlt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
            <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
            <div className="absolute bottom-5 inset-x-5 text-white space-y-1">
              <p className="font-display text-lg font-bold tracking-tight">NearMe</p>
              <p className="text-xs text-white/80 leading-relaxed max-w-xs">
                Real moments, local discovery, and private connections.
              </p>
            </div>
          </div>
        </div>

        {/* Clean Single-Card Auth Form */}
        <div className="lg:col-span-6 max-w-md w-full mx-auto">
          <div className="rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 space-y-5">
            {children}
          </div>
        </div>
      </div>
    </main>
    <OfflineIndicator />
  </div>
);

const AuthModeTabs: React.FC<{ active: 'login' | 'register' }> = ({ active }) => {
  const { language } = useApp();
  const isFa = language === 'fa';

  return (
    <div
      role="tablist"
      className="grid grid-cols-2 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800"
    >
      <Link
        to="/login"
        role="tab"
        aria-selected={active === 'login'}
        className={`py-2 text-center text-xs sm:text-sm font-semibold rounded-lg transition-all ${
          active === 'login'
            ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
            : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
        }`}
      >
        {isFa ? 'ورود' : 'Sign In'}
      </Link>
      <Link
        to="/register"
        role="tab"
        aria-selected={active === 'register'}
        className={`py-2 text-center text-xs sm:text-sm font-semibold rounded-lg transition-all ${
          active === 'register'
            ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
            : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
        }`}
      >
        {isFa ? 'ثبت‌نام' : 'Sign Up'}
      </Link>
    </div>
  );
};

const ProfileRecoveryAlert: React.FC = () => {
  const { firebaseUser, account, profileLoadError, language, refreshUserData, logout } = useApp();
  if (!firebaseUser || account || !profileLoadError) return null;

  return (
    <div
      role="alert"
      className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 space-y-2.5"
    >
      <p>{profileLoadError.message}</p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void refreshUserData()}
          className="px-3 py-1.5 rounded-lg bg-[#FF305C] text-white text-[11px] font-semibold hover:bg-[#e11d48]"
        >
          {language === 'fa' ? 'تلاش مجدد' : 'Retry'}
        </button>
        <button
          type="button"
          onClick={() => void logout()}
          className="px-3 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-white text-[11px] font-semibold hover:opacity-90"
        >
          {language === 'fa' ? 'خروج' : 'Sign out'}
        </button>
      </div>
    </div>
  );
};

const AuthErrorAlert: React.FC<{
  errorDetail: GoogleAuthErrorDetail | null;
  language: string;
  prefillEmail?: string;
}> = ({ errorDetail, language, prefillEmail }) => {
  if (!errorDetail) return null;

  return (
    <div
      role="alert"
      className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 space-y-2"
    >
      <p>{errorDetail.message}</p>
      {errorDetail.isEmailAlreadyInUse && (
        <Link
          to="/login"
          state={prefillEmail ? { email: prefillEmail } : undefined}
          className="inline-block font-semibold text-[#FF305C] hover:underline"
        >
          {language === 'fa' ? 'رفتن به صفحه ورود' : 'Go to Sign In'}
        </Link>
      )}
      {errorDetail.isUnauthorizedDomain && errorDetail.unauthorizedHostname && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-950/5 dark:bg-white/5 px-2.5 py-1.5 font-mono text-[11px] text-zinc-900 dark:text-white">
          <span className="truncate">{errorDetail.unauthorizedHostname}</span>
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard?.writeText(errorDetail.unauthorizedHostname || '')
            }
            className="shrink-0 font-sans font-semibold text-[#FF305C] hover:underline"
          >
            {language === 'fa' ? 'کپی دامنه' : 'Copy domain'}
          </button>
        </div>
      )}
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { firebaseUser, account, language, registerWithEmail, clearLastAuthError } = useApp();
  const isFa = language === 'fa';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [birthDate, setBirthDate] = useState('1998-01-01');
  const [age18Confirmed, setAge18Confirmed] = useState(false);
  const [errorDetail, setErrorDetail] = useState<GoogleAuthErrorDetail | null>(null);
  const [loading, setLoading] = useState(false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const normalizedEmail = email.trim().toLowerCase();
    const resolvedName = displayName.trim() || deriveNameFromEmail(normalizedEmail);

    if (!normalizedEmail) {
      setErrorDetail({
        code: 'auth/missing-email',
        message: isFa ? 'لطفاً ایمیل خود را وارد کنید.' : 'Please enter your email address.',
      });
      return;
    }
    if (!EMAIL_RE.test(normalizedEmail)) {
      setErrorDetail({
        code: 'auth/invalid-email',
        message: isFa
          ? 'نشانی ایمیل معتبر نیست (مثال: name@gmail.com).'
          : 'Please enter a valid email address (e.g. name@gmail.com).',
      });
      return;
    }
    if (password.length < 6) {
      setErrorDetail({ code: 'auth/weak-password', message: t('errors.weakPassword') });
      return;
    }
    if (!isAdult18Plus(birthDate)) {
      setErrorDetail({ code: 'validation/under18', message: t('errors.under18') });
      return;
    }
    if (!age18Confirmed) {
      setErrorDetail({
        code: 'validation/age-confirm',
        message: isFa
          ? 'لطفاً تأیید کنید که حداقل ۱۸ سال دارید.'
          : 'Please confirm that you are at least 18 years old.',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await registerWithEmail({
        displayName: resolvedName,
        email: normalizedEmail,
        password,
        birthDate,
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

  return (
    <AuthLayout moodImage={socialTravelImg} moodAlt="Traveler portrait">
      <AuthModeTabs active="register" />

      <div className="space-y-1 text-center">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          {t('auth.registerTitle')}
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {isFa ? 'فقط در چند ثانیه عضو شوید.' : 'Create your account in seconds.'}
        </p>
      </div>

      <ProfileRecoveryAlert />
      <AuthErrorAlert
        errorDetail={errorDetail}
        language={language}
        prefillEmail={email.trim().toLowerCase()}
      />

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <div>
          <label
            htmlFor="reg-email"
            className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400"
          >
            {t('auth.email')}
          </label>
          <input
            id="reg-email"
            type="email"
            inputMode="email"
            required
            autoComplete="email"
            dir="ltr"
            placeholder="name@gmail.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearErrors();
            }}
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="reg-password"
            className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400"
          >
            {t('auth.password')}
          </label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              dir="ltr"
              placeholder={isFa ? 'حداقل ۶ کاراکتر' : 'At least 6 characters'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearErrors();
              }}
              className={`${inputClass} pe-11`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 end-0 px-3 flex items-center text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="reg-name"
              className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400"
            >
              {t('auth.displayName')}{' '}
              <span className="text-[10px] text-zinc-400 font-normal">
                ({isFa ? 'اختیاری' : 'optional'})
              </span>
            </label>
            <input
              id="reg-name"
              type="text"
              maxLength={60}
              autoComplete="name"
              placeholder={isFa ? 'نام شما' : 'Your name'}
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value);
                clearErrors();
              }}
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="reg-dob"
              className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400"
            >
              {t('auth.birthDate')}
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
              className={inputClass}
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer pt-0.5">
          <input
            type="checkbox"
            checked={age18Confirmed}
            onChange={(e) => {
              setAge18Confirmed(e.target.checked);
              clearErrors();
            }}
            className="w-4 h-4 rounded accent-[#FF305C] shrink-0"
          />
          <span>
            {isFa ? 'تأیید می‌کنم حداقل ۱۸ سال سن دارم.' : 'I confirm I am at least 18 years old.'}
          </span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-xl bg-[#FF305C] hover:bg-[#e11d48] text-white text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          <span>{loading ? t('common.loading') : t('auth.registerBtn')}</span>
        </button>
      </form>
    </AuthLayout>
  );
};

export const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { firebaseUser, account, language, loginWithEmail, clearLastAuthError } = useApp();
  const isFa = language === 'fa';
  const prefilledEmail = ((location.state as { email?: string } | null)?.email || '').trim();

  const [email, setEmail] = useState(prefilledEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorDetail, setErrorDetail] = useState<GoogleAuthErrorDetail | null>(null);
  const [loading, setLoading] = useState(false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorDetail({
        code: 'auth/missing-email',
        message: isFa ? 'لطفاً ایمیل خود را وارد کنید.' : 'Please enter your email address.',
      });
      return;
    }
    if (!EMAIL_RE.test(normalizedEmail)) {
      setErrorDetail({
        code: 'auth/invalid-email',
        message: isFa
          ? 'نشانی ایمیل معتبر نیست (مثال: name@gmail.com).'
          : 'Please enter a valid email address (e.g. name@gmail.com).',
      });
      return;
    }
    if (!password) {
      setErrorDetail({
        code: 'auth/missing-password',
        message: isFa ? 'لطفاً رمز عبور را وارد کنید.' : 'Please enter your password.',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await loginWithEmail({ email: normalizedEmail, password });
      if (res.ok && res.redirectTo) {
        navigate(res.redirectTo, { replace: true });
      } else if (res.error) {
        setErrorDetail(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout moodImage={socialEveningImg} moodAlt="Evening rooftop portrait">
      <AuthModeTabs active="login" />

      <div className="space-y-1 text-center">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          {t('auth.loginTitle')}
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {isFa ? 'ایمیل و رمز عبور خود را وارد کنید.' : 'Enter your email and password.'}
        </p>
      </div>

      <ProfileRecoveryAlert />
      <AuthErrorAlert errorDetail={errorDetail} language={language} />

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400"
          >
            {t('auth.email')}
          </label>
          <input
            id="login-email"
            type="email"
            inputMode="email"
            required
            autoComplete="email"
            dir="ltr"
            placeholder="name@gmail.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearErrors();
            }}
            className={inputClass}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              {t('auth.password')}
            </label>
            <Link
              to="/reset-password"
              className="text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-[#FF305C] font-medium"
            >
              {t('auth.forgotPassword')}
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              dir="ltr"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearErrors();
              }}
              className={`${inputClass} pe-11`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 end-0 px-3 flex items-center text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-xl bg-[#FF305C] hover:bg-[#e11d48] text-white text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors"
        >
          <LogIn className="w-4 h-4" />
          <span>{loading ? t('common.loading') : t('auth.loginBtn')}</span>
        </button>
      </form>
    </AuthLayout>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const { t } = useTranslation();
  const { language, sendResetPassword, clearLastAuthError } = useApp();
  const isFa = language === 'fa';

  const [email, setEmail] = useState('');
  const [errorDetail, setErrorDetail] = useState<GoogleAuthErrorDetail | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    clearLastAuthError();
  }, [clearLastAuthError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorDetail(null);
    clearLastAuthError();

    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalizedEmail)) {
      setErrorDetail({
        code: 'auth/invalid-email',
        message: isFa
          ? 'لطفاً یک نشانی ایمیل معتبر وارد کنید.'
          : 'Please enter a valid email address.',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await sendResetPassword(normalizedEmail);
      if (res.ok) {
        setSent(true);
      } else if (res.error) {
        setErrorDetail(res.error);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout moodImage={socialEveningImg} moodAlt="Reset password visual">
      <div className="space-y-1 text-center">
        <div className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#FF305C]">
          <KeyRound className="w-3.5 h-3.5" />
          <span>{t('auth.resetTitle')}</span>
        </div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">
          {t('auth.resetTitle')}
        </h1>
      </div>

      <AuthErrorAlert errorDetail={errorDetail} language={language} />

      {sent ? (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2 text-xs text-zinc-700 dark:text-zinc-300">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
            <CheckCircle2 className="w-5 h-5" />
            <span>{t('auth.resetSent')}</span>
          </div>
          <p>
            {isFa
              ? 'اگر ایمیل را در صندوق ورودی ندیدید، پوشه Spam / هرزنامه را بررسی کنید.'
              : 'If you do not see the email in your inbox, check your Spam or Junk folder.'}
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="reset-email"
              className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400"
            >
              {t('auth.email')}
            </label>
            <input
              id="reset-email"
              type="email"
              inputMode="email"
              required
              autoComplete="email"
              dir="ltr"
              placeholder="name@gmail.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errorDetail) setErrorDetail(null);
              }}
              className={inputClass}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-[#FF305C] hover:bg-[#e11d48] text-white text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Mail className="w-4 h-4" />
            <span>{loading ? t('common.loading') : t('auth.resetBtn')}</span>
          </button>
        </form>
      )}

      <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 text-center text-xs">
        <Link to="/login" className="text-[#FF305C] hover:underline font-semibold">
          {t('nav.login')}
        </Link>
      </div>
    </AuthLayout>
  );
};
