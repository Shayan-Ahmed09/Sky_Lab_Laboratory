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
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api';
import { clearStoredToken, setTokenProvider, setUnauthorizedHandler } from '@/lib/api';
import { getSupabaseClient, initSupabase } from '@/lib/supabase';
import type { AppConfig, Profile, User } from '@/types';

type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'error';

interface AuthContextValue {
  config: AppConfig | null;
  configError: string | null;
  user: User | null;
  profile: Profile | null;
  status: AuthStatus;
  signInDev: (email: string, fullName?: string) => Promise<User>;
  signInWithGoogle: (next?: string) => Promise<void>;
  signInWithPassword: (email: string, password: string, next?: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_KEY = 'skylab.token';
const NEXT_KEY = 'skylab.next';
const CONFIG_KEY = 'skylab.config';

function readCachedConfig(): AppConfig | null {
  try {
    const raw = sessionStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; config?: AppConfig };
    if (!parsed?.config || !parsed.at || Date.now() - parsed.at > 10 * 60_000) return null;
    return parsed.config;
  } catch {
    return null;
  }
}

function cacheConfig(config: AppConfig): void {
  try {
    sessionStorage.setItem(CONFIG_KEY, JSON.stringify({ at: Date.now(), config }));
  } catch {
    /* storage unavailable */
  }
}

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function storeToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* storage unavailable */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const mounted = useRef(true);
  const hadSession = useRef(false);

  const applySession = useCallback((nextUser: User, nextProfile: Profile) => {
    if (!mounted.current) return;
    setUser(nextUser);
    setProfile(nextProfile);
    setStatus('authenticated');
  }, []);

  const clearSession = useCallback(() => {
    if (!mounted.current) return;
    setUser(null);
    setProfile(null);
    setStatus('anonymous');
  }, []);

  const loadMe = useCallback(async () => {
    try {
      const result = await api.auth.me();
      applySession(result.user, result.profile);
      return true;
    } catch {
      return false;
    }
  }, [applySession]);

  const boot = useCallback(async () => {
    setStatus('loading');
    setConfigError(null);

    const cached = readCachedConfig();
    if (cached) setConfig(cached);

    let loaded: AppConfig;
    try {
      loaded = await api.config();
      cacheConfig(loaded);
      if (!mounted.current) return;
      setConfig(loaded);
    } catch (error) {
      if (!mounted.current) return;
      if (cached) {
        loaded = cached;
      } else {
        setConfigError(
          error instanceof Error
            ? error.message
            : 'The SkyLab server is not reachable. Start the API and refresh.',
        );
        setStatus('error');
        return;
      }
    }

    if (loaded.authMode === 'supabase' && loaded.supabaseUrl && loaded.supabaseAnonKey) {
      const client = initSupabase(loaded.supabaseUrl, loaded.supabaseAnonKey);
      setTokenProvider(async () => {
        const { data } = await client.auth.getSession();
        return data.session?.access_token ?? null;
      });
      setUnauthorizedHandler(() => {
        void client.auth.signOut();
      });

      const { data } = await client.auth.getSession();
      if (data.session) {
        const ok = await loadMe();
        if (!ok) clearSession();
      } else {
        setStatus('anonymous');
      }

      const { data: subscription } = client.auth.onAuthStateChange(async (_event, session) => {
        if (!mounted.current) return;
        if (!session) {
          const wasSignedIn = hadSession.current;
          hadSession.current = false;
          clearSession();
          // Supabase emits INITIAL_SESSION (with a null session) as soon as we
          // subscribe. Clearing the cache then would cancel queries that just
          // started while the app was booting, leaving first-loaded screens on
          // their loading skeletons forever. Only drop portal data on sign-out.
          if (wasSignedIn) {
            queryClient.removeQueries({ predicate: (query) => !query.queryKey.includes('public') });
          }
          return;
        }
        hadSession.current = true;
        const ok = await loadMe();
        if (!ok) {
          // The Supabase session exists but the profile could not be loaded yet
          // (for example immediately after the OAuth redirect). Keep trying once.
          setTimeout(() => void loadMe().then((retried) => !retried && clearSession()), 900);
        }
      });

      return () => subscription.subscription.unsubscribe();
    }

    // Local development sign-in.
    setTokenProvider(() => readToken());
    setUnauthorizedHandler(() => {
      clearStoredToken();
      clearSession();
    });

    if (readToken()) {
      const ok = await loadMe();
      if (!ok) {
        clearStoredToken();
        clearSession();
      }
    } else {
      setStatus('anonymous');
    }
    return undefined;
  }, [applySession, clearSession, loadMe, queryClient]);

  useEffect(() => {
    mounted.current = true;
    let cleanup: (() => void) | undefined;
    void boot().then((result) => {
      if (typeof result === 'function') cleanup = result as () => void;
    });
    return () => {
      mounted.current = false;
      cleanup?.();
    };
  }, [boot]);

  const signInDev = useCallback(
    async (email: string, fullName?: string) => {
      const result = await api.auth.devLogin(email.trim(), fullName?.trim() || undefined);
      storeToken(result.token);
      applySession(result.user, result.profile);
      await queryClient.invalidateQueries();
      return result.user;
    },
    [applySession, queryClient],
  );

  const signInWithGoogle = useCallback(
    async (next = '/dashboard') => {
      if (!config || config.authMode !== 'supabase') {
        throw new Error('Google sign-in is not configured on this SkyLab deployment.');
      }
      const client = getSupabaseClient() ?? initSupabase(config.supabaseUrl!, config.supabaseAnonKey!);
      storeNext(next);
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw error;
    },
    [config],
  );

  const signInWithPassword = useCallback(
    async (email: string, password: string, next = '/dashboard') => {
      if (!config || config.authMode !== 'supabase') {
        throw new Error('Password sign-in is not available on this deployment.');
      }
      const client =
        getSupabaseClient() ?? initSupabase(config.supabaseUrl!, config.supabaseAnonKey!);
      storeNext(next);
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
    },
    [config],
  );

  const signUp = useCallback(
    async (email: string, password: string, fullName: string) => {
      if (!config) throw new Error('SkyLab is still starting. Try again in a moment.');
      if (config.authMode === 'supabase') {
        await api.auth.register({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
        });
        await signInWithPassword(email, password);
        return;
      }
      await signInDev(email, fullName);
    },
    [config, signInDev, signInWithPassword],
  );

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    if (config?.authMode === 'supabase' && client) {
      await client.auth.signOut();
    }
    clearStoredToken();
    clearSession();
    queryClient.clear();
  }, [clearSession, config, queryClient]);

  const refreshProfile = useCallback(async () => {
    const ok = await loadMe();
    if (!ok) clearSession();
  }, [clearSession, loadMe]);

  const value = useMemo<AuthContextValue>(
    () => ({
      config,
      configError,
      user,
      profile,
      status,
      signInDev,
      signInWithGoogle,
      signInWithPassword,
      signUp,
      signOut,
      refreshProfile,
    }),
    [config, configError, user, profile, status, signInDev, signInWithGoogle, signInWithPassword, signUp, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.');
  return context;
}

export function storeNext(next: string): void {
  try {
    sessionStorage.setItem(NEXT_KEY, next);
  } catch {
    /* ignore */
  }
}

export function consumeNext(fallback: string): string {
  try {
    const value = sessionStorage.getItem(NEXT_KEY);
    sessionStorage.removeItem(NEXT_KEY);
    if (value && value.startsWith('/') && !value.startsWith('//')) return value;
  } catch {
    /* ignore */
  }
  return fallback;
}
