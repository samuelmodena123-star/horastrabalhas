import { createContext, ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { PALETTE_STORAGE_KEY, PaletteId, parsePalette } from '@/utils/palettes';

interface PaletteContextValue {
  palette: PaletteId;
  saving: boolean;
  savePalette: (palette: PaletteId) => Promise<void>;
}

function readStoredPalette(): PaletteId {
  try { return parsePalette(localStorage.getItem(PALETTE_STORAGE_KEY)); } catch { return parsePalette(null); }
}

const PaletteContext = createContext<PaletteContextValue | null>(null);

/** A escolha fica na conta do colaborador; o armazenamento local só evita piscar a cor ao abrir. */
export function PaletteProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const accountPalette = parsePalette(user?.user_metadata?.palette);
  const [palette, setPalette] = useState<PaletteId>(readStoredPalette);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading) setPalette(accountPalette);
  }, [loading, user?.id, accountPalette]);

  useLayoutEffect(() => {
    document.documentElement.dataset.palette = palette;
    try { localStorage.setItem(PALETTE_STORAGE_KEY, palette); } catch { /* armazenamento bloqueado: a cor ainda vem da conta */ }
  }, [palette]);

  const savePalette = useCallback(async (next: PaletteId) => {
    const previous = palette;
    setPalette(next);
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ data: { palette: next } });
      if (error) throw error;
    } catch (error) {
      setPalette(previous);
      throw error;
    } finally {
      setSaving(false);
    }
  }, [palette]);

  return <PaletteContext.Provider value={{ palette, saving, savePalette }}>{children}</PaletteContext.Provider>;
}

export function usePalette() {
  const context = useContext(PaletteContext);
  if (!context) throw new Error('PaletteProvider necessário');
  return context;
}
