import { useState, useEffect, useCallback } from 'react';
import { TimeRecord, DayType } from '@/types/timeRecord';
import { calculateWorkedMinutes, getWeekBounds, getPayrollPeriod } from '@/utils/timeUtils';
import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesUpdate } from '@/integrations/supabase/types';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

const PAGE_SIZE = 1000;

/** A API limita as linhas por resposta; busca todas as páginas para não perder registros recentes. */
async function fetchAllRecords() {
  const rows: Tables<'time_records'>[] = [];
  for (;;) {
    const { data, error, count } = await supabase
      .from('time_records')
      .select('*', { count: 'exact' })
      .order('date', { ascending: true })
      .order('id', { ascending: true })
      .range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...data);
    if (data.length === 0 || rows.length >= (count ?? 0)) return { data: rows, error: null };
  }
}

export function useTimeRecords() {
  const [records, setRecords] = useState<TimeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const userId = user?.id;

  const fetchRecords = useCallback(async () => {
    if (!userId) return;
    // `loading` cobre só a primeira carga: religá-lo desmontaria as abas a cada salvamento.
    const { data, error } = await fetchAllRecords();

    if (error) {
      console.error('Error fetching records:', error);
      toast.error('Erro ao carregar registros');
    } else {
      setRecords((data || []).map(r => ({
        id: r.id,
        date: r.date,
        dayType: r.day_type as DayType,
        entry1: r.entry1 || undefined,
        exit1: r.exit1 || undefined,
        entry2: r.entry2 || undefined,
        exit2: r.exit2 || undefined,
        totalMinutes: r.total_minutes,
        punchRecordedAt: r.punch_recorded_at as TimeRecord['punchRecordedAt'],
        observation: r.observation || undefined,
        justification: r.justification || undefined,
        userId: r.user_id,
      })));
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const addRecord = useCallback(async (record: Omit<TimeRecord, 'id' | 'totalMinutes'>) => {
    if (!user) return;
    const totalMinutes = calculateWorkedMinutes(record);
    const { data, error } = await supabase
      .from('time_records')
      .insert({
        user_id: user.id,
        date: record.date,
        day_type: record.dayType,
        entry1: record.entry1 || null,
        exit1: record.exit1 || null,
        entry2: record.entry2 || null,
        exit2: record.exit2 || null,
        total_minutes: totalMinutes,
        observation: record.observation || null,
      })
      .select()
      .single();

    if (error) {
      console.error('Error adding record:', error);
      toast.error(error.message || 'Erro ao salvar registro');
      return false;
    }
    await fetchRecords();
    return data;
  }, [user, fetchRecords]);

  const updateRecord = useCallback(async (id: string, updates: Partial<TimeRecord>) => {
    const dbUpdates: TablesUpdate<'time_records'> = {};
    if (updates.dayType !== undefined) dbUpdates.day_type = updates.dayType;
    if (updates.entry1 !== undefined) dbUpdates.entry1 = updates.entry1 || null;
    if (updates.exit1 !== undefined) dbUpdates.exit1 = updates.exit1 || null;
    if (updates.entry2 !== undefined) dbUpdates.entry2 = updates.entry2 || null;
    if (updates.exit2 !== undefined) dbUpdates.exit2 = updates.exit2 || null;
    if (updates.observation !== undefined) dbUpdates.observation = updates.observation || null;
    if (updates.justification !== undefined) dbUpdates.justification = updates.justification || null;
    if (updates.date !== undefined) dbUpdates.date = updates.date;

    // Recalculate total
    const existing = records.find(r => r.id === id);
    if (existing) {
      const merged = { ...existing, ...updates };
      dbUpdates.total_minutes = calculateWorkedMinutes(merged);
    }
    dbUpdates.updated_at = new Date().toISOString();

    const { data, error } = await supabase
      .from('time_records')
      .update(dbUpdates)
      .eq('id', id).select('id').single();

    if (error || !data) {
      toast.error(error?.message || 'Registro não atualizado. Verifique sua permissão.');
      return false;
    }
    await fetchRecords();
    return true;
  }, [records, fetchRecords]);

  const deleteRecord = useCallback(async (id: string) => {
    const { error } = await supabase
      .from('time_records')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting record:', error);
      toast.error('Erro ao excluir registro. Apenas administradores podem excluir.');
      return;
    }
    await fetchRecords();
  }, [fetchRecords]);

  const getRecordByDate = useCallback((date: string, userId?: string): TimeRecord | undefined => {
    const targetUserId = userId || '';
    return records.find(r => r.date === date && (!userId || r.userId === targetUserId));
  }, [records]);

  const getRecordByDateForCurrentUser = useCallback((date: string): TimeRecord | undefined => {
    if (!user) return undefined;
    return records.find(r => r.date === date && r.userId === user.id);
  }, [records, user]);

  const getRecordsForMonth = useCallback((year: number, month: number, userId?: string): TimeRecord[] => {
    // "Mês" agora representa período de folha: do dia 21 do mês anterior ao dia 20 do mês de referência.
    const { start, end } = getPayrollPeriod(year, month);
    return records
      .filter(r => r.date >= start && r.date <= end && (!userId || r.userId === userId))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [records]);

  const getWeeklyTotal = useCallback((date: string, userId?: string): number => {
    const { start, end } = getWeekBounds(date);
    return records
      .filter(r => r.date >= start && r.date <= end && (!userId || r.userId === userId))
      .reduce((sum, r) => sum + r.totalMinutes, 0);
  }, [records]);

  const getMonthlyTotal = useCallback((year: number, month: number, userId?: string): number => {
    return getRecordsForMonth(year, month, userId)
      .reduce((sum, r) => sum + r.totalMinutes, 0);
  }, [getRecordsForMonth]);

  return {
    records,
    loading,
    addRecord,
    updateRecord,
    deleteRecord,
    getRecordByDate,
    getRecordByDateForCurrentUser,
    getRecordsForMonth,
    getWeeklyTotal,
    getMonthlyTotal,
    fetchRecords,
  };
}
