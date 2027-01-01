import type { LanguageCode } from '../types/nearme';

export interface GoogleAuthErrorDetail {
  code: string;
  message: string;
  isIframePopupIssue?: boolean;
  isFirestoreRulesIssue?: boolean;
  isUnauthorizedDomain?: boolean;
  isEmailAlreadyInUse?: boolean;
  unauthorizedHostname?: string;
}

export interface FirebaseAuthErrorSummary {
  name: string;
  code: string;
  message: string;
  customData: unknown;
  isPopupClosedByUser: boolean;
  isUnauthorizedDomain: boolean;
  isPopupBlocked: boolean;
  isRecoverablePopupDismissal: boolean;
}

function unwrapFirestoreErrorMessage(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        return parsed.error.trim();
      }
    } catch {
      // Leave non-JSON strings untouched.
    }
  }
  return raw;
}

export function extractFirebaseAuthErrorDetails(err: unknown): FirebaseAuthErrorSummary {
  const errObj = (err && typeof err === 'object' ? err : {}) as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
    customData?: unknown;
  };
  const name = typeof errObj.name === 'string' ? errObj.name : 'Error';
  const code = typeof errObj.code === 'string' ? errObj.code : '';
  const rawMessage =
    typeof errObj.message === 'string'
      ? errObj.message
      : err instanceof Error
        ? err.message
        : String(err || '');
  const message = unwrapFirestoreErrorMessage(rawMessage);

  const isPopupClosedByUser =
    code === 'auth/popup-closed-by-user' || message.includes('auth/popup-closed-by-user');
  const isCancelledPopupRequest =
    code === 'auth/cancelled-popup-request' || message.includes('auth/cancelled-popup-request');

  return {
    name,
    code,
    message,
    customData: errObj.customData ?? null,
    isPopupClosedByUser,
    isUnauthorizedDomain:
      code === 'auth/unauthorized-domain' || message.includes('auth/unauthorized-domain'),
    isPopupBlocked: code === 'auth/popup-blocked' || message.includes('auth/popup-blocked'),
    isRecoverablePopupDismissal: isPopupClosedByUser || isCancelledPopupRequest,
  };
}

const EXPECTED_USER_AUTH_CODES = new Set([
  'auth/email-already-in-use',
  'auth/invalid-credential',
  'auth/invalid-login-credentials',
  'auth/wrong-password',
  'auth/user-not-found',
  'auth/invalid-email',
  'auth/weak-password',
  'auth/missing-email',
  'auth/missing-password',
  'auth/too-many-requests',
]);

export function getAuthLogSeverity(details: FirebaseAuthErrorSummary): 'warn' | 'error' {
  if (details.isRecoverablePopupDismissal || EXPECTED_USER_AUTH_CODES.has(details.code)) {
    return 'warn';
  }
  return 'error';
}

export function formatGoogleAuthError(
  err: unknown,
  language: LanguageCode,
  fallback: string,
  hostnameOverride?: string,
  authMethod: 'google' | 'email' | 'emailLink' = 'email'
): GoogleAuthErrorDetail {
  const isFa = language === 'fa';
  const details = extractFirebaseAuthErrorDetails(err);
  const { code, message: msg } = details;
  const host =
    hostnameOverride ?? (typeof window !== 'undefined' ? window.location.hostname : '');

  if (details.isUnauthorizedDomain) {
    return {
      code: code || 'auth/unauthorized-domain',
      isUnauthorizedDomain: true,
      unauthorizedHostname: host,
      message: isFa
        ? `دامنه فعلی (${host}) در Firebase مجاز نشده است. در Firebase Console به مسیر Authentication → Settings → Authorized domains بروید و دامنه ${host} را اضافه کنید.`
        : `Current domain (${host}) is not authorized in Firebase Console → Authentication → Settings → Authorized domains.`,
    };
  }
  if (
    code === 'auth/unauthorized-continue-uri' ||
    code === 'auth/invalid-continue-uri' ||
    code === 'auth/missing-continue-uri'
  ) {
    return {
      code,
      isUnauthorizedDomain: true,
      unauthorizedHostname: host,
      message: isFa
        ? `آدرس بازگشت (${host}) در Firebase مجاز نیست. در مسیر Authentication → Settings → Authorized domains دامنه ${host} را اضافه کنید.`
        : `The sign-in link domain (${host}) is not authorized. Add ${host} under Firebase Console → Authentication → Settings → Authorized domains.`,
    };
  }
  if (code === 'auth/operation-not-allowed' || msg.includes('auth/operation-not-allowed')) {
    if (authMethod === 'emailLink') {
      return {
        code: code || 'auth/operation-not-allowed',
        message: isFa
          ? 'ورود با لینک ایمیل (Email link / passwordless sign-in) در Firebase Console فعال نیست. در مسیر Authentication → Sign-in method → Email/Password گزینه Email link (passwordless sign-in) را فعال و Save کنید.'
          : 'Email link (passwordless sign-in) is disabled. Enable it under Firebase Console → Authentication → Sign-in method → Email/Password.',
      };
    }
    if (authMethod === 'email') {
      return {
        code: code || 'auth/operation-not-allowed',
        message: isFa
          ? 'ورود با ایمیل و رمز عبور در Firebase Console فعال نیست. در مسیر Authentication → Sign-in method گزینه Email/Password را فعال کنید.'
          : 'Email/Password sign-in is disabled. Enable Email/Password under Firebase Console → Authentication → Sign-in method.',
      };
    }
    return {
      code: code || 'auth/operation-not-allowed',
      message: isFa
        ? 'ورود با گوگل در Firebase Console فعال نیست. در مسیر Authentication → Sign-in method گزینه Google را فعال کنید.'
        : 'Google Sign-In is disabled. Enable Google under Firebase Console → Authentication → Sign-in method.',
    };
  }
  if (code === 'auth/email-already-in-use' || msg.includes('auth/email-already-in-use')) {
    return {
      code: code || 'auth/email-already-in-use',
      isEmailAlreadyInUse: true,
      message: isFa
        ? 'این ایمیل قبلاً ثبت‌نام شده است. از صفحه ورود با ایمیل و رمز عبور وارد شوید.'
        : 'This email is already registered. Please sign in with your email and password.',
    };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    msg.includes('auth/invalid-credential') ||
    msg.includes('auth/invalid-login-credentials')
  ) {
    return {
      code: code || 'auth/invalid-credential',
      message: isFa
        ? 'ایمیل یا رمز عبور نادرست است. دوباره بررسی کنید یا از بازیابی رمز عبور استفاده کنید.'
        : 'Invalid email or password. Please check your credentials or reset your password.',
    };
  }
  if (code === 'auth/user-disabled' || msg.includes('auth/user-disabled')) {
    return {
      code: code || 'auth/user-disabled',
      message: isFa
        ? 'این حساب کاربری غیرفعال شده است. با پشتیبانی تماس بگیرید.'
        : 'This account has been disabled. Please contact support.',
    };
  }
  if (code === 'auth/invalid-email' || msg.includes('auth/invalid-email')) {
    return {
      code: code || 'auth/invalid-email',
      message: isFa ? 'نشانی ایمیل معتبر نیست.' : 'Please enter a valid email address.',
    };
  }
  if (code === 'auth/missing-email' || msg.includes('auth/missing-email')) {
    return {
      code: code || 'auth/missing-email',
      message: isFa ? 'لطفاً نشانی ایمیل را وارد کنید.' : 'Please enter your email address.',
    };
  }
  if (code === 'auth/missing-password' || msg.includes('auth/missing-password')) {
    return {
      code: code || 'auth/missing-password',
      message: isFa ? 'لطفاً رمز عبور را وارد کنید.' : 'Please enter your password.',
    };
  }
  if (code === 'auth/weak-password' || msg.includes('auth/weak-password')) {
    return {
      code: code || 'auth/weak-password',
      message: isFa
        ? 'رمز عبور ضعیف است و باید حداقل ۶ کاراکتر باشد.'
        : 'Password is too weak and must be at least 6 characters.',
    };
  }
  if (code === 'auth/too-many-requests' || msg.includes('auth/too-many-requests')) {
    return {
      code: code || 'auth/too-many-requests',
      message: isFa
        ? 'تعداد تلاش‌ها زیاد بوده است. چند دقیقه دیگر دوباره امتحان کنید یا رمز عبور را بازیابی کنید.'
        : 'Too many attempts. Please wait a few minutes and try again or reset your password.',
    };
  }
  if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
    return {
      code,
      message: isFa
        ? 'لینک ارسالی منقضی یا نامعتبر است. لطفاً درخواست جدید ثبت کنید.'
        : 'This action link has expired or is invalid. Please request a new one.',
    };
  }
  if (code === 'auth/credential-already-in-use') {
    return {
      code,
      message: isFa
        ? 'این اطلاعات ورود قبلاً به حساب دیگری متصل شده است.'
        : 'These credentials are already linked to another account.',
    };
  }
  if (code === 'auth/requires-recent-login') {
    return {
      code,
      message: isFa
        ? 'برای انجام این عملیات باید دوباره وارد حساب خود شوید.'
        : 'Please sign in again to complete this action.',
    };
  }
  if (
    code === 'auth/quota-exceeded' ||
    msg.toLowerCase().includes('quota exceeded')
  ) {
    return {
      code: code || 'auth/quota-exceeded',
      message: isFa
        ? 'سهمیه موقت سرویس احراز هویت به پایان رسیده است. کمی بعد دوباره امتحان کنید.'
        : 'Authentication quota temporarily exceeded. Please try again later.',
    };
  }
  if (
    details.isPopupBlocked ||
    code === 'auth/internal-error' ||
    code === 'auth/web-storage-unsupported' ||
    msg.includes('auth/internal-error')
  ) {
    return {
      code: code || 'auth/popup-blocked',
      isIframePopupIssue: true,
      message: isFa
        ? 'پنجره ورود گوگل در پیش‌نمایش (iframe) مسدود شد یا کوکی/حافظه شخص ثالث در مرورگر محدود است. برای ورود بدون خطا صفحه را در تب جدید باز کنید یا Pop-up را مجاز کنید.'
        : 'Google sign-in popup was blocked or restricted inside the embedded preview. Open sign-in in a new tab or allow popups.',
    };
  }
  if (
    details.isPopupClosedByUser ||
    code === 'auth/cancelled-popup-request' ||
    msg.includes('popup-closed-by-user')
  ) {
    return {
      code: code || 'auth/popup-closed-by-user',
      isIframePopupIssue: true,
      message: isFa
        ? 'پنجره ورود گوگل پیش از تکمیل ورود بسته شد. اگر داخل پیش‌نمایش هستید، صفحه را در تب جدید باز کنید و دوباره تلاش کنید.'
        : 'The Google sign-in window closed before completing login. If you are in an embedded preview, try opening in a new tab.',
    };
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return {
      code,
      message: isFa
        ? 'این ایمیل قبلاً با روش ورود دیگری ثبت شده است. لطفاً با همان ایمیل و رمز عبور وارد شوید یا بازیابی رمز عبور را بزنید.'
        : 'An account already exists with this email using a different sign-in method. Please sign in or reset your password.',
    };
  }
  if (code === 'auth/network-request-failed' || msg.includes('auth/network-request-failed')) {
    return {
      code: code || 'auth/network-request-failed',
      message: isFa
        ? 'اتصال مرورگر به سرور احراز هویت گوگل (identitytoolkit.googleapis.com) برقرار نشد. VPN را بررسی/تعویض کنید یا صفحه را در حالت ناشناس (Incognito) بدون افزونه‌های مسدودکننده باز کنید.'
        : 'Your browser could not reach Google authentication (identitytoolkit.googleapis.com). Check or switch your VPN/proxy, or try Incognito without ad-blocker extensions.',
    };
  }
  if (msg.includes('Missing or insufficient permissions') || msg.includes('PERMISSION_DENIED')) {
    return {
      code: code || 'firestore/permission-denied',
      isFirestoreRulesIssue: true,
      message: isFa
        ? 'احراز هویت انجام شد، اما دسترسی Firestore هنوز باز نشده است. قوانین فایل firestore.rules را در Firebase Console → Firestore Database → Rules منتشر (Publish) کنید.'
        : 'Authentication succeeded, but Firestore blocked profile access. Publish firestore.rules in Firebase Console → Firestore Database → Rules.',
    };
  }
  if (msg.includes('No document to update') || msg.includes('NOT_FOUND')) {
    return {
      code: code || 'firestore/not-found',
      message: isFa
        ? 'اطلاعات اولیه پروفایل هنوز کامل نشده بود. صفحه را دوباره بارگذاری یا یک‌بار دیگر تلاش کنید.'
        : 'Your initial profile record was not ready yet. Please refresh and try again.',
    };
  }
  if (msg === 'errors.under18') {
    return {
      code: 'validation/under18',
      message: isFa
        ? 'برای استفاده از NearMe حداقل باید ۱۸ سال سن داشته باشید.'
        : 'You must be at least 18 years old to use NearMe.',
    };
  }
  return { code: code || 'auth/unknown', message: msg || fallback };
}
