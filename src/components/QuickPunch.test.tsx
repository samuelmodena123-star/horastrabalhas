import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuickPunch } from './QuickPunch';
import type { TimeRecord } from '@/types/timeRecord';

// Segunda-feira fictícia; escala 08:00–12:00 e 13:36–18:00.
vi.mock('@/utils/punchRules', async importOriginal => ({
  ...(await importOriginal<typeof import('@/utils/punchRules')>()),
  getPunchToday: () => '2099-03-02',
  getPunchTime: () => '12:03',
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/hooks/useHolidays', () => ({ useHolidays: () => ({ byDate: new Map() }) }));
vi.mock('@/hooks/useScheduleDays', () => ({
  useScheduleDays: () => ({
    forUser: () => () => ({ userId: 'u1', date: '2099-03-02', works: true, entry1: '08:00', exit1: '12:00', entry2: '13:36', exit2: '18:00', expectedMinutes: 504, punches: 4, source: 'padrao' }),
  }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
afterEach(cleanup);

const morning = { id: 'r1', userId: 'u1', date: '2099-03-02', dayType: 'work', entry1: '08:02', exit1: '', entry2: '', exit2: '', totalMinutes: 0 } as TimeRecord;

describe('QuickPunch', () => {
  it('mostra a próxima batida e a jornada do dia com os horários previstos', () => {
    render(<QuickPunch record={morning} onSave={vi.fn()} onUpdate={vi.fn()} onOpenRegister={vi.fn()} />);
    expect(screen.getByText('Em jornada desde 08:02.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Registrar saída para intervalo/ })).toBeTruthy();
    expect(screen.getByText('08:02')).toBeTruthy();
    expect(screen.getByText('prev. 13:36')).toBeTruthy();
  });

  it('bate a próxima batida com a hora de agora, sem mexer nas outras', async () => {
    const onUpdate = vi.fn().mockResolvedValue(true);
    render(<QuickPunch record={morning} onSave={vi.fn()} onUpdate={onUpdate} onOpenRegister={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Registrar saída para intervalo/ }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(onUpdate.mock.calls[0][0]).toBe('r1');
    expect(onUpdate.mock.calls[0][1]).toMatchObject({ entry1: '08:02', exit1: '12:03', entry2: '', exit2: '' });
  });

  it('sem registro no dia, cria o registro com a entrada', async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(<QuickPunch onSave={onSave} onUpdate={vi.fn()} onOpenRegister={vi.fn()} />);
    expect(screen.getByText('Sua jornada começa às 08:00.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Registrar entrada/ }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ date: '2099-03-02', dayType: 'work', entry1: '12:03' });
  });
});
