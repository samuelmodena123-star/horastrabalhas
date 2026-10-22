import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getPayrollClosingDay, setPayrollClosingDay } from '@/utils/timeUtils';
import { Button } from '@/components/ui/button';

interface PayrollSettingsContextValue {
  closingDay: number;
  revision: number;
  saveClosingDay: (day: number) => Promise<void>;
}

const PayrollSettingsContext = createContext<PayrollSettingsContextValue | null>(null);

export function PayrollSettingsProvider({ children }: { children: ReactNode }) {
  const [closingDay, setClosingDay] = useState(getPayrollClosingDay);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const { data, error: queryError } = await supabase.from('app_settings')
        .select('payroll_closing_day').eq('id', 1).single();
      if (queryError || !data) throw queryError || new Error('Configuração não encontrada');
      setPayrollClosingDay(data.payroll_closing_day);
      setClosingDay(getPayrollClosingDay());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const saveClosingDay = useCallback(async (day: number) => {
    if (!Number.isInteger(day) || day < 1 || day > 28) throw new Error('Escolha um dia entre 1 e 28');
    const { data, error: queryError } = await supabase.from('app_settings')
      .update({ payroll_closing_day: day, updated_at: new Date().toISOString() })
      .eq('id', 1).select('payroll_closing_day').single();
    if (queryError || !data) throw queryError || new Error('Não foi possível salvar');
    setPayrollClosingDay(data.payroll_closing_day);
    setClosingDay(getPayrollClosingDay());
    setRevision(value => value + 1);
  }, []);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Carregando configurações...</div>;
  if (error) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center">
      <p>Não foi possível carregar as configurações da folha.</p>
      <Button onClick={() => void load()}>Tentar novamente</Button>
    </div>
  );

  return <PayrollSettingsContext.Provider value={{ closingDay, revision, saveClosingDay }}>{children}</PayrollSettingsContext.Provider>;
}

export function usePayrollSettings() {
  const context = useContext(PayrollSettingsContext);
  if (!context) throw new Error('PayrollSettingsProvider necessário');
  return context;
}