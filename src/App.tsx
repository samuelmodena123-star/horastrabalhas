import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { PaletteProvider } from "@/hooks/usePalette";
import { PayrollSettingsProvider } from "@/hooks/usePayrollSettings";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { session, loading, profile, isAdmin, signOut } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando...</div>;
  if (!session) return <Navigate to="/auth" replace />;
  if (!isAdmin && profile && (profile.approval_status !== 'aprovado' || profile.active === false)) {
    const rejected = profile.approval_status === 'rejeitado' || profile.active === false;
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="max-w-md text-center space-y-4 rounded-xl border bg-card p-8 shadow-card">
          <h1 className="text-xl font-bold text-foreground">{rejected ? 'Acesso não liberado' : 'Cadastro em análise'}</h1>
          <p className="text-muted-foreground text-sm">
            {rejected
              ? 'Seu cadastro não foi aprovado ou está desativado. Fale com o administrador.'
              : 'Seu cadastro foi recebido. Assim que o administrador aprovar, você poderá registrar seu ponto.'}
          </p>
          <button className="text-sm text-primary underline" onClick={() => signOut()}>Sair</button>
        </div>
      </div>
    );
  }
  return <PayrollSettingsProvider>{children}</PayrollSettingsProvider>;
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey="ponto-theme">
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <PaletteProvider>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </PaletteProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  </ThemeProvider>
);

export default App;
