import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  beforeAuthStateChanged,
  isSignInWithEmailLink,
  onAuthStateChanged,
  onIdTokenChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import type {
  AccountSettings,
  LanguageCode,
  NotificationItem,
  UserAccount,
  UserPreferences,
  UserProfile,
} from '../types/nearme';
import {
  auth,
  ensureFirestoreDatabaseConfig,
  logFirebaseAuthError,
  testConnection,
  type FirebaseConnectionState,
} from '../services/firebase';
import {
  ensureUserRecords,
  getAccountSettings,
  getUserAccount,
  getUserPreferences,
  getUserProfile,
  updateAccountSettings,
} from '../services/profileService';
import { subscribeNotifications } from '../services/matchService';
import { subscribeConversations } from '../services/chatService';
import {
  formatGoogleAuthError,
  type GoogleAuthErrorDetail,
} from '../utils/authErrors';
import { isAdult18Plus } from '../utils/validation';
import { setAppLanguage } from '../i18n';
import i18n from '../i18n';

interface MatchCelebrationState {
  matchId: string;
  peerName: string;
  peerPhoto?: string;
}

interface MagicLinkSendResult {
  ok: boolean;
  email?: string;
  actionUrl?: string;
  error?: GoogleAuthErrorDetail;
}

interface MagicLinkCompleteResult {
  ok: boolean;
  needsEmail?: boolean;
  redirectTo?: '/nearby' | '/onboarding';
  error?: GoogleAuthErrorDetail;
}

interface PendingMagicLinkMeta {
  email: string;
  mode: 'login' | 'register';
  displayName?: string;
  birthDate?: string;
  sentAt: number;
}

const MAGIC_LINK_STORAGE_KEY = 'nearme_magic_link_pending';
const THEME_KEY = 'nearme_theme';

function savePendingMagicLink(meta: PendingMagicLinkMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MAGIC_LINK_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

function readPendingMagicLink(): PendingMagicLinkMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MAGIC_LINK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingMagicLinkMeta>;
    if (typeof parsed.email !== 'string' || !parsed.email.trim()) return null;
    return {
      email: parsed.email.trim().toLowerCase(),
      mode: parsed.mode === 'register' ? 'register' : 'login',
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined,
      birthDate: typeof parsed.birthDate === 'string' ? parsed.birthDate : undefined,
      sentAt: typeof parsed.sentAt === 'number' ? parsed.sentAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function clearPendingMagicLink(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(MAGIC_LINK_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

interface AppContextValue {
  firebaseUser: User | null;
  authLoading: boolean;
  firebaseStatus: FirebaseConnectionState;
  lastAuthError: GoogleAuthErrorDetail | null;
  profileLoadError: GoogleAuthErrorDetail | null;
  account: UserAccount | null;
  profile: UserProfile | null;
  preferences: UserPreferences | null;
  settings: AccountSettings | null;
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  unreadMessagesCount: number;
  language: LanguageCode;
  theme: 'dark' | 'light';
  isAdmin: boolean;
  matchCelebration: MatchCelebrationState | null;
  setMatchCelebration: (val: MatchCelebrationState | null) => void;
  changeLanguage: (lang: LanguageCode) => void;
  toggleTheme: () => void;
  refreshUserData: () => Promise<void>;
  sendMagicLink: (params: {
    email: string;
    mode: 'login' | 'register';
    displayName?: string;
    birthDate?: string;
  }) => Promise<MagicLinkSendResult>;
  completeMagicLinkSignIn: (
    emailOverride?: string,
    hrefOverride?: string
  ) => Promise<MagicLinkCompleteResult>;
  clearLastAuthError: () => void;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [firebaseStatus, setFirebaseStatus] = useState<FirebaseConnectionState>('checking');
  const [lastAuthError, setLastAuthError] = useState<GoogleAuthErrorDetail | null>(null);
  const [profileLoadError, setProfileLoadError] = useState<GoogleAuthErrorDetail | null>(null);

  const [account, setAccount] = useState<UserAccount | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [settings, setSettings] = useState<AccountSettings | null>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [matchCelebration, setMatchCelebration] = useState<MatchCelebrationState | null>(null);

  const [language, setLanguage] = useState<LanguageCode>(
    (i18n.language as LanguageCode) || 'en'
  );
  const languageRef = useRef<LanguageCode>(language);
  languageRef.current = language;
  const authFlowInFlightRef = useRef(false);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'dark';
  });

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_KEY, theme);
    }
  }, [theme]);

  useEffect(() => {
    const dbConfig = ensureFirestoreDatabaseConfig(
      import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID
    );
    if (!dbConfig.valid) {
      console.error(
        '[Firebase Firestore][config] Invalid database configuration:',
        dbConfig.issues
      );
      setFirebaseStatus('error');
      return;
    }
    console.info('[Firebase Firestore][config]', {
      projectId: dbConfig.projectId,
      configuredEnvDatabaseId: dbConfig.configuredEnvDatabaseId,
      databaseId: dbConfig.displayDatabaseId,
    });
    void testConnection().then((res) => setFirebaseStatus(res.state));
  }, []);

  const loadUserData = useCallback(
    async (options?: {
      allowAutoHeal?: boolean;
      birthDate?: string;
      displayName?: string;
    }): Promise<boolean> => {
      const currentUser = auth.currentUser;
      const uid = currentUser?.uid;
      if (!uid || !currentUser) {
        setAccount(null);
        setProfile(null);
        setPreferences(null);
        setSettings(null);
        setProfileLoadError(null);
        return true;
      }
      try {
        let [acc, prof, prefs, sett] = await Promise.all([
          getUserAccount(uid),
          getUserProfile(uid),
          getUserPreferences(uid),
          getAccountSettings(uid),
        ]);

        const missingCore = !acc || !prof || !prefs || !sett;
        if (missingCore && options?.allowAutoHeal !== false && !authFlowInFlightRef.current) {
          await ensureUserRecords({
            uid,
            displayName: options?.displayName || currentUser.displayName,
            email: currentUser.email,
            birthDate: options?.birthDate,
            emailVerified: currentUser.emailVerified,
            language: languageRef.current,
          });
          [acc, prof, prefs, sett] = await Promise.all([
            getUserAccount(uid),
            getUserProfile(uid),
            getUserPreferences(uid),
            getAccountSettings(uid),
          ]);
        }

        setAccount(acc);
        setProfile(prof);
        setPreferences(prefs);
        setSettings(sett);
        setProfileLoadError(null);
        if (sett?.preferredLanguage) {
          setLanguage(sett.preferredLanguage);
          setAppLanguage(sett.preferredLanguage);
        }
        if (sett?.theme) {
          setTheme(sett.theme);
        }
        return true;
      } catch (err) {
        logFirebaseAuthError('refreshUserData', err);
        setProfileLoadError(
          formatGoogleAuthError(
            err,
            languageRef.current,
            'Failed to load profile from Firestore',
            undefined,
            'emailLink'
          )
        );
        return false;
      }
    },
    []
  );

  const refreshUserData = useCallback(async (): Promise<void> => {
    await loadUserData();
  }, [loadUserData]);

  const sendMagicLink = useCallback(
    async (params: {
      email: string;
      mode: 'login' | 'register';
      displayName?: string;
      birthDate?: string;
    }): Promise<MagicLinkSendResult> => {
      setLastAuthError(null);
      setProfileLoadError(null);

      const normalizedEmail = params.email.trim().toLowerCase();
      const cleanName = params.displayName?.trim();
      const safeBirthDate =
        params.birthDate && isAdult18Plus(params.birthDate) ? params.birthDate : '1998-01-01';
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const actionUrl = `${origin}/auth/email-link`;

      try {
        auth.languageCode = languageRef.current || 'en';
        await sendSignInLinkToEmail(auth, normalizedEmail, {
          url: actionUrl,
          handleCodeInApp: true,
        });

        savePendingMagicLink({
          email: normalizedEmail,
          mode: params.mode,
          displayName: cleanName,
          birthDate: safeBirthDate,
          sentAt: Date.now(),
        });

        return { ok: true, email: normalizedEmail, actionUrl };
      } catch (err) {
        logFirebaseAuthError('sendMagicLink', err);
        const formatted = formatGoogleAuthError(
          err,
          languageRef.current,
          'Could not send sign-in link',
          undefined,
          'emailLink'
        );
        setLastAuthError(formatted);
        return { ok: false, error: formatted };
      }
    },
    []
  );

  const completeMagicLinkSignIn = useCallback(
    async (
      emailOverride?: string,
      hrefOverride?: string
    ): Promise<MagicLinkCompleteResult> => {
      const href =
        hrefOverride ?? (typeof window !== 'undefined' ? window.location.href : '');
      if (!href || !isSignInWithEmailLink(auth, href)) {
        const formatted = formatGoogleAuthError(
          Object.assign(new Error('auth/invalid-action-code'), {
            code: 'auth/invalid-action-code',
          }),
          languageRef.current,
          'Invalid or expired sign-in link',
          undefined,
          'emailLink'
        );
        setLastAuthError(formatted);
        return { ok: false, error: formatted };
      }

      const pending = readPendingMagicLink();
      const resolvedEmail = (emailOverride || pending?.email || '').trim().toLowerCase();
      if (!resolvedEmail) {
        return { ok: false, needsEmail: true };
      }

      if (authFlowInFlightRef.current) {
        return { ok: false };
      }

      setLastAuthError(null);
      setProfileLoadError(null);
      authFlowInFlightRef.current = true;

      try {
        const cred = await signInWithEmailLink(auth, resolvedEmail, href);

        const desiredName = pending?.displayName?.trim() || cred.user.displayName || '';
        if (desiredName.length >= 2 && cred.user.displayName !== desiredName) {
          await updateProfile(cred.user, { displayName: desiredName }).catch(() => {});
        }

        const { account: ensuredAccount } = await ensureUserRecords({
          uid: cred.user.uid,
          displayName: desiredName || cred.user.displayName,
          email: cred.user.email || resolvedEmail,
          birthDate: pending?.birthDate,
          emailVerified: true,
          language: languageRef.current,
        });

        clearPendingMagicLink();

        if (typeof window !== 'undefined') {
          window.history.replaceState({}, document.title, window.location.pathname);
        }

        await loadUserData({ allowAutoHeal: false });
        return {
          ok: true,
          redirectTo: ensuredAccount?.onboardingCompleted ? '/nearby' : '/onboarding',
        };
      } catch (err) {
        logFirebaseAuthError('completeMagicLinkSignIn', err);
        const formatted = formatGoogleAuthError(
          err,
          languageRef.current,
          'Failed to verify sign-in link',
          undefined,
          'emailLink'
        );
        // If we auto-used a cached email from localStorage and it didn't match the link,
        // let the user type the exact email instead of dead-ending on an error screen.
        if (
          !emailOverride &&
          pending?.email &&
          (formatted.code === 'auth/invalid-action-code' ||
            formatted.code === 'auth/invalid-email' ||
            formatted.code === 'auth/expired-action-code')
        ) {
          return { ok: false, needsEmail: true, error: formatted };
        }
        setLastAuthError(formatted);
        return { ok: false, error: formatted };
      } finally {
        authFlowInFlightRef.current = false;
      }
    },
    [loadUserData]
  );

  // Firebase Authentication state listeners (Email Link / Magic Link only)
  useEffect(() => {
    let active = true;

    auth
      .authStateReady()
      .then(() => {
        if (!active) return;
        console.info('[Firebase Auth][authStateReady]', {
          authenticated: Boolean(auth.currentUser),
          uid: auth.currentUser?.uid ?? null,
        });
      })
      .catch((err) => {
        logFirebaseAuthError('authStateReady', err);
      });

    const unsubBeforeAuth = beforeAuthStateChanged(
      auth,
      (pendingUser) => {
        console.info('[Firebase Auth][beforeAuthStateChanged]', {
          uid: pendingUser?.uid ?? null,
          email: pendingUser?.email ?? null,
        });
      },
      () => {
        console.warn('[Firebase Auth][beforeAuthStateChanged] aborted');
      }
    );

    const unsubAuthState = onAuthStateChanged(
      auth,
      async (user) => {
        if (!active) return;
        console.info('[Firebase Auth][onAuthStateChanged]', {
          authenticated: Boolean(user),
          uid: user?.uid ?? null,
          emailVerified: user?.emailVerified ?? false,
        });
        setFirebaseUser(user);
        if (user) {
          if (authFlowInFlightRef.current) {
            if (active) setAuthLoading(false);
            return;
          }
          const loaded = await loadUserData();
          if (active && loaded) {
            setLastAuthError(null);
          }
        } else {
          setAccount(null);
          setProfile(null);
          setPreferences(null);
          setSettings(null);
          setProfileLoadError(null);
          setNotifications([]);
          setUnreadMessagesCount(0);
        }
        if (active) setAuthLoading(false);
      },
      (authErr) => {
        logFirebaseAuthError('onAuthStateChanged', authErr);
        if (active) {
          setLastAuthError(
            formatGoogleAuthError(
              authErr,
              languageRef.current,
              'Authentication state error',
              undefined,
              'emailLink'
            )
          );
          setAuthLoading(false);
        }
      }
    );

    const unsubIdToken = onIdTokenChanged(
      auth,
      (user) => {
        console.info('[Firebase Auth][onIdTokenChanged]', {
          uid: user?.uid ?? null,
        });
      },
      (tokenErr) => {
        logFirebaseAuthError('onIdTokenChanged', tokenErr);
        if (active) {
          setLastAuthError(
            formatGoogleAuthError(
              tokenErr,
              languageRef.current,
              'Authentication token error',
              undefined,
              'emailLink'
            )
          );
        }
      }
    );

    return () => {
      active = false;
      unsubBeforeAuth();
      unsubAuthState();
      unsubIdToken();
    };
  }, [loadUserData]);

  useEffect(() => {
    if (!firebaseUser) return;
    const unsubNotifs = subscribeNotifications(firebaseUser.uid, (items) => {
      setNotifications(items);
    });
    const unsubConvs = subscribeConversations(firebaseUser.uid, (convs) => {
      let total = 0;
      for (const c of convs) {
        total += c.userA === firebaseUser.uid ? c.unreadA || 0 : c.unreadB || 0;
      }
      setUnreadMessagesCount(total);
    });
    return () => {
      unsubNotifs();
      unsubConvs();
    };
  }, [firebaseUser]);

  const clearLastAuthError = useCallback(() => {
    setLastAuthError(null);
  }, []);

  const changeLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguage(lang);
      setAppLanguage(lang);
      if (firebaseUser) {
        void updateAccountSettings(firebaseUser.uid, { preferredLanguage: lang }).catch(() => {});
      }
    },
    [firebaseUser]
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (firebaseUser) {
        void updateAccountSettings(firebaseUser.uid, { theme: next }).catch(() => {});
      }
      return next;
    });
  }, [firebaseUser]);

  const logout = useCallback(async () => {
    clearPendingMagicLink();
    await signOut(auth);
  }, []);

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;
  const isAdmin = Boolean(
    account?.role === 'admin' ||
      (firebaseUser?.email === 'mahmudkhanlimehrdad@gmail.com' && firebaseUser?.emailVerified)
  );

  return (
    <AppContext.Provider
      value={{
        firebaseUser,
        authLoading,
        firebaseStatus,
        lastAuthError,
        profileLoadError,
        account,
        profile,
        preferences,
        settings,
        notifications,
        unreadNotificationsCount,
        unreadMessagesCount,
        language,
        theme,
        isAdmin,
        matchCelebration,
        setMatchCelebration,
        changeLanguage,
        toggleTheme,
        refreshUserData,
        sendMagicLink,
        completeMagicLinkSignIn,
        clearLastAuthError,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
