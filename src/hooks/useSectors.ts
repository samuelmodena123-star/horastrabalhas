import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { MANAGER_SECTOR, SECTOR_LABELS } from '@/hooks/useEmployees';

/** Uma função do setor (tabela sector_settings, migração 0034). */
export interface SectorInfo {
  sector: string;
  label: string;
  /** Aparece na tela de cadastro para a pessoa escolher. */
  signup: boolean;
  /** Desativada: some do cadastro e das listas de escolha, mas quem já está nela continua. */
  active: boolean;
  sort: number;
}

/** As funções de antes da 0034: usadas enquanto o banco não tem a tabela. */
export const DEFAULT_SECTORS: SectorInfo[] = [
  { sector: 'assistente_administrativo', label: SECTOR_LABELS.assistente_administrativo, signup: true, active: true, sort: 10 },
  { sector: 'analista_fiscal', label: SECTOR_LABELS.analista_fiscal, signup: true, active: true, sort: 20 },
  { sector: MANAGER_SECTOR, label: SECTOR_LABELS[MANAGER_SECTOR], signup: false, active: true, sort: 90 },
];

interface SectorsState {
  sectors: SectorInfo[];
  /** false = banco sem a 0034 (lista fixa, sem criar nem editar funções). */
  available: boolean;
  loaded: boolean;
}

// Uma lista só para o app todo (cadastro, Administração, cabeçalho): carrega uma vez e
// avisa quem estiver usando quando muda. Sem Provider, para funcionar em qualquer tela.
let state: SectorsState = { sectors: DEFAULT_SECTORS, available: false, loaded: false };
const listeners = new Set<() => void>();
let inflight: Promise<void> | null = null;

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const snapshot = () => state;

/** Carrega (ou recarrega, com force) a lista de funções do banco. */
export function loadSectors(force = false): Promise<void> {
  if (inflight && !force) return inflight;
  inflight = (async () => {
    try {
      const { data, error } = await supabase
        .from('sector_settings').select('sector, label, signup, active, sort').order('sort').order('label');
      if (!error && data) {
        // Os rótulos usados no app todo (SECTOR_LABELS) passam a ter os nomes do banco.
        for (const s of data) SECTOR_LABELS[s.sector] = s.label;
        state = { sectors: data as SectorInfo[], available: true, loaded: true };
      } else {
        state = { ...state, loaded: true };
      }
    } catch {
      state = { ...state, loaded: true };
    }
    listeners.forEach(fn => fn());
  })();
  return inflight;
}

export function useSectors() {
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => { if (!current.loaded) loadSectors(); }, [current.loaded]);
  return { ...current, reload: () => loadSectors(true) };
}

/** Funções que a pessoa pode escolher sozinha no cadastro. */
export const signupSectors = (sectors: SectorInfo[]) =>
  sectors.filter(s => s.signup && s.active && s.sector !== MANAGER_SECTOR);
