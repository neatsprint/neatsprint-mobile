import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { api, getSession, hydrateSession, setSession, setSessionExpiredHandler } from '@/lib/api';
import { ApiError, type StoredSession } from '@/lib/api-client';
import { biometricState, unlockWithBiometrics, type BiometricState } from '@/lib/biometrics';
import { offlineQueue } from '@/lib/offline-queue';
import { unregisterPushToken } from '@/lib/push';
import { isMfaChallenge, type SessionUser, type TokenPair } from '@/lib/types';

export type AuthState = 'loading' | 'signedOut' | 'locked' | 'signedIn';
export type SignInResult = 'signedIn' | 'mfa' | 'error';

interface AuthContextValue {
  state: AuthState;
  user: SessionUser | null;
  session: StoredSession | null;
  biometrics: BiometricState;
  /** True when a saved session can be unlocked with biometrics after choosing the password form. */
  hasStoredSession: boolean;
  mfaPending: boolean;
  busy: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  submitMfa: (code: string) => Promise<boolean>;
  cancelMfa: () => void;
  unlock: () => Promise<boolean>;
  usePasswordInstead: () => void;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'network_error') {
      return 'Cannot reach NeatSprint. Check your connection and try again.';
    }
    if (error.code === 'timeout') {
      return 'The request timed out. Try again.';
    }
    return error.problem?.detail ?? error.message ?? 'Sign-in failed.';
  }
  return 'Something went wrong. Try again.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [session, setSessionValue] = useState<StoredSession | null>(null);
  const [biometrics, setBiometrics] = useState<BiometricState>({
    available: false,
    label: 'biometrics',
  });
  const [hasStoredSession, setHasStoredSession] = useState(false);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unlockInFlight = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [stored, bio] = await Promise.all([
        hydrateSession().catch(() => null),
        biometricState().catch(() => ({ available: false, label: 'biometrics' })),
      ]);
      if (cancelled) {
        return;
      }
      setBiometrics(bio);
      setSessionValue(stored);
      setHasStoredSession(stored !== null);
      if (stored) {
        setUser(stored.user);
        setState('locked');
      } else {
        setState('signedOut');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setSession(null);
      setSessionValue(null);
      setUser(null);
      setHasStoredSession(false);
      setMfaToken(null);
      setError('Your session expired. Sign in again.');
      setState('signedOut');
      queryClient.clear();
      void offlineQueue.clear();
    });
    return () => setSessionExpiredHandler(null);
  }, [queryClient]);

  const adopt = useCallback(async (tokens: TokenPair) => {
    const stored = await api.adoptSession(tokens);
    setSessionValue(stored);
    setUser(stored.user);
    setHasStoredSession(true);
    setState('signedIn');
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<SignInResult> => {
      setBusy(true);
      setError(null);
      try {
        const result = await api.login(email.trim(), password);
        if (isMfaChallenge(result)) {
          setMfaToken(result.mfa_token);
          return 'mfa';
        }
        await adopt(result);
        return 'signedIn';
      } catch (failure) {
        setError(errorMessage(failure));
        return 'error';
      } finally {
        setBusy(false);
      }
    },
    [adopt],
  );

  const submitMfa = useCallback(
    async (code: string): Promise<boolean> => {
      if (!mfaToken) {
        setError('Start again to get a new verification challenge.');
        return false;
      }
      setBusy(true);
      setError(null);
      try {
        const tokens = await api.submitMfa(mfaToken, { code: code.trim() });
        setMfaToken(null);
        await adopt(tokens);
        return true;
      } catch (failure) {
        setError(errorMessage(failure));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [adopt, mfaToken],
  );

  const unlock = useCallback(async (): Promise<boolean> => {    if (unlockInFlight.current) {
      return false;
    }
    if (!biometrics.available) {
      return false;
    }
    unlockInFlight.current = true;
    try {
      const success = await unlockWithBiometrics(biometrics.label);
      if (!success) {
        return false;
      }
      const stored = getSession() ?? (await hydrateSession());
      if (!stored) {
        setState('signedOut');
        setHasStoredSession(false);
        return false;
      }
      setSessionValue(stored);
      setUser(stored.user);
      setState('signedIn');
      return true;
    } catch {
      setError('Biometric unlock failed. Sign in with your password.');
      return false;
    } finally {
      unlockInFlight.current = false;
    }
  }, [biometrics.available, biometrics.label]);

  const usePasswordInstead = useCallback(() => {
    // Drop the in-memory copy but keep the stored session for a later biometric attempt.
    setSession(null);
    setSessionValue(null);
    setMfaToken(null);
    setError(null);
    setState('signedOut');
  }, []);

  const cancelMfa = useCallback(() => {
    setMfaToken(null);
    setError(null);
  }, []);

  const wipe = useCallback(async () => {
    setSession(null);
    setSessionValue(null);
    setUser(null);
    setHasStoredSession(false);
    setMfaToken(null);
    setState('signedOut');
    queryClient.clear();
    await offlineQueue.clear();
  }, [queryClient]);

  const signOut = useCallback(async () => {
    setBusy(true);
    try {
      await unregisterPushToken().catch(() => undefined);
      await api.logout();
    } finally {
      await wipe();
      setBusy(false);
    }
  }, [wipe]);

  const signOutEverywhere = useCallback(async () => {
    setBusy(true);
    try {
      await unregisterPushToken().catch(() => undefined);
      await api.logoutEverywhere();
    } finally {
      await wipe();
      setBusy(false);
    }
  }, [wipe]);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      user,
      session,
      biometrics,
      hasStoredSession,
      mfaPending: mfaToken !== null,
      busy,
      error,
      signIn,
      submitMfa,
      cancelMfa,
      unlock,
      usePasswordInstead,
      signOut,
      signOutEverywhere,
      clearError,
    }),
    [
      state,
      user,
      session,
      biometrics,
      hasStoredSession,
      mfaToken,
      busy,
      error,
      signIn,
      submitMfa,
      cancelMfa,
      unlock,
      usePasswordInstead,
      signOut,
      signOutEverywhere,
      clearError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return value;
}
