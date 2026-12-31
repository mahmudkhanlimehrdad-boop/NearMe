import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  beforeAuthStateChanged,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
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

interface AuthActionResult {
  ok: boolean;
  redirectTo?: '/nearby' | '/onboarding';
  error?: GoogleAuthErrorDetail;
}

const THEME_KEY = 'nearme_theme';

async function retryOnNetworkError<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
    const msg = err instanceof Error ? err.message : String(err || '');
    if (code === 'auth/network-request-failed' || msg.includes('auth/network-request-failed')) {
      await new Promise((resolve) => setTimeout(resolve, 700));
      return await fn();
    }
    throw err;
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
  registerWithEmail: (params: {
    displayName: string;
    email: string;
    password: string;
    birthDate: string;
  }) => Promise<AuthActionResult>;
  loginWithEmail: (params: {
    email: string;
    password: string;
  }) => Promise<AuthActionResult>;
  sendResetPassword: (email: string) => Promise<AuthActionResult>;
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
    let active = true;
    const checkConnection = () => {
      void testConnection().then((res) => {
        if (active) setFirebaseStatus(res.state);
      });
    };
    checkConnection();
    window.addEventListener('online', checkConnection);
    return () => {
      active = false;
      window.removeEventListener('online', checkConnection);
    };
  }, []);

  const loadUserData = useCallback(
    async (options?: {
      allowAutoHeal?: boolean;
      birthDate?: string;
      displayName?: string;
    }): Promise<{ ok: boolean; account: UserAccount | null }> => {
      const currentUser = auth.currentUser;
      const uid = currentUser?.uid;
      if (!uid || !currentUser) {
        setAccount(null);
        setProfile(null);
        setPreferences(null);
        setSettings(null);
        setProfileLoadError(null);
        return { ok: true, account: null };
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
        return { ok: true, account: acc };
      } catch (err) {
        logFirebaseAuthError('refreshUserData', err);
        setProfileLoadError(
          formatGoogleAuthError(
            err,
            languageRef.current,
            'Failed to load profile from Firestore',
            undefined,
            'email'
          )
        );
        return { ok: false, account: null };
      }
    },
    []
  );

  const refreshUserData = useCallback(async (): Promise<void> => {
    await loadUserData();
  }, [loadUserData]);

  const registerWithEmail = useCallback(
    async (params: {
      displayName: string;
      email: string;
      password: string;
      birthDate: string;
    }): Promise<AuthActionResult> => {
      setLastAuthError(null);
      setProfileLoadError(null);

      const emailPrefix = params.email.trim().split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
      const rawName = params.displayName.trim() || emailPrefix;
      const cleanName = rawName.length >= 2 ? rawName.slice(0, 60) : 'NearMe User';
      const normalizedEmail = params.email.trim().toLowerCase();
      if (!isAdult18Plus(params.birthDate)) {
        const formatted = formatGoogleAuthError(
          new Error('errors.under18'),
          languageRef.current,
          'You must be at least 18 years old.',
          undefined,
          'email'
        );
        setLastAuthError(formatted);
        return { ok: false, error: formatted };
      }

      authFlowInFlightRef.current = true;
      try {
        const cred = await retryOnNetworkError(() =>
          createUserWithEmailAndPassword(auth, normalizedEmail, params.password)
        );

        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});

        const { account: ensuredAccount } = await ensureUserRecords({
          uid: cred.user.uid,
          displayName: cleanName,
          email: cred.user.email || normalizedEmail,
          birthDate: params.birthDate,
          emailVerified: cred.user.emailVerified,
          language: languageRef.current,
        });

        await loadUserData({ allowAutoHeal: false });
        return {
          ok: true,
          redirectTo: ensuredAccount?.onboardingCompleted ? '/nearby' : '/onboarding',
        };
      } catch (err) {
        logFirebaseAuthError('registerWithEmail', err);
        const formatted = formatGoogleAuthError(
          err,
          languageRef.current,
          'Could not create your account',
          undefined,
          'email'
        );
        if (auth.currentUser && formatted.isFirestoreRulesIssue) {
          setProfileLoadError(formatted);
        }
        setLastAuthError(formatted);
        return { ok: false, error: formatted };
      } finally {
        authFlowInFlightRef.current = false;
      }
    },
    [loadUserData]
  );

  const loginWithEmail = useCallback(
    async (params: { email: string; password: string }): Promise<AuthActionResult> => {
      setLastAuthError(null);
      setProfileLoadError(null);

      const normalizedEmail = params.email.trim().toLowerCase();
      authFlowInFlightRef.current = true;
      try {
        const cred = await retryOnNetworkError(() =>
          signInWithEmailAndPassword(auth, normalizedEmail, params.password)
        );

        const { account: ensuredAccount } = await ensureUserRecords({
          uid: cred.user.uid,
          displayName: cred.user.displayName,
          email: cred.user.email || normalizedEmail,
          emailVerified: cred.user.emailVerified,
          language: languageRef.current,
        });

        const loaded = await loadUserData({ allowAutoHeal: false });
        const finalAccount = loaded.account || ensuredAccount;
        return {
          ok: true,
          redirectTo: finalAccount?.onboardingCompleted ? '/nearby' : '/onboarding',
        };
      } catch (err) {
        logFirebaseAuthError('loginWithEmail', err);
        const formatted = formatGoogleAuthError(
          err,
          languageRef.current,
          'Could not sign in',
          undefined,
          'email'
        );
        if (auth.currentUser && formatted.isFirestoreRulesIssue) {
          setProfileLoadError(formatted);
        }
        setLastAuthError(formatted);
        return { ok: false, error: formatted };
      } finally {
        authFlowInFlightRef.current = false;
      }
    },
    [loadUserData]
  );

  const sendResetPassword = useCallback(async (email: string): Promise<AuthActionResult> => {
    setLastAuthError(null);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      auth.languageCode = languageRef.current || 'en';
      await retryOnNetworkError(() => sendPasswordResetEmail(auth, normalizedEmail));
      return { ok: true };
    } catch (err) {
      logFirebaseAuthError('sendResetPassword', err);
      const formatted = formatGoogleAuthError(
        err,
        languageRef.current,
        'Could not send password reset email',
        undefined,
        'email'
      );
      setLastAuthError(formatted);
      return { ok: false, error: formatted };
    }
  }, []);

  // Firebase Authentication state listeners (Email & Password only)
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
          if (active && loaded.ok) {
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
              'email'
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
              'email'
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
        registerWithEmail,
        loginWithEmail,
        sendResetPassword,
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
