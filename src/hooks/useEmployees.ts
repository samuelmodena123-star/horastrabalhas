import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface Employee {
  user_id: string;
  name: string;
  sector: string;
  active: boolean;
  isAdmin: boolean;
  saturdayCompensation: boolean;
  /** Escala padrão (modelo); null = regra geral de 44h. */
  workScheduleId: string | null;
  approvalStatus: string;
}

export const SECTOR_LABELS: Record<string, string> = {
  assistente_administrativo: 'Assistente Administrativo',
  analista_fiscal: 'Analista Fiscal',
};

export function useEmployees() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [p, r] = await Promise.all([
      supabase.from('profiles').select('user_id, name, sector, active, saturday_compensation, approval_status, work_schedule_id').order('name'),
      supabase.from('user_roles').select('user_id, role'),
    ]);
    const admins = new Set((r.data || []).filter((x: any) => x.role === 'admin').map((x: any) => x.user_id));
    setEmployees(
      (p.data || []).map((e: any) => ({
        user_id: e.user_id,
        name: e.name,
        sector: e.sector,
        active: e.active !== false,
        isAdmin: admins.has(e.user_id),
        saturdayCompensation: !!e.saturday_compensation,
        workScheduleId: e.work_schedule_id ?? null,
        approvalStatus: e.approval_status || 'pendente',
      })),
    );
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return { employees, loading, reload: load };
}
