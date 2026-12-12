import type { Session } from "@supabase/supabase-js";
import { PropsWithChildren, createContext, useContext, useEffect, useMemo, useState } from "react";
import { authRequired, supabase } from "./supabase";

type AuthContextValue = {
  enabled: boolean;
  configured: boolean;
  ready: boolean;
  session: Session | null;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!authRequired);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!authRequired || !supabase) {
      setReady(true);
      return;
    }

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession);
        setReady(true);
      }
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setSession(null);
        setAuthError(error.message);
      } else {
        setSession(data.session);
        setAuthError(null);
      }
      setReady(true);
    }).catch((error: unknown) => {
      if (!active) return;
      setSession(null);
      setAuthError(error instanceof Error ? error.message : "No se pudo recuperar la sesión guardada.");
      setReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    enabled: authRequired,
    configured: Boolean(supabase),
    ready,
    session,
    authError,
    signIn: async (email, password) => {
      if (!supabase) throw new Error("Falta configurar Supabase Auth en la aplicación.");
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      setAuthError(null);
    },
    signUp: async (email, password) => {
      if (!supabase) throw new Error("Falta configurar Supabase Auth en la aplicación.");
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      return !data.session;
    },
    signOut: async () => {
      if (!supabase) throw new Error("Falta configurar Supabase Auth en la aplicación.");
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    },
  }), [authError, ready, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth debe usarse dentro de AuthProvider.");
  return value;
}
