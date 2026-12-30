import { useState, useEffect, useRef, createContext, useContext, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

interface Profile {
  name: string;
  sector: string;
  saturday_compensation?: boolean;
  approval_status?: string;
  active?: boolean;
  /** false = ponto livre (gestão / cargo de confiança): não bate ponto nem tem saldo. Sem a 0032: ausente. */
  hour_tracking?: boolean;
  /** Gestor(a) de uma função (0034): a Administração abre filtrada nela. null = gestão geral. */
  manages_sector?: string | null;
  /** Abrangência da gestão (0035): funções e pessoas avulsas. Vazias = quadro geral. */
  manages_sectors?: string[];
  manages_users?: string[];
}

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isAdmin: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  isAdmin: false,
  loading: true,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  // `user` só muda quando o usuário muda de verdade (outro id).
  // O Supabase entrega um objeto novo a cada renovação de token ou quando a aba
  // volta a ficar visível; se repassássemos esse objeto, todo efeito que depende
  // de `user` rodaria de novo e a tela recarregaria do zero.
  const [user, setUser] = useState<User | null>(null);
  const currentUserId = useRef<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // A sessão (tokens) é sempre atualizada, para as chamadas à API usarem o token novo.
      setSession(session);
      const nextUser = session?.user ?? null;
      const nextId = nextUser?.id ?? null;

      if (nextId !== currentUserId.current) {
        currentUserId.current = nextId;
        setUser(nextUser);
        if (nextUser) {
          // setTimeout evita chamar o Supabase de dentro do próprio callback de auth,
          // o que pode travar o cliente (recomendação da documentação do Supabase).
          setTimeout(async () => {
            const { data: profileData } = await supabase
              .from('profiles')
              // '*' em vez da lista de colunas: com ou sem a migração 0032 (hour_tracking) a consulta funciona.
              .select('*')
              .eq('user_id', nextUser.id)
              .single();
            setProfile(profileData);

            const { data: roleData } = await supabase.rpc('is_admin');
            setIsAdmin(roleData === true);
          }, 0);
        } else {
          setProfile(null);
          setIsAdmin(false);
        }
      }
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      // O usuário em si é definido pelo onAuthStateChange (evento INITIAL_SESSION).
      setSession(session);
      if (!session) setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    currentUserId.current = null;
    setSession(null);
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
  };

  return (
    <AuthContext.Provider value={{ session, user, profile, isAdmin, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
