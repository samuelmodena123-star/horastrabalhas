import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { describeDbError } from '@/utils/dbErrors';

export interface Employee {
  user_id: string;
  name: string;
  sector: string;
  active: boolean;
  isAdmin: boolean;
  saturdayCompensation: boolean;
  /** Escala padrão (modelo); null = regra geral (jornada vigente nas Configurações). */
  workScheduleId: string | null;
  /** Início da contagem das horas (padrão: criação da conta). null = banco sem a migração 0018. */
  trackingStart: string | null;
  /** Saldo inicial do banco de horas, em minutos. null = banco sem a migração 0019. */
  bankOpeningMinutes: number | null;
  approvalStatus: string;
  /** Controle de jornada: false = ponto livre (não bate ponto, sem saldo). null = banco sem a 0032. */
  hourTracking: boolean | null;
  /** Gestor(a) de uma função: código da função; null = gestão geral. undefined = banco sem a 0034. */
  managesSector?: string | null;
  /** Abrangência da gestão (0035): funções e pessoas avulsas; vazias = quadro geral. undefined = banco sem a 0035. */
  managesSectors?: string[];
  managesUsers?: string[];
}

export const SECTOR_LABELS: Record<string, string> = {
  assistente_administrativo: 'Assistente Administrativo',
  analista_fiscal: 'Analista Fiscal',
  gestor: 'Gestor(a) / Supervisor(a)',
};

/** Função da gestão: no banco, quem tem essa função recebe automaticamente o papel de admin. */
export const MANAGER_SECTOR = 'gestor';

const BASE_COLUMNS = 'user_id, name, sector, active, saturday_compensation, approval_status';

/** Ponto livre: a gestão desligou o controle de jornada (não bate ponto, não tem saldo nem atraso). */
export const isFreeSchedule = (e: Pick<Employee, 'hourTracking'>) => e.hourTracking === false;

/** Coluna inexistente (banco sem a migração 0011 ou 0018): Postgres 42703 ou cache do PostgREST PGRST204. */
function isMissingColumn(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return err.code === '42703' || err.code === 'PGRST204' || /work_schedule_id|tracking_start|bank_opening_minutes|hour_tracking|manages_sector/.test(err.message ?? '');
}

type ProfileRow = {
  user_id: string;
  name: string;
  sector: string;
  active: boolean | null;
  saturday_compensation: boolean | null;
  approval_status: string | null;
  work_schedule_id?: string | null;
  tracking_start?: string | null;
  bank_opening_minutes?: number | null;
  hour_tracking?: boolean | null;
  manages_sector?: string | null;
  manages_sectors?: string[] | null;
  manages_users?: string[] | null;
};

export function useEmployees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const fetchProfiles = async () => {
      const columns = `${BASE_COLUMNS}, work_schedule_id, tracking_start, bank_opening_minutes`;
      // Banco sem a 0035: tenta sem a abrangência; sem a 0034, sem "gestor(a) de"; e assim por diante.
      const withScope = await supabase.from('profiles').select(`${columns}, hour_tracking, manages_sector, manages_sectors, manages_users`).order('name');
      if (!isMissingColumn(withScope.error)) return withScope;
      const withManages = await supabase.from('profiles').select(`${columns}, hour_tracking, manages_sector`).order('name');
      if (!isMissingColumn(withManages.error)) return withManages;
      const withTracking = await supabase.from('profiles').select(`${columns}, hour_tracking`).order('name');
      // Banco sem a 0032: tenta sem o controle de jornada; sem a 0011/0018, só com as colunas básicas.
      if (!isMissingColumn(withTracking.error)) return withTracking;
      const full = await supabase.from('profiles').select(columns).order('name');
      // Se o banco ainda não tem a coluna da escala padrão, lista sem ela em vez de mostrar tudo vazio.
      if (isMissingColumn(full.error)) return supabase.from('profiles').select(BASE_COLUMNS).order('name');
      return full;
    };
    const [p, r] = await Promise.all([
      fetchProfiles(),
      supabase.from('user_roles').select('user_id, role'),
    ]);
    if (p.error) {
      // Não zera a lista que já estava na tela: mostra o erro.
      setError(describeDbError(p.error));
      setLoading(false);
      return;
    }
    setError(null);
    const admins = new Set((r.data || []).filter(x => x.role === 'admin').map(x => x.user_id));
    setEmployees(
      ((p.data || []) as ProfileRow[]).map(e => ({
        user_id: e.user_id,
        name: e.name,
        sector: e.sector,
        active: e.active !== false,
        isAdmin: admins.has(e.user_id),
        saturdayCompensation: !!e.saturday_compensation,
        workScheduleId: e.work_schedule_id ?? null,
        trackingStart: e.tracking_start ?? null,
        bankOpeningMinutes: e.bank_opening_minutes ?? null,
        approvalStatus: e.approval_status || 'pendente',
        hourTracking: e.hour_tracking ?? null,
        managesSector: 'manages_sector' in e ? e.manages_sector ?? null : undefined,
        managesSectors: 'manages_sectors' in e ? e.manages_sectors ?? [] : undefined,
        managesUsers: 'manages_users' in e ? e.manages_users ?? [] : undefined,
      })),
    );
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return { employees, loading, error, reload: load };
}
