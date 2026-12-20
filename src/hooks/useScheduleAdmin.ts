import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeDbError } from '@/utils/dbErrors';
import { toast } from 'sonner';
import { sendPush } from '@/utils/push';
import { getTodayDate } from '@/utils/timeUtils';

export interface ScheduleTemplateDay {
  weekday: number;
  works: boolean;
  entry1: string | null;
  exit1: string | null;
  entry2: string | null;
  exit2: string | null;
}

export interface ScheduleTemplate {
  id: string;
  name: string;
  days: ScheduleTemplateDay[];
}

export interface ScheduleWeek { user_id: string; week_start: string; schedule_id: string }
export interface ScheduleOverride {
  user_id: string; date: string; works: boolean;
  entry1: string | null; exit1: string | null; entry2: string | null; exit2: string | null;
  note: string | null;
}

/**
 * Leitura e gravação das escalas pelo admin. Toda gravação invalida 'schedule-days',
 * para os cálculos (espelho, ranking, saldo) refletirem a mudança na hora.
 * As permissões ficam no banco: para quem não é admin, as gravações são recusadas.
 */
export function useScheduleAdmin(from: string, to: string) {
  const queryClient = useQueryClient();

  const templates = useQuery({
    queryKey: ['schedule-templates'],
    queryFn: async (): Promise<ScheduleTemplate[]> => {
      const [t, d] = await Promise.all([
        supabase.from('work_schedules').select('id, name').order('name'),
        supabase.from('work_schedule_days').select('*'),
      ]);
      if (t.error) throw t.error;
      if (d.error) throw d.error;
      return (t.data || []).map(s => ({
        ...s,
        days: Array.from({ length: 7 }, (_, weekday) => {
          const day = (d.data || []).find(x => x.schedule_id === s.id && x.weekday === weekday);
          return { weekday, works: !!day?.works, entry1: day?.entry1 ?? null, exit1: day?.exit1 ?? null, entry2: day?.entry2 ?? null, exit2: day?.exit2 ?? null };
        }),
      }));
    },
  });

  const shiftTemplateId = useQuery({
    queryKey: ['saturday-shift-template'],
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('saturday_shift_schedule_id').eq('id', 1).single();
      if (error) throw error;
      return data.saturday_shift_schedule_id;
    },
  });

  const weeks = useQuery({
    queryKey: ['schedule-weeks', from, to],
    queryFn: async (): Promise<ScheduleWeek[]> => {
      const { data, error } = await supabase.from('schedule_weeks').select('user_id, week_start, schedule_id')
        .gte('week_start', from).lte('week_start', to);
      if (error) throw error;
      return data || [];
    },
  });

  const overrides = useQuery({
    queryKey: ['schedule-overrides', from, to],
    queryFn: async (): Promise<ScheduleOverride[]> => {
      const { data, error } = await supabase.from('schedule_overrides').select('user_id, date, works, entry1, exit1, entry2, exit2, note')
        .gte('date', from).lte('date', to).order('date');
      if (error) throw error;
      return data || [];
    },
  });

  const refresh = async (...keys: string[]) => {
    await Promise.all([...keys, 'schedule-days'].map(key => queryClient.invalidateQueries({ queryKey: [key] })));
  };
  const run = async (action: () => PromiseLike<{ error: { message: string } | null }>, success: string, ...keys: string[]) => {
    const { error } = await action();
    if (error) { toast.error(describeDbError(error)); return false; }
    toast.success(success);
    await refresh(...keys);
    return true;
  };
  /**
   * Mudança de escala que ainda vai acontecer: além do aviso no mural (feito pelo banco),
   * manda uma notificação para o celular de quem foi afetado.
   */
  const notify = (ok: boolean, userIds: string[], lastDay: string) => {
    if (ok && userIds.length > 0 && lastDay >= getTodayDate()) {
      sendPush({ userIds }, 'Sua escala mudou', 'Confira os próximos dias em Minha escala.', '/?aba=register');
    }
    return ok;
  };
  const weekEnd = (weekStart: string) => {
    const d = new Date(weekStart + 'T00:00:00');
    d.setDate(d.getDate() + 6);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  return {
    templates: templates.data ?? [],
    shiftTemplateId: shiftTemplateId.data ?? null,
    weeks: weeks.data ?? [],
    overrides: overrides.data ?? [],
    loading: templates.isLoading || weeks.isLoading || overrides.isLoading,
    /** Erro ao carregar (ex.: banco sem a migração 0011), já traduzido para mostrar na tela. */
    loadError: [templates.error, shiftTemplateId.error, weeks.error, overrides.error]
      .filter(Boolean).map(e => describeDbError(e as { code?: string; message?: string }))[0] ?? null,

    /** Plantão: a semana inteira segue o modelo de plantão (ex.: Opção 2). */
    setWeek: async (userId: string, weekStart: string, scheduleId: string) => notify(await run(
      () => supabase.from('schedule_weeks').upsert({ user_id: userId, week_start: weekStart, schedule_id: scheduleId }),
      'Escala da semana salva', 'schedule-weeks'), [userId], weekEnd(weekStart)),
    clearWeek: async (userId: string, weekStart: string) => notify(await run(
      () => supabase.from('schedule_weeks').delete().eq('user_id', userId).eq('week_start', weekStart),
      'Semana voltou para a escala padrão', 'schedule-weeks'), [userId], weekEnd(weekStart)),

    /** Plantão de vários colaboradores na mesma semana, numa gravação só (um aviso só na tela). */
    setWeekMany: async (userIds: string[], weekStart: string, scheduleId: string) => notify(await run(
      () => supabase.from('schedule_weeks').upsert(userIds.map(user_id => ({ user_id, week_start: weekStart, schedule_id: scheduleId }))),
      `Plantão marcado para ${userIds.length} colaborador(es)`, 'schedule-weeks'), userIds, weekEnd(weekStart)),
    clearWeekMany: async (userIds: string[], weekStart: string) => notify(await run(
      () => supabase.from('schedule_weeks').delete().in('user_id', userIds).eq('week_start', weekStart),
      `${userIds.length} colaborador(es) voltaram para a escala padrão`, 'schedule-weeks'), userIds, weekEnd(weekStart)),

    setDefaultSchedule: (userId: string, scheduleId: string | null) => run(
      () => supabase.from('profiles').update({ work_schedule_id: scheduleId }).eq('user_id', userId),
      'Escala padrão atualizada', 'employees'),

    saveOverride: async (o: ScheduleOverride) => notify(await run(
      () => supabase.from('schedule_overrides').upsert(o),
      'Ajuste salvo', 'schedule-overrides'), [o.user_id], o.date),
    deleteOverride: async (userId: string, date: string) => notify(await run(
      () => supabase.from('schedule_overrides').delete().eq('user_id', userId).eq('date', date),
      'Ajuste removido', 'schedule-overrides'), [userId], date),

    /** Cria ou atualiza um modelo com os 7 dias da semana. */
    saveTemplate: async (template: { id?: string; name: string; days: ScheduleTemplateDay[] }) => {
      let id = template.id;
      if (id) {
        const { error } = await supabase.from('work_schedules').update({ name: template.name }).eq('id', id);
        if (error) { toast.error(describeDbError(error)); return false; }
      } else {
        const { data, error } = await supabase.from('work_schedules').insert({ name: template.name }).select('id').single();
        if (error) { toast.error(describeDbError(error)); return false; }
        id = data.id;
      }
      const rows = template.days.map(d => ({
        schedule_id: id!, weekday: d.weekday, works: d.works,
        entry1: d.works ? d.entry1 : null, exit1: d.works ? d.exit1 : null,
        entry2: d.works ? d.entry2 || null : null, exit2: d.works ? d.exit2 || null : null,
      }));
      return run(() => supabase.from('work_schedule_days').upsert(rows), 'Modelo salvo', 'schedule-templates');
    },
    deleteTemplate: (id: string) => run(
      () => supabase.from('work_schedules').delete().eq('id', id),
      'Modelo excluído', 'schedule-templates', 'schedule-weeks', 'employees', 'saturday-shift-template'),
    setShiftTemplate: (id: string) => run(
      () => supabase.from('app_settings').update({ saturday_shift_schedule_id: id }).eq('id', 1),
      'Modelo de plantão definido', 'saturday-shift-template'),
  };
}
