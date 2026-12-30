import { useEffect } from 'react';
import { LogOut, User, Shield } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';
import { ThemeToggle } from './ThemeToggle';
import { PalettePicker } from './PalettePicker';
import { NotificationBell } from './NotificationBell';
import logoSymbol from '@/assets/logo-symbol.png';
import { SECTOR_LABELS as sectorLabels } from '@/hooks/useEmployees';
import { loadSectors, useSectors } from '@/hooks/useSectors';
import { isGeneralScope, scopeLabel, scopeOf } from '@/utils/managerScope';

export function Header() {
  const { profile, isAdmin, signOut } = useAuth();
  // Nomes das funções: depois do login a lista é a completa (na tela de cadastro vinham só as do cadastro).
  useSectors();
  const loggedSector = profile?.sector;
  useEffect(() => { if (loggedSector) loadSectors(true); }, [loggedSector]);
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  return (
    <header className="dark bg-black text-foreground border-b-2 border-primary sticky top-0 z-10 shadow-sm">
      <div className="container max-w-6xl 2xl:max-w-[1400px] mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src={logoSymbol} alt="MA Setor Fiscal" className="h-8 w-auto sm:h-10" />
            <div>
              <h1 className="text-sm sm:text-xl font-bold text-foreground">Ponto Fiscal</h1>
              <p className="text-xs sm:text-sm text-muted-foreground">Registro de jornada</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
          {profile && <NotificationBell />}
          <PalettePicker />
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
                    {isAdmin && !isGeneralScope(scopeOf(profile))
                      ? `Gestão · ${scopeLabel(scopeOf(profile))}`
                      : sectorLabels[profile.sector] || profile.sector}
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
