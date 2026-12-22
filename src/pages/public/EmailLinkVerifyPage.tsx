import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Mail, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isSignInWithEmailLink } from 'firebase/auth';
import { auth } from '../../services/firebase';
import { useApp } from '../../contexts/AppContext';
import { NearMeLogo, NearMeSpinner } from '../../components/NearMeLogo';
import { LanguageSelector } from '../../components/LanguageSelector';
import { OfflineIndicator } from '../../components/PWAInstallButton';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const EmailLinkVerifyPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { language, firebaseUser, account, authLoading, completeMagicLinkSignIn } = useApp();
  const isFa = language === 'fa';

  const [status, setStatus] = useState<'verifying' | 'needsEmail' | 'success' | 'error'>(
    'verifying'
  );
  const [emailInput, setEmailInput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const attemptedRef = useRef(false);

  useEffect(() => {
    const currentHref = window.location.href;
    const hasMagicLink = isSignInWithEmailLink(auth, currentHref);

    if (!hasMagicLink) {
      if (authLoading) return;
      if (firebaseUser && account) {
        navigate(account.onboardingCompleted ? '/nearby' : '/onboarding', { replace: true });
        return;
      }
      setStatus('error');
      setErrorMessage(t('auth.magicLink.invalidLink'));
      return;
    }

    if (attemptedRef.current) return;
    attemptedRef.current = true;

    void completeMagicLinkSignIn(undefined, currentHref).then((res) => {
      if (res.ok && res.redirectTo) {
        setStatus('success');
        window.setTimeout(() => {
          navigate(res.redirectTo || '/onboarding', { replace: true });
        }, 900);
        return;
      }
      if (res.needsEmail) {
        setStatus('needsEmail');
        if (res.error?.message) {
          setErrorMessage(
            isFa
              ? 'لینک با ایمیل ذخیره‌شده در این مرورگر مطابقت نداشت. ایمیلی که لینک به آن ارسال شده را وارد کنید.'
              : 'This link did not match the saved email in this browser. Please enter the email address it was sent to.'
          );
        }
        return;
      }
      setStatus('error');
      setErrorMessage(res.error?.message || t('auth.magicLink.invalidLink'));
    });
  }, [account, authLoading, completeMagicLinkSignIn, firebaseUser, isFa, navigate, t]);

  const handleConfirmEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = emailInput.trim().toLowerCase();
    if (!EMAIL_RE.test(normalized)) {
      setErrorMessage(
        isFa ? 'لطفاً یک نشانی ایمیل معتبر وارد کنید.' : 'Please enter a valid email address.'
      );
      return;
    }
    setErrorMessage('');
    setSubmitting(true);
    try {
      const res = await completeMagicLinkSignIn(normalized, window.location.href);
      if (res.ok && res.redirectTo) {
        setStatus('success');
        window.setTimeout(() => {
          navigate(res.redirectTo || '/onboarding', { replace: true });
        }, 900);
        return;
      }
      const errCode = res.error?.code;
      if (errCode === 'auth/expired-action-code') {
        setStatus('error');
      } else {
        // Keep the email confirmation input open so users can fix typos and retry.
        setStatus('needsEmail');
      }
      setErrorMessage(
        res.error?.message ||
          (isFa
            ? 'این ایمیل با لینک مطابقت ندارد یا لینک منقضی شده است.'
            : 'This email does not match the link or the link has expired.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-[#0D1018] text-slate-900 dark:text-white flex flex-col">
      <header className="h-16 px-6 max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <Link to="/">
          <NearMeLogo />
        </Link>
        <LanguageSelector compact />
      </header>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl overflow-hidden bg-white dark:bg-[#171C28] border border-slate-200 dark:border-white/10 shadow-2xl">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#FF5277] via-[#D664B8] to-[#9B7BFF]" />

          <div className="p-7 sm:p-9 text-center space-y-6 relative overflow-hidden">
            <div className="pointer-events-none absolute -top-20 start-1/2 -translate-x-1/2 w-56 h-56 rounded-full bg-[#FF5277]/15 blur-3xl" />

            <div className="relative flex justify-center">
              <NearMeLogo size={48} showWordmark />
            </div>

            {status === 'verifying' && (
              <div className="relative space-y-3 py-2">
                <NearMeSpinner />
                <h1 className="font-display text-xl font-bold">
                  {t('auth.magicLink.verifyingTitle')}
                </h1>
                <p className="text-xs text-slate-500 dark:text-[#A7AFBF]">
                  {t('auth.magicLink.verifyingDesc')}
                </p>
              </div>
            )}

            {status === 'needsEmail' && (
              <form onSubmit={handleConfirmEmail} noValidate className="relative space-y-4 text-start">
                <div className="text-center space-y-2">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-[#9B7BFF]/15 flex items-center justify-center">
                    <Mail className="w-6 h-6 text-[#9B7BFF]" />
                  </div>
                  <h1 className="font-display text-xl font-bold">
                    {t('auth.magicLink.confirmEmailTitle')}
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-[#A7AFBF] leading-relaxed">
                    {t('auth.magicLink.confirmEmailDesc')}
                  </p>
                </div>

                {errorMessage && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-[#F05265]/15 border border-[#F05265]/30 text-xs text-[#F05265]"
                  >
                    {errorMessage}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="verify-email"
                    className="block text-xs font-medium mb-1.5 text-slate-600 dark:text-[#A7AFBF]"
                  >
                    {t('auth.email')}
                  </label>
                  <input
                    id="verify-email"
                    type="email"
                    required
                    autoComplete="email"
                    dir="ltr"
                    placeholder="name@example.com"
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF5277]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#FF5277] to-[#9B7BFF] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-opacity"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {submitting ? t('common.loading') : t('auth.magicLink.confirmEmailBtn')}
                  </span>
                </button>
              </form>
            )}

            {status === 'success' && (
              <div className="relative space-y-3 py-4">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-[#35C98A]/15 flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8 text-[#35C98A]" />
                </div>
                <h1 className="font-display text-xl font-bold text-[#35C98A]">
                  {t('auth.magicLink.verifiedTitle')}
                </h1>
                <p className="text-xs text-slate-500 dark:text-[#A7AFBF]">
                  {t('auth.magicLink.verifiedDesc')}
                </p>
              </div>
            )}

            {status === 'error' && (
              <div className="relative space-y-4 py-2">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-[#F05265]/15 flex items-center justify-center">
                  <AlertCircle className="w-7 h-7 text-[#F05265]" />
                </div>
                <h1 className="font-display text-xl font-bold">
                  {t('auth.magicLink.errorTitle')}
                </h1>
                <p className="text-xs text-[#F05265] leading-relaxed">{errorMessage}</p>
                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <Link
                    to="/login"
                    className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#FF5277] to-[#9B7BFF] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
                  >
                    {t('auth.magicLink.requestNewBtn')}
                  </Link>
                  <Link
                    to="/register"
                    className="flex-1 py-3 px-4 rounded-xl bg-slate-100 dark:bg-[#202737] text-sm font-medium hover:bg-slate-200 dark:hover:bg-[#2a3347] transition-colors"
                  >
                    {t('auth.registerBtn')}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
      <OfflineIndicator />
    </div>
  );
};
