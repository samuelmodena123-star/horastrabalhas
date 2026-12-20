import { Check, Palette } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { usePalette } from '@/hooks/usePalette';
import { cn } from '@/lib/utils';
import { PaletteId, PALETTES } from '@/utils/palettes';

export function PalettePicker() {
  const { palette, saving, savePalette } = usePalette();

  const choose = async (id: PaletteId) => {
    if (id === palette) return;
    try {
      await savePalette(id);
    } catch {
      toast.error('Não foi possível salvar a cor. Tente novamente.');
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" title="Cores do app" aria-label="Escolher cores do app">
          <Palette className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-3">
        <div>
          <p className="text-sm font-semibold">Cores do app</p>
          <p className="text-xs text-muted-foreground">A escolha vale só para a sua conta.</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {PALETTES.map(p => (
            <button
              key={p.id}
              type="button"
              disabled={saving}
              aria-pressed={p.id === palette}
              onClick={() => void choose(p.id)}
              className={cn(
                'flex flex-col items-center gap-1.5 rounded-lg border p-2 text-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                p.id === palette ? 'border-foreground' : 'border-border',
              )}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border" style={{ backgroundColor: p.swatch }}>
                {p.id === palette && <Check className={cn('h-4 w-4', p.id === 'amarelo' ? 'text-black' : 'text-white')} />}
              </span>
              {p.label}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
