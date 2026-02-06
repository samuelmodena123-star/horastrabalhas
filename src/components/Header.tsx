import { Clock } from 'lucide-react';

export function Header() {
  return (
    <header className="bg-card border-b border-border sticky top-0 z-10 shadow-sm">
      <div className="container max-w-6xl mx-auto px-4 py-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl gradient-primary">
            <Clock className="h-6 w-6 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Controle de Ponto</h1>
            <p className="text-sm text-muted-foreground">Jornada de 44h semanais</p>
          </div>
        </div>
      </div>
    </header>
  );
}
