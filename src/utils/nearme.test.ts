import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildAuthorizedContacts,
  buildContactGrantsPayload,
  calculateAge,
  calculateProfileCompletion,
  createDefaultContactInformation,
  isAdult18Plus,
  sanitizeAndValidateContact,
} from './validation';
import {
  computeApproxDistanceKm,
  deterministicRadarPosition,
  getNextRadiusSuggestions,
  isLocationExpired,
  quantizeCoordinates,
} from './geo';
import {
  computeCompatibility,
  formatCompatibilityReason,
  normalizeReasonKey,
} from './matchmaking';
import {
  formatLocalizedCurrency,
  formatLocalizedDate,
  isRTL,
  toJalali,
} from './localization';
import {
  verifyNearMeWebhookSignature,
  verifyStripeWebhookSignature,
  verifyWebhookRequest,
} from './payments';
import {
  extractFirebaseAuthErrorDetails,
  formatGoogleAuthError,
  getAuthLogSeverity,
} from './authErrors';
import {
  normalizeFirestoreDatabaseId,
  resolveFirebaseConfig,
  validateFirebaseAuthSetup,
  validateFirestoreDatabaseSetup,
} from './firebaseConfig';
import {
  decodeBase64UrlUtf8,
  encodeBase64UrlUtf8,
  encodeRawEmail,
  extractMessageMetadata,
  GMAIL_SCOPES,
  validateComposeDraft,
} from './gmail';
import { detectPWAEnvironment } from '../hooks/usePWAInstall';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import type { UserProfile } from '../types/nearme';

test('age validation enforces 18+ strictly', () => {
  const ref = new Date('2026-11-19T00:00:00Z');
  assert.equal(calculateAge('2008-11-19', ref), 18);
  assert.equal(isAdult18Plus('2008-11-19', ref), true);
  assert.equal(calculateAge('2008-11-20', ref), 17);
  assert.equal(isAdult18Plus('2008-11-20', ref), false);
  assert.equal(isAdult18Plus('invalid-date', ref), false);
});

test('contact sanitizer validates all 6 methods and blocks unsafe schemes', () => {
  assert.equal(sanitizeAndValidateContact('instagram', 'javascript:alert(1)').valid, false);
  assert.equal(sanitizeAndValidateContact('website', 'data:text/html,<script>').valid, false);
  assert.equal(sanitizeAndValidateContact('website', 'http://localhost:3000').valid, false);

  const ig = sanitizeAndValidateContact('instagram', '@nearme_official');
  assert.equal(ig.valid, true);
  assert.equal(ig.normalized, '@nearme_official');
  assert.equal(ig.externalUrl, 'https://instagram.com/nearme_official');

  const tg = sanitizeAndValidateContact('telegram', '@nearme_chat');
  assert.equal(tg.valid, true);
  assert.equal(tg.normalized, 'https://t.me/nearme_chat');

  const wa = sanitizeAndValidateContact('whatsapp', '+98 912 345 6789');
  assert.equal(wa.valid, true);
  assert.equal(wa.normalized, '+989123456789');
  assert.equal(wa.externalUrl, 'https://wa.me/989123456789');

  const web = sanitizeAndValidateContact('website', 'https://example.com');
  assert.equal(web.valid, true);

  const email = sanitizeAndValidateContact('email', 'User@Example.COM');
  assert.equal(email.valid, true);
  assert.equal(email.normalized, 'user@example.com');

  const mobile = sanitizeAndValidateContact('mobile', '+44 7700 900077');
  assert.equal(mobile.valid, true);
  assert.equal(mobile.normalized, '+447700900077');
});

test('default contact privacy is private and access control enforces owner/match/public/block', () => {
  const info = createDefaultContactInformation('owner1', 1);
  assert.equal(info.email.visibility, 'private');
  assert.equal(info.mobile.visibility, 'private');
  assert.equal(info.instagram.visibility, 'private');

  info.website = { value: 'https://example.com', visibility: 'public', enabled: true, updatedAt: 1 };
  info.telegram = { value: 'https://t.me/alice', visibility: 'matches', enabled: true, updatedAt: 1 };
  info.email = { value: 'alice@example.com', visibility: 'private', enabled: true, updatedAt: 1 };
  info.mobile = { value: '+989120001122', visibility: 'private', enabled: true, updatedAt: 1 };

  // Public stranger sees ONLY public website
  const strangerView = buildAuthorizedContacts(info, {
    viewerUid: 'stranger',
    ownerUid: 'owner1',
    isMutualMatch: false,
    isBlocked: false,
  });
  assert.deepEqual(strangerView, { website: 'https://example.com' });

  // Mutual match sees public + matches, NEVER private email/mobile
  const matchView = buildAuthorizedContacts(info, {
    viewerUid: 'matchUser',
    ownerUid: 'owner1',
    isMutualMatch: true,
    isBlocked: false,
  });
  assert.deepEqual(matchView, {
    website: 'https://example.com',
    telegram: 'https://t.me/alice',
  });

  // Revoking match immediately revokes telegram
  const unmatchView = buildAuthorizedContacts(info, {
    viewerUid: 'matchUser',
    ownerUid: 'owner1',
    isMutualMatch: false,
    isBlocked: false,
  });
  assert.deepEqual(unmatchView, { website: 'https://example.com' });

  // Blocked user sees nothing even if matched
  const blockedView = buildAuthorizedContacts(info, {
    viewerUid: 'matchUser',
    ownerUid: 'owner1',
    isMutualMatch: true,
    isBlocked: true,
  });
  assert.deepEqual(blockedView, {});

  // Grants payload never includes private fields
  const grants = buildContactGrantsPayload(info);
  assert.deepEqual(grants.publicGrant, { website: 'https://example.com/' });
  assert.deepEqual(grants.matchesGrant, { website: 'https://example.com/', telegram: 'https://t.me/alice' });
});

test('geo quantization prevents exact coordinate storage and radar obscures bearing', () => {
  const q = quantizeCoordinates(35.6892123, 51.3890123);
  assert.notEqual(q.approxLat, 35.6892123);
  assert.ok(q.geohash.length >= 6);

  const dist = computeApproxDistanceKm(35.6892, 51.389, 35.72, 51.42);
  assert.equal(typeof dist, 'number');
  assert.ok(dist >= 1);

  assert.equal(isLocationExpired(1000, 2000), true);
  assert.equal(isLocationExpired(5000, 2000), false);

  const pos1 = deterministicRadarPosition('user_abc', 5, 20);
  const pos2 = deterministicRadarPosition('user_abc', 5, 20);
  assert.deepEqual(pos1, pos2);
  assert.deepEqual(getNextRadiusSuggestions(5), [10, 20]);
});

test('matchmaking compatibility computes transparent reasons', () => {
  const viewer: UserProfile = {
    uid: 'u1',
    displayName: 'Sara',
    birthDate: '1997-04-10',
    age: 29,
    gender: 'woman',
    preferredGender: 'everyone',
    country: 'Iran',
    city: 'Tehran',
    biography: 'Love art and travel',
    interests: ['travel', 'music', 'photography'],
    hobbies: ['cycling'],
    languages: ['Persian', 'English'],
    relationshipGoals: 'serious',
    verificationStatus: 'verified',
    profileVisibility: 'public',
    accountStatus: 'active',
    createdAt: 1,
    updatedAt: 1,
  };

  const candidate: UserProfile = {
    ...viewer,
    uid: 'u2',
    displayName: 'Arman',
    gender: 'man',
    interests: ['travel', 'music', 'cinema'],
    languages: ['English', 'Turkish'],
  };

  const result = computeCompatibility(viewer, null, candidate, 4);
  assert.ok(result.score >= 50 && result.score <= 99);
  assert.ok(result.reasons.some((r) => r.key === 'matchmaking.reasons.sharedInterests'));
  assert.ok(calculateProfileCompletion(viewer, 1) >= 90);

  // Verify normalization & formatting never double-prefix matchmaking.reasons.*
  assert.equal(normalizeReasonKey('matchmaking.reasons.mutualPreference'), 'matchmaking.reasons.mutualPreference');
  assert.equal(normalizeReasonKey('mutualPreference'), 'matchmaking.reasons.mutualPreference');

  const dict: Record<string, string> = {
    'matchmaking.reasons.mutualPreference': 'تطابق دوطرفه معیارهای جستجو',
    'matchmaking.reasons.sharedInterests': 'هر دو به {{items}} علاقه دارید',
    'common.interestLabels.travel': 'سفر',
    'common.interestLabels.music': 'موسیقی',
  };
  const fakeT = (key: string, opts?: Record<string, unknown>) => {
    let val = dict[key] ?? (typeof opts?.defaultValue === 'string' ? opts.defaultValue : key);
    if (opts && typeof opts.items === 'string') {
      val = val.replace('{{items}}', opts.items);
    }
    return val;
  };
  assert.equal(
    formatCompatibilityReason({ key: 'matchmaking.reasons.mutualPreference' }, fakeT),
    'تطابق دوطرفه معیارهای جستجو'
  );
  assert.equal(
    formatCompatibilityReason({ key: 'matchmaking.reasons.sharedInterests', items: ['travel', 'music'] }, fakeT),
    'هر دو به سفر, موسیقی علاقه دارید'
  );
});

test('localization handles RTL/LTR, Jalali calendar, and 6-language formatting', () => {
  assert.equal(isRTL('fa'), true);
  assert.equal(isRTL('ar'), true);
  assert.equal(isRTL('en'), false);
  assert.equal(isRTL('tr'), false);
  assert.equal(isRTL('zh-CN'), false);
  assert.equal(isRTL('zh-TW'), false);

  const jalali = toJalali(new Date(2026, 2, 21)); // March 21, 2026 -> 1 Farvardin 1405
  assert.deepEqual(jalali, { year: 1405, month: 1, day: 1 });

  const faDate = formatLocalizedDate(new Date(2026, 2, 21), 'fa');
  assert.ok(faDate.includes('فروردین'));

  const usd = formatLocalizedCurrency(19.99, 'en');
  assert.ok(usd.includes('19.99'));
});

test('payment webhook verification validates custom HMAC and Stripe timestamped signatures', () => {
  const secret = 'test_webhook_secret_1234567890';
  const payload = Buffer.from(JSON.stringify({ event: 'checkout.completed', uid: 'u1' }));

  const customSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  assert.equal(verifyNearMeWebhookSignature(payload, customSig, secret), true);
  assert.equal(verifyNearMeWebhookSignature(payload, 'bad_sig', secret), false);

  const ts = 1795000000;
  const stripeSig = crypto.createHmac('sha256', secret).update(`${ts}.${payload.toString('utf8')}`).digest('hex');
  const stripeHeader = `t=${ts},v1=${stripeSig}`;
  assert.equal(verifyStripeWebhookSignature(payload, stripeHeader, secret, ts + 30), true);
  assert.equal(verifyStripeWebhookSignature(payload, stripeHeader, secret, ts + 999), false);

  assert.deepEqual(
    verifyWebhookRequest(payload, { stripeSignature: stripeHeader }, secret, ts + 10),
    { valid: true, provider: 'stripe' }
  );
  assert.deepEqual(
    verifyWebhookRequest(payload, { nearmeSignature: customSig }, secret),
    { valid: true, provider: 'custom' }
  );
  assert.equal(verifyWebhookRequest(payload, {}, secret).valid, false);
});

test('Firebase Auth error parser captures popup-closed-by-user, unauthorized-domain, and Firestore rules denials', () => {
  const popupClosedErr = Object.assign(new Error('Firebase: Error (auth/popup-closed-by-user).'), {
    code: 'auth/popup-closed-by-user',
    customData: { appName: '[DEFAULT]' },
  });
  const popupDetails = extractFirebaseAuthErrorDetails(popupClosedErr);
  assert.equal(popupDetails.code, 'auth/popup-closed-by-user');
  assert.equal(popupDetails.isPopupClosedByUser, true);
  assert.equal(popupDetails.isRecoverablePopupDismissal, true);
  assert.equal(getAuthLogSeverity(popupDetails), 'warn');
  assert.equal(popupDetails.isUnauthorizedDomain, false);
  const formattedPopup = formatGoogleAuthError(popupClosedErr, 'fa', 'fallback');
  assert.equal(formattedPopup.code, 'auth/popup-closed-by-user');
  assert.equal(formattedPopup.isIframePopupIssue, true);

  const domainErr = Object.assign(new Error('Firebase: Error (auth/unauthorized-domain).'), {
    code: 'auth/unauthorized-domain',
  });
  const domainDetails = extractFirebaseAuthErrorDetails(domainErr);
  assert.equal(domainDetails.code, 'auth/unauthorized-domain');
  assert.equal(domainDetails.isUnauthorizedDomain, true);
  assert.equal(domainDetails.isRecoverablePopupDismissal, false);
  assert.equal(getAuthLogSeverity(domainDetails), 'error');
  const formattedDomain = formatGoogleAuthError(domainErr, 'en', 'fallback', 'nearme-8f5.pages.dev');
  assert.equal(formattedDomain.code, 'auth/unauthorized-domain');
  assert.equal(formattedDomain.isUnauthorizedDomain, true);
  assert.equal(formattedDomain.unauthorizedHostname, 'nearme-8f5.pages.dev');
  assert.ok(formattedDomain.message.includes('nearme-8f5.pages.dev'));

  const emailDisabled = formatGoogleAuthError(
    Object.assign(new Error('auth/operation-not-allowed'), { code: 'auth/operation-not-allowed' }),
    'fa',
    'fallback',
    undefined,
    'email'
  );
  assert.ok(emailDisabled.message.includes('Email/Password'));

  const rulesErr = new Error('Missing or insufficient permissions.');
  const formattedRules = formatGoogleAuthError(rulesErr, 'fa', 'fallback');
  assert.equal(formattedRules.isFirestoreRulesIssue, true);

  const wrappedRulesErr = new Error(JSON.stringify({ error: 'PERMISSION_DENIED: Missing or insufficient permissions.', path: 'users/u1' }));
  const formattedWrapped = formatGoogleAuthError(wrappedRulesErr, 'fa', 'fallback');
  assert.equal(formattedWrapped.isFirestoreRulesIssue, true);

  const invalidLogin = formatGoogleAuthError(
    Object.assign(new Error('auth/invalid-login-credentials'), { code: 'auth/invalid-login-credentials' }),
    'fa',
    'fallback',
    undefined,
    'email'
  );
  assert.equal(invalidLogin.code, 'auth/invalid-login-credentials');
  assert.ok(invalidLogin.message.includes('رمز عبور'));

  const disabledErr = formatGoogleAuthError(
    Object.assign(new Error('auth/user-disabled'), { code: 'auth/user-disabled' }),
    'en',
    'fallback',
    undefined,
    'email'
  );
  assert.ok(disabledErr.message.includes('disabled'));

  const dupEmail = formatGoogleAuthError(
    Object.assign(new Error('auth/email-already-in-use'), { code: 'auth/email-already-in-use' }),
    'fa',
    'fallback',
    undefined,
    'email'
  );
  assert.equal(dupEmail.isEmailAlreadyInUse, true);

  const missingPw = formatGoogleAuthError(
    Object.assign(new Error('auth/missing-password'), { code: 'auth/missing-password' }),
    'fa',
    'fallback',
    undefined,
    'email'
  );
  assert.equal(missingPw.code, 'auth/missing-password');

  const notFound = formatGoogleAuthError(
    new Error(JSON.stringify({ error: 'No document to update: profiles/u1' })),
    'fa',
    'fallback'
  );
  assert.equal(notFound.code, 'firestore/not-found');

  const emailLinkDisabled = formatGoogleAuthError(
    Object.assign(new Error('auth/operation-not-allowed'), { code: 'auth/operation-not-allowed' }),
    'fa',
    'fallback',
    undefined,
    'emailLink'
  );
  assert.ok(emailLinkDisabled.message.includes('Email link'));

  const continueUriErr = formatGoogleAuthError(
    Object.assign(new Error('auth/unauthorized-continue-uri'), { code: 'auth/unauthorized-continue-uri' }),
    'fa',
    'fallback',
    'nearme-8f5.pages.dev',
    'emailLink'
  );
  assert.equal(continueUriErr.isUnauthorizedDomain, true);
  assert.ok(continueUriErr.message.includes('nearme-8f5.pages.dev'));
});

test('Firebase credentials resolve from firebase-applet-config.json with valid authDomain', () => {
  const configuredDbId =
    (firebaseAppletConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '';
  const resolved = resolveFirebaseConfig(firebaseAppletConfig, {
    VITE_FIREBASE_PROJECT_ID: 'stale-project-id',
    VITE_FIREBASE_AUTH_DOMAIN: 'stale-project.firebaseapp.com',
    VITE_FIREBASE_FIRESTORE_DATABASE_ID: '(default)',
  });
  assert.equal(resolved.projectId, firebaseAppletConfig.projectId);
  assert.equal(resolved.authDomain, firebaseAppletConfig.authDomain);
  assert.equal(resolved.apiKey, firebaseAppletConfig.apiKey);
  assert.equal(resolved.appId, firebaseAppletConfig.appId);
  assert.equal(resolved.firestoreDatabaseId, configuredDbId);

  const normalized = resolveFirebaseConfig(
    { ...firebaseAppletConfig, projectId: 'remixed-project-id', authDomain: '' },
    {
      VITE_FIREBASE_PROJECT_ID: 'custom-project',
      VITE_FIREBASE_AUTH_DOMAIN: 'https://custom-project.firebaseapp.com/',
    }
  );
  assert.equal(normalized.projectId, 'custom-project');
  assert.equal(normalized.authDomain, 'custom-project.firebaseapp.com');

  const validSetup = validateFirebaseAuthSetup(resolved, firebaseAppletConfig);
  assert.equal(validSetup.valid, true);
  assert.deepEqual(validSetup.issues, []);

  const mismatchedSetup = validateFirebaseAuthSetup(
    { ...resolved, authDomain: 'wrong-project.firebaseapp.com' },
    firebaseAppletConfig
  );
  assert.equal(mismatchedSetup.valid, false);
  assert.ok(mismatchedSetup.issues[0].includes(firebaseAppletConfig.authDomain));

  assert.equal(normalizeFirestoreDatabaseId('(default)'), '');
  assert.equal(normalizeFirestoreDatabaseId('"(default)"'), '');
  assert.equal(normalizeFirestoreDatabaseId('custom-db'), 'custom-db');

  const dbCheck = validateFirestoreDatabaseSetup(
    '(default)',
    { projectId: resolved.projectId },
    firebaseAppletConfig
  );
  assert.equal(dbCheck.valid, true);
  assert.equal(dbCheck.sdkDatabaseId, configuredDbId);
  assert.equal(dbCheck.displayDatabaseId, configuredDbId || '(default)');

  const badDbCheck = validateFirestoreDatabaseSetup(
    'bad db',
    { projectId: resolved.projectId },
    { ...firebaseAppletConfig, firestoreDatabaseId: '' }
  );
  assert.equal(badDbCheck.valid, false);
});

test('Gmail utilities include all 14 scopes, encode UTF-8 MIME messages, parse metadata, and validate drafts', () => {
  assert.equal(GMAIL_SCOPES.length, 14);
  assert.ok(GMAIL_SCOPES.includes('https://mail.google.com/'));
  assert.ok(GMAIL_SCOPES.includes('https://www.googleapis.com/auth/gmail.send'));
  assert.ok(GMAIL_SCOPES.includes('https://www.googleapis.com/auth/gmail.readonly'));
  assert.ok(GMAIL_SCOPES.includes('https://www.googleapis.com/auth/gmail.settings.sharing'));

  const encodedRaw = encodeRawEmail({
    to: 'friend@example.com',
    subject: 'سلام از NearMe',
    body: 'متن پیام آزمایشی\nخط دوم',
  });
  assert.ok(!encodedRaw.includes('+'));
  assert.ok(!encodedRaw.includes('/'));
  assert.ok(!encodedRaw.includes('='));

  const decodedRaw = decodeBase64UrlUtf8(encodedRaw);
  assert.ok(decodedRaw.includes('To: friend@example.com'));
  assert.ok(decodedRaw.includes('Subject: =?UTF-8?B?'));
  assert.ok(decodedRaw.includes('متن پیام آزمایشی\r\nخط دوم'));

  const summary = extractMessageMetadata({
    id: 'msg-1',
    threadId: 'thr-1',
    labelIds: ['INBOX', 'UNREAD'],
    snippet: 'Preview snippet',
    payload: {
      headers: [
        { name: 'Subject', value: 'Welcome to NearMe' },
        { name: 'From', value: 'Alice <alice@example.com>' },
        { name: 'To', value: 'me@example.com' },
        { name: 'Date', value: 'Thu, 19 Nov 2026 10:00:00 +0000' },
      ],
      parts: [
        {
          mimeType: 'text/plain',
          body: { data: encodeBase64UrlUtf8('Hello from Gmail!') },
        },
      ],
    },
  });
  assert.equal(summary.id, 'msg-1');
  assert.equal(summary.isUnread, true);
  assert.equal(summary.subject, 'Welcome to NearMe');
  assert.equal(summary.from, 'Alice <alice@example.com>');
  assert.equal(summary.bodyText, 'Hello from Gmail!');

  assert.deepEqual(
    validateComposeDraft({ to: 'bad-email', subject: 'Hi', body: 'Hello' }),
    { valid: false, reason: 'invalidEmail' }
  );
  assert.deepEqual(
    validateComposeDraft({ to: 'a@b.com', subject: '  ', body: 'Hello' }),
    { valid: false, reason: 'missingSubject' }
  );
  assert.deepEqual(
    validateComposeDraft({ to: 'a@b.com', subject: 'Hi', body: '' }),
    { valid: false, reason: 'missingBody' }
  );
  assert.deepEqual(
    validateComposeDraft({ to: 'a@b.com', subject: 'Hi', body: 'Hello!' }),
    { valid: true }
  );
});

test('PWA environment detector identifies iOS, modern iPadOS, Android, Desktop, and iframe contexts', () => {
  assert.deepEqual(
    detectPWAEnvironment('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5, false),
    { isIOS: true, isAndroid: false, isInIframe: false }
  );
  assert.deepEqual(
    detectPWAEnvironment('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, true),
    { isIOS: true, isAndroid: false, isInIframe: true }
  );
  assert.deepEqual(
    detectPWAEnvironment('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 5, false),
    { isIOS: false, isAndroid: true, isInIframe: false }
  );
  assert.deepEqual(
    detectPWAEnvironment('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, true),
    { isIOS: false, isAndroid: false, isInIframe: true }
  );
});



