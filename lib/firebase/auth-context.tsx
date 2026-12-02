'use client';

import { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from './config';

interface AuthContextType {
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isFirebaseConfigured()) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let latestRequest = 0;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const requestId = ++latestRequest;
      setUser(firebaseUser);

      if (!firebaseUser) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/auth/admin-status', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const data = res.ok ? await res.json() : { isAdmin: false };
        if (!cancelled && requestId === latestRequest) {
          setIsAdmin(Boolean(data.isAdmin));
        }
      } catch {
        if (!cancelled && requestId === latestRequest) {
          setIsAdmin(false);
        }
      } finally {
        if (!cancelled && requestId === latestRequest) {
          setLoading(false);
        }
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!isFirebaseConfigured()) throw new Error('Firebase is not configured');
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!isFirebaseConfigured()) throw new Error('Firebase is not configured');
    await createUserWithEmailAndPassword(auth, email, password);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured()) throw new Error('Firebase is not configured');
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  }, []);

  const signOutUser = useCallback(async () => {
    if (!isFirebaseConfigured()) return;
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('vb_opt_out_analytics');
      }
    } catch {}
    await signOut(auth);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!isFirebaseConfigured()) throw new Error('Firebase is not configured');
    await sendPasswordResetEmail(auth, email);
  }, []);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    const currentUser = auth.currentUser;
    if (!currentUser) return null;
    return currentUser.getIdToken();
  }, []);

  // Synchronous analytics suppression cache for admin devices
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (isAdmin) {
        localStorage.setItem('vb_opt_out_analytics', 'true');
      } else if (!loading && !user) {
        localStorage.removeItem('vb_opt_out_analytics');
      }
    } catch {
      // Ignore in strict privacy modes
    }
  }, [isAdmin, loading, user]);

  const value = useMemo(
    () => ({
      user,
      isAdmin,
      loading,
      signIn,
      signUp,
      signInWithGoogle,
      signOutUser,
      resetPassword,
      getIdToken,
    }),
    [user, isAdmin, loading, signIn, signUp, signInWithGoogle, signOutUser, resetPassword, getIdToken]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
