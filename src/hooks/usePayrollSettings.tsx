import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getPayrollClosingSetting, MONTH_END_CLOSING, setPayrollClosingDay, getWorkSchedule, setWorkSchedule } from '@/utils/timeUtils';
import { Button } from '@/components/ui/button';

interface PayrollSettingsContextValue {
  closingDay: number;
  weeklyMinutes: number;
  saturdayMinutes: number;
  revision: number;
  punchEditToleranceMinutes: number;
  savePunchTolerance: (minutes: number) => Promise<void>;
  saveClosingDay: (day: number) => Promise<void>;
  saveSchedule: (weekly: number, saturday: number) => Promise<void>;
}

const PayrollSettingsContext = createContext<PayrollSettingsContextValue | null>(null);

export function PayrollSettingsProvider({ children }: { children: ReactNode }) {
  const [closingDay, setClosingDay] = useState(getPayrollClosingSetting);
  const [schedule, setSchedule] = useState(getWorkSchedule);
  const [punchEditToleranceMinutes, setPunchEditToleranceMinutes] = useState(15);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const { data, error: queryError } = await supabase.from('app_settings')
        .select('payroll_closing_day, weekly_minutes, saturday_minutes, punch_edit_tolerance_minutes').eq('id', 1).single();
      if (queryError || !data) throw queryError || new Error('Configuração não encontrada');
      setPayrollClosingDay(data.payroll_closing_day);
      setClosingDay(getPayrollClosingSetting());
      setWorkSchedule(data.weekly_minutes, data.saturday_minutes);
      setSchedule(getWorkSchedule());
      setPunchEditToleranceMinutes(data.punch_edit_tolerance_minutes ?? 15);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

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

  const saveSchedule = useCallback(async (weekly: number, saturday: number) => {
    if (weekly < 60 || weekly > 4200 || saturday < 0 || saturday > weekly) throw new Error('Valores inválidos');
    const { data, error: queryError } = await supabase.from('app_settings')
      .update({ weekly_minutes: weekly, saturday_minutes: saturday, updated_at: new Date().toISOString() })
      .eq('id', 1).select('weekly_minutes, saturday_minutes').single();
    if (queryError || !data) throw queryError || new Error('Não foi possível salvar');
    setWorkSchedule(data.weekly_minutes, data.saturday_minutes);
    setSchedule(getWorkSchedule());
    setRevision(value => value + 1);
  }, []);

  const savePunchTolerance = useCallback(async (minutes: number) => {
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) throw new Error('Use de 0 a 1440 minutos');
    const { data, error } = await supabase.from('app_settings')
      .update({ punch_edit_tolerance_minutes: minutes }).eq('id', 1).select('punch_edit_tolerance_minutes').single();
    if (error || !data) throw error || new Error('Não foi possível salvar');
    setPunchEditToleranceMinutes(data.punch_edit_tolerance_minutes);
  }, []);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando configurações...</div>;
  if (error) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
      <p>Não foi possível carregar as configurações da folha.</p>
      <Button onClick={() => void load()}>Tentar novamente</Button>
    </div>
  );

  return (
    <PayrollSettingsContext.Provider value={{ closingDay, ...schedule, revision, saveClosingDay, saveSchedule, punchEditToleranceMinutes, savePunchTolerance }}>
      {children}
    </PayrollSettingsContext.Provider>
  );
}

export function usePayrollSettings() {
  const context = useContext(PayrollSettingsContext);
  if (!context) throw new Error('PayrollSettingsProvider necessário');
  return context;
}
