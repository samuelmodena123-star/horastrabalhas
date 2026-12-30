import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Eye, EyeOff, KeyRound, LogIn, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import logo from '@/assets/logo.png';
import { INTERNAL_CONTROL_NOTICE } from '@/utils/internalControl';
import { PASSWORD_MIN, passwordErrorMessage } from '@/utils/passwordStrength';
import { PasswordHints } from '@/components/auth/PasswordHints';
import { signupSectors, useSectors } from '@/hooks/useSectors';

type AuthMode = 'login' | 'register' | 'reset';

const Auth = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>(() =>
    new URLSearchParams(window.location.search).get('recovery') === 'true' ? 'reset' : 'login'
  );
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // Funções que aparecem no cadastro (a gestão cria e escolhe na aba Funções; sem a 0034, as duas de sempre).
  const { sectors } = useSectors();
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [sector, setSector] = useState<string>('');
  // Data de nascimento: vai junto no cadastro e o banco grava em "aniversários" (0031).
  const [birthDate, setBirthDate] = useState('');

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setMode('reset');
    });

    if (new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery') {
      setMode('reset');
    }

    return () => subscription.unsubscribe();
  }, []);

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      toast.error('Informe seu e-mail para recuperar a senha');
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth?recovery=true`,
    });
    setLoading(false);

    if (error) {
      toast.error(error.message || 'Não foi possível enviar a recuperação de senha');
      return;
    }

    toast.success('Se este e-mail estiver cadastrado, você receberá o link para redefinir a senha.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (mode === 'reset') {
        if (password !== confirmPassword) {
          toast.error('As senhas não coincidem');
          return;
        }

        const { error } = await supabase.auth.updateUser({ password });
        if (passwordErrorMessage(error)) throw new Error(passwordErrorMessage(error)!);
        if (error) throw error;

        await supabase.auth.signOut();
        setPassword('');
        setConfirmPassword('');
        setMode('login');
        navigate('/auth', { replace: true });
        toast.success('Senha redefinida! Entre com a nova senha.');
        return;
      }

      if (mode === 'register') {
        if (!name.trim() || !sector || !birthDate) {
          toast.error('Preencha todos os campos');
          setLoading(false);
          return;
        }
        if (birthDate < '1900-01-01' || birthDate > new Date().toISOString().slice(0, 10)) {
          toast.error('Confira a data de nascimento.');
          setLoading(false);
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name: name.trim(), sector, birth_date: birthDate },
            emailRedirectTo: window.location.origin,
          },
        });

        if (passwordErrorMessage(error)) throw new Error(passwordErrorMessage(error)!);
        if (error) throw error;
        if (data.session) {
          // Confirmação de e-mail desligada no Lovable Cloud: a conta já entra logada e cai na
          // tela "Cadastro em análise" até a gestão aprovar.
          toast.success('Cadastro enviado! Aguarde a aprovação da gestão.');
          navigate('/');
        } else {
          // Confirmação ligada: o acesso só começa depois do link do e-mail (e da aprovação).
          toast.success('Cadastro enviado! Confirme seu e-mail e aguarde a aprovação do administrador.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error?.code === 'email_not_confirmed' || /email not confirmed/i.test(error?.message ?? '')) {
          throw new Error('Seu e-mail ainda não foi confirmado. Abra o link que enviamos ou fale com a gestão.');
        }
        if (error) throw error;
        toast.success('Login realizado com sucesso!');
        navigate('/');
      }
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : 'Erro ao processar solicitação');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <Card className="w-full max-w-md shadow-card">
        <CardHeader className="text-center space-y-4">
          <div className="mx-auto w-fit rounded-xl bg-black px-6 py-4">
            <img src={logo} alt="MA Setor Fiscal" className="h-24 w-auto" />
          </div>
          <div>
            <CardTitle className="text-2xl">Ponto Fiscal</CardTitle>
            <CardDescription>
              {mode === 'login'
                ? 'Faça login para continuar'
                : mode === 'register'
                  ? 'Crie sua conta'
                  : 'Defina uma nova senha para sua conta'}
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <p className="mb-4 rounded-lg border bg-muted/40 px-3 py-2 text-center text-xs text-muted-foreground">{INTERNAL_CONTROL_NOTICE}</p>
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="name">Nome Completo</Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Seu nome completo"
                    required
                    maxLength={100}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="sector">Setor</Label>
                  <Select value={sector} onValueChange={setSector} required>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o setor" />
                    </SelectTrigger>
                    <SelectContent>
                      {signupSectors(sectors).map(s => (
                        <SelectItem key={s.sector} value={s.sector}>{s.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="birth-date">Data de nascimento</Label>
                  <Input
                    id="birth-date"
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    min="1900-01-01"
                    max={new Date().toISOString().slice(0, 10)}
                    required
                  />
                  <p className="text-xs text-muted-foreground">Para a equipe lembrar do seu aniversário. Os colegas veem só o dia e o mês.</p>
                </div>
              </>
            )}

            {mode !== 'reset' && (
              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  required
                  maxLength={255}
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="password">{mode === 'reset' ? 'Nova senha' : 'Senha'}</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'login' ? 'Sua senha' : `Mínimo ${PASSWORD_MIN} caracteres`}
                  required
                  minLength={PASSWORD_MIN}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {mode !== 'login' && <PasswordHints password={password} name={name} />}
            </div>

            {mode === 'reset' && (
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirme a nova senha</Label>
                <Input
                  id="confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  required
                  minLength={PASSWORD_MIN}
                  autoComplete="new-password"
                />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                'Processando...'
              ) : mode === 'login' ? (
                <><LogIn className="h-4 w-4" /> Entrar</>
              ) : mode === 'register' ? (
                <><UserPlus className="h-4 w-4" /> Cadastrar</>
              ) : (
                <><KeyRound className="h-4 w-4" /> Salvar nova senha</>
              )}
            </Button>
          </form>

          {mode === 'login' && (
            <div className="mt-4 text-center">
              <button
                type="button"
                className="text-sm text-muted-foreground hover:text-primary transition-colors disabled:opacity-50"
                onClick={handleForgotPassword}
                disabled={loading}
              >
                Esqueci minha senha
              </button>
            </div>
          )}

          <div className="mt-6 text-center">
            <button
              type="button"
              className="text-sm text-muted-foreground hover:text-primary transition-colors"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                if (mode === 'reset') navigate('/auth', { replace: true });
              }}
            >
              {mode === 'login'
                ? 'Não tem conta? Cadastre-se'
                : 'Já tem conta? Faça login'}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Auth;
