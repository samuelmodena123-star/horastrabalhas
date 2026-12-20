import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SchedulesManager } from './SchedulesManager';
import type { Employee } from '@/hooks/useEmployees';

const setWeek = vi.fn().mockResolvedValue(true);
const clearWeek = vi.fn().mockResolvedValue(true);
const days = (works: number[]) => Array.from({ length: 7 }, (_, weekday) => ({
  weekday, works: works.includes(weekday),
  entry1: works.includes(weekday) ? '08:00' : null, exit1: works.includes(weekday) ? '12:00' : null,
  entry2: works.includes(weekday) ? '13:36' : null, exit2: works.includes(weekday) ? '18:00' : null,
}));

vi.mock('@/utils/timeUtils', async (orig) => ({ ...(await orig<object>()), getTodayDate: () => '2026-07-10' }));
vi.mock('@/hooks/useScheduleAdmin', () => ({
  useScheduleAdmin: () => ({
    templates: [
      { id: 'op1', name: 'Opção 1', days: days([1, 2, 3, 4, 5]) },
      { id: 'op2', name: 'Opção 2', days: days([2, 3, 4, 5, 6]) },
    ],
    shiftTemplateId: 'op2',
    // Ana já está de plantão no sábado 11/07 (semana que começa em 06/07).
    weeks: [{ user_id: 'ana', week_start: '2026-07-06', schedule_id: 'op2' }],
    overrides: [],
    loading: false,
    setWeek, clearWeek,
    setDefaultSchedule: vi.fn(), saveOverride: vi.fn(), deleteOverride: vi.fn(),
    saveTemplate: vi.fn(), deleteTemplate: vi.fn(), setShiftTemplate: vi.fn(),
  }),
}));

const emp = (user_id: string, name: string): Employee => ({
  user_id, name, sector: '', active: true, isAdmin: false, saturdayCompensation: false, workScheduleId: 'op1', approvalStatus: 'aprovado', trackingStart: '2026-01-01', bankOpeningMinutes: 0,
});

describe('SchedulesManager · plantão do mês', () => {
  beforeEach(() => { setWeek.mockClear(); clearWeek.mockClear(); });

  it('mostra os sábados do mês como colunas e marca SIM/NÃO', () => {
    render(<SchedulesManager employees={[emp('ana', 'Ana'), emp('bia', 'Bia')]} reloadEmployees={() => {}} />);
    for (const d of ['04/07', '11/07', '18/07', '25/07']) expect(screen.getByText(d)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'SIM' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'NÃO' })).toHaveLength(7);
  });

  it('NÃO → SIM grava a semana inteira (segunda a domingo) com o modelo de plantão', async () => {
    render(<SchedulesManager employees={[emp('bia', 'Bia')]} reloadEmployees={() => {}} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'NÃO' })[2]); // sábado 18/07
    await waitFor(() => expect(setWeek).toHaveBeenCalledWith('bia', '2026-07-13', 'op2'));
  });

  it('SIM → NÃO apaga a semana', async () => {
    render(<SchedulesManager employees={[emp('ana', 'Ana')]} reloadEmployees={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'SIM' }));
    await waitFor(() => expect(clearWeek).toHaveBeenCalledWith('ana', '2026-07-06'));
  });
});
