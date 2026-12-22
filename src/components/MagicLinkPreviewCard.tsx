import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NearMeLogo } from './NearMeLogo';
import type { LanguageCode } from '../types/nearme';

interface MagicLinkPreviewCardProps {
  email: string;
  mode: 'login' | 'register';
  displayName?: string;
  language: LanguageCode;
  actionUrl: string;
  resending?: boolean;
  onResend: () => Promise<void>;
  onChangeEmail: () => void;
}

function getWebmailUrl(email: string): { label: string; href: string } | null {
  const domain = email.split('@')[1]?.toLowerCase() || '';
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    return { label: 'Gmail', href: 'https://mail.google.com/' };
  }
  if (
    domain === 'outlook.com' ||
    domain === 'hotmail.com' ||
    domain === 'live.com' ||
    domain === 'msn.com'
  ) {
    return { label: 'Outlook', href: 'https://outlook.live.com/mail/' };
  }
  if (domain === 'yahoo.com' || domain === 'ymail.com') {
    return { label: 'Yahoo Mail', href: 'https://mail.yahoo.com/' };
  }
  if (domain === 'icloud.com' || domain === 'me.com' || domain === 'mac.com') {
    return { label: 'iCloud Mail', href: 'https://www.icloud.com/mail' };
  }
  if (domain === 'proton.me' || domain === 'protonmail.com') {
    return { label: 'Proton Mail', href: 'https://mail.proton.me/' };
  }
  return null;
}

export const MagicLinkPreviewCard: React.FC<MagicLinkPreviewCardProps> = ({
  email,
  mode,
  displayName,
  language,
  actionUrl,
  resending = false,
  onResend,
  onChangeEmail,
}) => {
  const { t } = useTranslation();
  const isFa = language === 'fa';
  const [cooldown, setCooldown] = useState(60);

  useEffect(() => {
    setCooldown(60);
  }, [email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const webmail = getWebmailUrl(email);
  const handleResendClick = async () => {
    if (cooldown > 0 || resending) return;
    await onResend();
    setCooldown(60);
  };

  const greetingName = displayName?.trim();

  return (
    <div className="space-y-4">
      {/* Top success confirmation */}
      <div className="p-4 rounded-2xl bg-[#35C98A]/10 border border-[#35C98A]/30 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#35C98A]/20 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-5 h-5 text-[#35C98A]" />
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-bold text-[#35C98A]">
            {t('auth.magicLink.sentTitle')}
          </p>
          <p className="text-xs text-slate-600 dark:text-[#C5CCDB] leading-relaxed">
            {t('auth.magicLink.sentDesc', { email })}
          </p>
        </div>
      </div>

      {/* Branded NearMe Magic Link Preview Card */}
      <div className="rounded-3xl overflow-hidden border border-[#FF5277]/30 bg-gradient-to-br from-[#171C28] via-[#1B1F30] to-[#141724] shadow-2xl">
        {/* Top gradient bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#FF5277] via-[#D664B8] to-[#9B7BFF]" />

        {/* Simulated Email Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-white/[0.02]">
          <div className="flex items-center gap-3 min-w-0">
            <NearMeLogo size={32} showWordmark={false} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-sm font-bold text-white">NearMe</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#35C98A]">
                  <ShieldCheck className="w-3 h-3" />
                  {isFa ? 'تأییدشده' : 'Verified'}
                </span>
              </div>
              <p className="text-[11px] text-[#A7AFBF] truncate" dir="ltr">
                {email}
              </p>
            </div>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-medium text-[#FF8EAA] bg-[#FF5277]/15 px-2.5 py-1 rounded-full">
            <Sparkles className="w-3 h-3" />
            {t('auth.magicLink.previewBadge')}
          </span>
        </div>

        {/* Branded Email Body Preview */}
        <div className="p-6 text-center space-y-5 relative overflow-hidden">
          <div className="pointer-events-none absolute -top-16 start-1/2 -translate-x-1/2 w-56 h-56 rounded-full bg-[#FF5277]/15 blur-3xl" />

          <div className="relative space-y-3">
            <div className="flex justify-center">
              <NearMeLogo size={48} showWordmark />
            </div>

            <h2 className="font-display text-lg font-bold text-white leading-snug">
              {mode === 'register'
                ? isFa
                  ? greetingName
                    ? `سلام ${greetingName}، به NearMe خوش آمدید!`
                    : 'به NearMe خوش آمدید!'
                  : greetingName
                    ? `Welcome to NearMe, ${greetingName}!`
                    : 'Welcome to NearMe!'
                : t('auth.magicLink.previewSubject')}
            </h2>

            <p className="text-xs text-[#C5CCDB] leading-relaxed max-w-xs mx-auto">
              {t('auth.magicLink.previewBody')}
            </p>
          </div>

          {/* Styled Magic Link Button Preview */}
          <div className="relative py-1">
            <div className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-2xl bg-gradient-to-r from-[#FF5277] via-[#D664B8] to-[#9B7BFF] text-white text-sm font-bold shadow-lg shadow-[#FF5277]/25">
              <Sparkles className="w-4 h-4" />
              <span>{t('auth.magicLink.previewCta')}</span>
            </div>
          </div>

          {/* Clean Destination URL Display */}
          <div className="rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-[11px] font-mono text-[#A7AFBF] truncate" dir="ltr">
            {actionUrl}
          </div>

          <p className="text-[11px] text-[#8A94A8] flex items-center justify-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#9B7BFF] shrink-0" />
            <span>{t('auth.magicLink.securityHint')}</span>
          </p>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        {webmail && (
          <a
            href={webmail.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#FF5277] to-[#9B7BFF] text-white text-xs font-semibold hover:opacity-95 transition-opacity"
          >
            <Mail className="w-4 h-4" />
            <span>{t('auth.magicLink.openInbox', { provider: webmail.label })}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
        <button
          type="button"
          disabled={cooldown > 0 || resending}
          onClick={() => void handleResendClick()}
          className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-[#202737] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-white disabled:opacity-50 hover:bg-slate-200 dark:hover:bg-[#2a3347] transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
          <span>
            {cooldown > 0
              ? t('auth.magicLink.resendCountdown', { seconds: cooldown })
              : t('auth.magicLink.resendBtn')}
          </span>
        </button>
      </div>

      <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed space-y-1">
        <p className="font-semibold">{t('auth.magicLink.spamHint')}</p>
        <p className="opacity-90">
          {isFa
            ? 'فرستنده: firebaseapp.com با موضوع «Sign in to NearMe». در صورت مشاهده در هرزنامه، روی «گزارش کردن هرزنامه نبودن» بزنید تا ایمیل‌های بعدی مستقیم به صندوق ورودی بیایند.'
            : 'Sender: firebaseapp.com with subject “Sign in to NearMe”. If found in Spam, click “Report not spam” so future links go straight to your inbox.'}
        </p>
      </div>

      <div className="flex items-center justify-end gap-3 text-[11px] text-slate-500 dark:text-[#A7AFBF] pt-0.5">
        <button
          type="button"
          onClick={onChangeEmail}
          className="shrink-0 font-semibold text-[#FF5277] hover:underline"
        >
          {t('auth.magicLink.changeEmail')}
        </button>
      </div>
    </div>
  );
};
