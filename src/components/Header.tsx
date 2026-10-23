import { Clock, LogOut, User, Shield } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';
import { ThemeToggle } from './ThemeToggle';
import { getWorkSchedule } from '@/utils/timeUtils';

const sectorLabels: Record<string, string> = {
  assistente_administrativo: 'Assistente Administrativo',
  analista_fiscal: 'Analista Fiscal',
};

export function Header() {
  const { profile, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  return (
    <header className="bg-card border-b border-border sticky top-0 z-10 shadow-sm">
      <div className="container max-w-6xl mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl gradient-primary">
              <Clock className="h-6 w-6 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">Controle de Ponto</h1>
              <p className="text-sm text-muted-foreground">Jornada de {Math.round(getWorkSchedule().weeklyMinutes / 6) / 10}h semanais</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
          <ThemeToggle />
          {profile && (
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex flex-col items-end gap-1">
                <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  {isAdmin && <Shield className="h-3.5 w-3.5 text-primary" />}
                  <User className="h-3.5 w-3.5" />
                  {profile.name}
                </div>
                <div className="flex items-center gap-1">
                  {isAdmin && (
                    <Badge variant="default" className="text-xs">Admin</Badge>
                  )}
                  <Badge variant="secondary" className="text-xs">
                    {sectorLabels[profile.sector] || profile.sector}
                  </Badge>
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={handleSignOut} title="Sair">
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          )}
          </div>
        </div>
      </div>
    </header>
  );
}
