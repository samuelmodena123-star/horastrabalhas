import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getPayrollClosingSetting, MONTH_END_CLOSING, setPayrollClosingDay, getWorkSchedule, setWorkSchedule, setWorkweekHistory, setPayrollClosingOverrides, getPayrollClosingOverrides, monthKey } from '@/utils/timeUtils';
import { isPendingMigrationError } from '@/utils/dbErrors';
import { Button } from '@/components/ui/button';

interface PayrollSettingsContextValue {
  closingDay: number;
  weeklyMinutes: number;
  saturdayMinutes: number;
  revision: number;
  punchEditToleranceMinutes: number;
  savePunchTolerance: (minutes: number) => Promise<void>;
  saveClosingDay: (day: number) => Promise<void>;
  /**
   * Muda a jornada da regra geral. Com `from`, vale dessa data em diante e os dias anteriores
   * continuam com a jornada antiga (migração 0028); sem a 0028, muda para todas as datas.
   */
  saveSchedule: (weekly: number, saturday: number, from?: string) => Promise<void>;
  /** Jornadas antigas da regra geral, da mais recente para a mais antiga. null = banco sem a 0028. */
  workweekHistory: WorkweekPeriod[] | null;
  /** Fechamentos de meses específicos ("AAAA-MM" → "AAAA-MM-DD"). */
  closingOverrides: Record<string, string>;
  /** null = sem a migração 0023 (a tela esconde o recurso). */
  closingOverridesAvailable: boolean;
  /** Define (data) ou remove (null) o fechamento de um mês. */
  saveClosingOverride: (year: number, month: number, closingDate: string | null) => Promise<void>;
  /** Módulos que a gestão pode desligar (migração 0025). Sem a migração, ficam ligados. */
  modules: AppModules;
  modulesAvailable: boolean;
  saveModules: (modules: AppModules) => Promise<void>;
}

export interface AppModules { ranking: boolean; tasks: boolean }
/** Uma jornada antiga da regra geral: valeu até `validUntil` (inclusive). */
export interface WorkweekPeriod { validUntil: string; weeklyMinutes: number; saturdayMinutes: number; note: string | null }

/** Traduz o erro do Supabase num motivo que a pessoa entende; o código técnico vai junto para suporte. */
export function describeSettingsError(err: unknown): string {
  const e = (err ?? {}) as { code?: string; message?: string; status?: number };
  const detail = [e.code, e.message].filter(Boolean).join(' · ');
  // PGRST116 = nenhuma linha: o banco só libera as configurações para contas aprovadas (ou admin).
  const reason = e.code === 'PGRST116'
    ? 'Sua conta não tem acesso às configurações: ela pode estar aguardando aprovação, ter sido desativada, ou a sessão expirou.'
    : e.code === 'PGRST301' || e.status === 401 || /jwt/i.test(e.message ?? '')
      ? 'A sessão expirou. Saia e entre de novo.'
      : 'Verifique a conexão e tente novamente.';
  return detail ? `${reason} (${detail})` : reason;
}

const PayrollSettingsContext = createContext<PayrollSettingsContextValue | null>(null);

export function PayrollSettingsProvider({ children }: { children: ReactNode }) {
  const [closingDay, setClosingDay] = useState(getPayrollClosingSetting);
  const [schedule, setSchedule] = useState(getWorkSchedule);
  const [punchEditToleranceMinutes, setPunchEditToleranceMinutes] = useState(15);
  const [revision, setRevision] = useState(0);
  const [closingOverrides, setClosingOverridesState] = useState<Record<string, string>>(getPayrollClosingOverrides);
  const [closingOverridesAvailable, setClosingOverridesAvailable] = useState(true);
  const [modules, setModules] = useState<AppModules>({ ranking: true, tasks: true });
  const [modulesAvailable, setModulesAvailable] = useState(true);
  const [workweekHistory, setWorkweekHistoryState] = useState<WorkweekPeriod[] | null>(null);
  const [loading, setLoading] = useState(true);
  // Guarda o motivo da falha para mostrar na tela: sem ele não dá para saber se é permissão, sessão ou rede.
  const [error, setError] = useState<string | null>(null);

  // Jornadas antigas (0028). Sem a migração, a tela de Configurações esconde o histórico.
  const loadWorkweekHistory = useCallback(async () => {
    const history = await supabase.from('workweek_history')
      .select('valid_until, weekly_minutes, saturday_minutes, note').order('valid_until', { ascending: false });
    if (history.error && !isPendingMigrationError(history.error)) throw history.error;
    const list = history.error ? null : (history.data ?? []).map(h => ({
      validUntil: h.valid_until, weeklyMinutes: h.weekly_minutes, saturdayMinutes: h.saturday_minutes, note: h.note,
    }));
    // As contas feitas no navegador (meta da semana, DSR sem escala) usam a jornada de cada data.
    setWorkweekHistory(list ?? []);
    setWorkweekHistoryState(list);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: queryError } = await supabase.from('app_settings')
        .select('payroll_closing_day, weekly_minutes, saturday_minutes, punch_edit_tolerance_minutes').eq('id', 1).single();
      if (queryError || !data) throw queryError || new Error('Configuração não encontrada');
      setPayrollClosingDay(data.payroll_closing_day);
      setClosingDay(getPayrollClosingSetting());
      setWorkSchedule(data.weekly_minutes, data.saturday_minutes);
      setSchedule(getWorkSchedule());
      setPunchEditToleranceMinutes(data.punch_edit_tolerance_minutes ?? 15);
      // Fechamentos por mês: se o banco ainda não tem a 0023, segue só com o fechamento padrão.
      const closings = await supabase.from('payroll_closings').select('reference_month, closing_date');
      if (closings.error && !isPendingMigrationError(closings.error)) throw closings.error;
      setClosingOverridesAvailable(!closings.error);
      const map = Object.fromEntries((closings.data ?? []).map(c => [c.reference_month.slice(0, 7), c.closing_date]));
      setPayrollClosingOverrides(map);
      setClosingOverridesState(map);
      // Módulos: consulta separada, para a tela continuar abrindo enquanto a 0025 não foi aplicada.
      const mods = await supabase.from('app_settings').select('module_ranking, module_tasks').eq('id', 1).single();
      if (mods.error && !isPendingMigrationError(mods.error)) throw mods.error;
      setModulesAvailable(!mods.error);
      setModules(mods.data ? { ranking: mods.data.module_ranking, tasks: mods.data.module_tasks } : { ranking: true, tasks: true });
      await loadWorkweekHistory();
    } catch (err) {
      console.error('Erro ao carregar app_settings:', err);
      setError(describeSettingsError(err));
    } finally {
      setLoading(false);
    }
  }, [loadWorkweekHistory]);

  useEffect(() => { void load(); }, [load]);

  const saveClosingDay = useCallback(async (day: number) => {
    if (!Number.isInteger(day) || (day !== MONTH_END_CLOSING && (day < 1 || day > 28))) throw new Error('Fechamento inválido');
    const { data, error: queryError } = await supabase.from('app_settings')
      .update({ payroll_closing_day: day, updated_at: new Date().toISOString() })
      .eq('id', 1).select('payroll_closing_day').single();
    if (queryError || !data) throw queryError || new Error('Não foi possível salvar');
    setPayrollClosingDay(data.payroll_closing_day);
    setClosingDay(getPayrollClosingSetting());
    setRevision(value => value + 1);
  }, []);

  const saveSchedule = useCallback(async (weekly: number, saturday: number, from?: string) => {
    if (weekly < 60 || weekly > 4200 || saturday < 0 || saturday > weekly) throw new Error('Valores inválidos');
    if (from) {
      // Com a 0028: o banco guarda a jornada antiga até a véspera e só então troca a atual.
      const { error: rpcError } = await supabase.rpc('change_workweek', { p_weekly: weekly, p_saturday: saturday, p_from: from });
      if (rpcError && !isPendingMigrationError(rpcError)) throw rpcError;
      if (!rpcError) {
        setWorkSchedule(weekly, saturday);
        setSchedule(getWorkSchedule());
        await loadWorkweekHistory();
        setRevision(value => value + 1);
        return;
      }
    }
    const { data, error: queryError } = await supabase.from('app_settings')
      .update({ weekly_minutes: weekly, saturday_minutes: saturday, updated_at: new Date().toISOString() })
      .eq('id', 1).select('weekly_minutes, saturday_minutes').single();
    if (queryError || !data) throw queryError || new Error('Não foi possível salvar');
    setWorkSchedule(data.weekly_minutes, data.saturday_minutes);
    setSchedule(getWorkSchedule());
    setRevision(value => value + 1);
  }, [loadWorkweekHistory]);

  const saveClosingOverride = useCallback(async (year: number, month: number, closingDate: string | null) => {
    const key = monthKey(year, month);
    const { error: queryError } = closingDate
      ? await supabase.from('payroll_closings').upsert({ reference_month: `${key}-01`, closing_date: closingDate, updated_at: new Date().toISOString() })
      : await supabase.from('payroll_closings').delete().eq('reference_month', `${key}-01`);
    if (queryError) throw queryError;
    const next = { ...getPayrollClosingOverrides() };
    if (closingDate) next[key] = closingDate; else delete next[key];
    setPayrollClosingOverrides(next);
    setClosingOverridesState(next);
    // revision faz as telas recalcularem os períodos.
    setRevision(value => value + 1);
  }, []);

  const savePunchTolerance = useCallback(async (minutes: number) => {
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) throw new Error('Use de 0 a 1440 minutos');
    const { data, error } = await supabase.from('app_settings')
      .update({ punch_edit_tolerance_minutes: minutes }).eq('id', 1).select('punch_edit_tolerance_minutes').single();
    if (error || !data) throw error || new Error('Não foi possível salvar');
    setPunchEditToleranceMinutes(data.punch_edit_tolerance_minutes);
  }, []);

  const saveModules = useCallback(async (next: AppModules) => {
    const { data, error } = await supabase.from('app_settings')
      .update({ module_ranking: next.ranking, module_tasks: next.tasks }).eq('id', 1)
      .select('module_ranking, module_tasks').single();
    if (error || !data) throw error || new Error('Não foi possível salvar');
    setModules({ ranking: data.module_ranking, tasks: data.module_tasks });
  }, []);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando configurações...</div>;
  if (error) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
      <p>Não foi possível carregar as configurações da folha.</p>
      <p className="max-w-md text-sm text-muted-foreground">{error}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => void load()}>Tentar novamente</Button>
        {/* Sem cabeçalho nesta tela, este é o único jeito de trocar de conta ou renovar a sessão. */}
        <Button variant="outline" onClick={() => void supabase.auth.signOut().finally(() => window.location.assign('/auth'))}>Sair e entrar de novo</Button>
      </div>
    </div>
  );

  return (
    <PayrollSettingsContext.Provider value={{ closingDay, ...schedule, revision, saveClosingDay, saveSchedule, workweekHistory, punchEditToleranceMinutes, savePunchTolerance, closingOverrides, closingOverridesAvailable, saveClosingOverride, modules, modulesAvailable, saveModules }}>
      {children}
    </PayrollSettingsContext.Provider>
  );
}

export function usePayrollSettings() {
  const context = useContext(PayrollSettingsContext);
  if (!context) throw new Error('PayrollSettingsProvider necessário');
  return context;
}
