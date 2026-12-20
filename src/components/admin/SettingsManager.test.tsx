import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsManager } from './SettingsManager';

const saveClosingOverride = vi.fn().mockResolvedValue(undefined);
const saveSchedule = vi.fn().mockResolvedValue(undefined);
vi.mock('@/utils/timeUtils', async orig => ({ ...(await orig<object>()), getTodayDate: () => '2026-11-10' }));
vi.mock('@/hooks/usePayrollSettings', () => ({
  usePayrollSettings: () => ({
    closingDay: 25, saveClosingDay: vi.fn(), weeklyMinutes: 2520, saturdayMinutes: 0, saveSchedule,
    workweekHistory: [{ validUntil: '2026-12-15', weeklyMinutes: 2640, saturdayMinutes: 240, note: null }],
    punchEditToleranceMinutes: 15, savePunchTolerance: vi.fn(),
    closingOverrides: {}, closingOverridesAvailable: true, saveClosingOverride,
    modules: { ranking: true, tasks: true }, modulesAvailable: true, saveModules: vi.fn(),
  }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: vi.fn().mockResolvedValue({ data: { '0024': true, '0025': true }, error: null }) },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(cleanup);

describe('SettingsManager · fechamento por mês', () => {
  it('mostra o período atual do mês e salva o fechamento escolhido', async () => {
    render(<SettingsManager />);
    expect(screen.getByText(/Hoje a folha de novembro\/2026 vai de/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Fecha em'), { target: { value: '2026-11-20' } });
    fireEvent.click(screen.getByText('Salvar mês'));
    await waitFor(() => expect(saveClosingOverride).toHaveBeenCalledWith(2026, 10, '2026-11-20'));
  });

  it('não deixa salvar um fechamento que inverte o período', () => {
    render(<SettingsManager />);
    fireEvent.change(screen.getByLabelText('Fecha em'), { target: { value: '2026-10-20' } });
    expect(screen.getByText(/precisa ser depois do fechamento do mês anterior/)).toBeTruthy();
    expect((screen.getByText('Salvar mês') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('SettingsManager · jornada da regra geral', () => {
  it('mostra a jornada anterior e salva a nova a partir da data escolhida', async () => {
    render(<SettingsManager />);
    expect(screen.getByText('Até 15/12/2026: 44:00 por semana, 04:00 no sábado')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Horas por semana'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Vale a partir de'), { target: { value: '2027-12-16' } });
    fireEvent.click(screen.getByText('Salvar jornada'));
    await waitFor(() => expect(saveSchedule).toHaveBeenCalledWith(2400, 0, '2027-12-16'));
  });
});
