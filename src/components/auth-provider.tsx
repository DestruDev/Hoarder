import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { startAiringRefresh } from '@/lib/airing-refresh';
import { setActiveUser } from '@/lib/db';
import { supabase } from '@/lib/supabase';
import { startSync } from '@/lib/sync';

type AuthContextValue = {
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  // Password reset (login screen → Forgot password?). Supabase emails a code;
  // entering it signs the user in, but the app stays on the login screen until
  // the new password is saved (or the reset is cancelled).
  sendPasswordResetCode: (email: string) => Promise<string | null>;
  verifyPasswordResetCode: (email: string, code: string) => Promise<string | null>;
  setNewPassword: (password: string) => Promise<string | null>;
  cancelPasswordReset: () => Promise<void>;
  // Settings → Account → Change password. Checks the current password first.
  changePassword: (currentPassword: string, newPassword: string) => Promise<string | null>;
};

const NOT_CONFIGURED = 'Login is not configured. Add your Supabase URL and key to .env.';

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return value;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(supabase != null);
  // True between a valid reset code and the new password being saved. The
  // session exists then, but the app treats the user as signed out so they
  // can't leave the login screen with the old password still set.
  const [resettingPassword, setResettingPassword] = useState(false);

  useEffect(() => {
    if (!supabase) {
      return;
    }

    // Point the local database at this account before any screen can query it.
    const applySession = async (nextSession: Session | null) => {
      try {
        await setActiveUser(nextSession?.user.id ?? null);
      } catch (error) {
        console.error('[Hoarder] Failed to switch local data to this account:', error);
      }
      setSession(nextSession);
    };

    supabase.auth
      .getSession()
      .then(({ data }) => applySession(data.session))
      .finally(() => setLoading(false));

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void applySession(nextSession);
    });

    return () => data.subscription.unsubscribe();
  }, []);

  const visibleSession = resettingPassword ? null : session;
  const userId = visibleSession?.user.id ?? null;
  useEffect(() => (userId ? startSync(userId) : undefined), [userId]);
  // Aired episode counts for airing shows in the library (catalog only, not synced).
  useEffect(() => (userId ? startAiringRefresh() : undefined), [userId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session: visibleSession,
      loading,
      async signIn(email, password) {
        if (!supabase) {
          return NOT_CONFIGURED;
        }

        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        return error?.message ?? null;
      },
      async signUp(email, password) {
        if (!supabase) {
          return { error: NOT_CONFIGURED, needsConfirmation: false };
        }

        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        return { error: error?.message ?? null, needsConfirmation: !error && !data.session };
      },
      async signOut() {
        await supabase?.auth.signOut();
      },
      async sendPasswordResetCode(email) {
        if (!supabase) {
          return NOT_CONFIGURED;
        }

        const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
        return error?.message ?? null;
      },
      async verifyPasswordResetCode(email, code) {
        if (!supabase) {
          return NOT_CONFIGURED;
        }

        // Set before verifying: the session arrives as soon as the code checks out.
        setResettingPassword(true);
        const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
        if (error) {
          setResettingPassword(false);
          return /expired|invalid/i.test(error.message)
            ? 'That code is wrong or has expired. Check the latest email, or send a new code.'
            : error.message;
        }
        return null;
      },
      async setNewPassword(password) {
        if (!supabase) {
          return NOT_CONFIGURED;
        }

        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          return error.message;
        }
        setResettingPassword(false);
        return null;
      },
      async changePassword(currentPassword, newPassword) {
        const email = session?.user.email;
        if (!supabase || !email) {
          return NOT_CONFIGURED;
        }

        // Signing in again with the current password proves it's really you
        // (not just someone holding your unlocked phone) before it changes.
        const { error: checkError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
        if (checkError) {
          return /invalid/i.test(checkError.message) ? 'Your current password is incorrect.' : checkError.message;
        }
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        return error?.message ?? null;
      },
      async cancelPasswordReset() {
        if (resettingPassword) {
          await supabase?.auth.signOut();
          setResettingPassword(false);
        }
      },
    }),
    [loading, resettingPassword, session, visibleSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
