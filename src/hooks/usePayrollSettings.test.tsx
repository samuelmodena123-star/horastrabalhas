import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PayrollSettingsProvider, usePayrollSettings } from './usePayrollSettings';
import { getPayrollClosingDay, getPayrollPeriod, setPayrollClosingDay } from '@/utils/timeUtils';

const db = vi.hoisted(() => ({ single: vi.fn(), update: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({
    select: () => ({ eq: () => ({ single: db.single }), order: async () => ({ data: [], error: null }) }),
    update: (values: unknown) => {
      db.update(values);
      return { eq: () => ({ select: () => ({ single: db.single }) }) };
    },
  }) },
}));

function Probe() {
  const { closingDay, saveClosingDay, punchEditToleranceMinutes, savePunchTolerance } = usePayrollSettings();
  return <>
    <output data-testid="period">{closingDay}:{getPayrollPeriod(2026, 9).start}:{getPayrollPeriod(2026, 9).end}</output>
    <button onClick={() => void saveClosingDay(21)}>Save</button>
    <button onClick={() => void saveClosingDay(31)}>Automatic</button>
    <output data-testid="tolerance">{punchEditToleranceMinutes}</output>
    <button onClick={() => void savePunchTolerance(0)}>Disable correction</button>
  </>;
}

beforeEach(() => { vi.clearAllMocks(); setPayrollClosingDay(20); });
afterEach(cleanup);

describe('saved payroll settings', () => {
  it('saves administrator tolerance and restores zero after reopening', async () => {
    db.single.mockResolvedValueOnce({ data: { payroll_closing_day: 31, punch_edit_tolerance_minutes: 15 }, error: null })
      .mockResolvedValue({ data: { payroll_closing_day: 31, punch_edit_tolerance_minutes: 0 }, error: null });
    const view = render(<PayrollSettingsProvider><Probe /></PayrollSettingsProvider>);
    expect(await screen.findByTestId('tolerance')).toHaveTextContent('15');
    fireEvent.click(screen.getByText('Disable correction'));
    await waitFor(() => expect(screen.getByTestId('tolerance')).toHaveTextContent('0'));
    expect(db.update).toHaveBeenCalledWith({ punch_edit_tolerance_minutes: 0 });
    view.unmount();
    render(<PayrollSettingsProvider><Probe /></PayrollSettingsProvider>);
    expect(await screen.findByTestId('tolerance')).toHaveTextContent('0');
  });
  it('saves automatic closing and restores the monthly period after reopening', async () => {
    db.single.mockResolvedValueOnce({ data: { payroll_closing_day: 20 }, error: null })
      .mockResolvedValue({ data: { payroll_closing_day: 31 }, error: null });
    const view = render(<PayrollSettingsProvider><Probe /></PayrollSettingsProvider>);
    await screen.findByTestId('period');
    fireEvent.click(screen.getByText('Automatic'));
    await waitFor(() => expect(screen.getByTestId('period')).toHaveTextContent('31:2026-10-01:2026-10-31'));
    expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ payroll_closing_day: 31 }));
    view.unmount();
    setPayrollClosingDay(20);
    render(<PayrollSettingsProvider><Probe /></PayrollSettingsProvider>);
    expect(await screen.findByTestId('period')).toHaveTextContent('31:2026-10-01:2026-10-31');
    expect(getPayrollPeriod(2026, 1)).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });
  it('waits for saved settings before mounting period-dependent screens', async () => {
    let resolve: (value: unknown) => void = () => {};
    db.single.mockReturnValue(new Promise(r => { resolve = r; }));
    render(<PayrollSettingsProvider><Probe /></PayrollSettingsProvider>);
    expect(screen.queryByTestId('period')).toBeNull();
    resolve({ data: { payroll_closing_day: 21 }, error: null });
    expect(await screen.findByTestId('period')).toHaveTextContent('21:2026-09-22:2026-10-21');
  });

  it('updates calculations after saving and restores the saved value after reopening', async () => {
    db.single.mockResolvedValueOnce({ data: { payroll_closing_day: 20 }, error: null })
      .mockResolvedValue({ data: { payroll_closing_day: 21 }, error: null });
    const view = render(<PayrollSettingsProvider><Probe /></PayrollSettingsProvider>);
    await screen.findByTestId('period');
    fireEvent.click(screen.getByText('Save'));
    await waitFor(() => expect(getPayrollClosingDay()).toBe(21));
    expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ payroll_closing_day: 21 }));
    expect(screen.getByTestId('period')).toHaveTextContent('21:2026-09-22:2026-10-21');
    view.unmount();
    setPayrollClosingDay(20);
    render(<PayrollSettingsProvider><Probe /></PayrollSettingsProvider>);
    expect(await screen.findByTestId('period')).toHaveTextContent('21:2026-09-22:2026-10-21');
  });

  it('does not use a default period silently when loading fails', async () => {
    db.single.mockResolvedValue({ data: null, error: new Error('offline') });
    render(<PayrollSettingsProvider><Probe /></PayrollSettingsProvider>);
    await screen.findByRole('button', { name: 'Tentar novamente' });
    expect(screen.queryByTestId('period')).toBeNull();
  });
});
describe('describeSettingsError', () => {
  it('explica a falta de acesso e mostra o código técnico', async () => {
    const { describeSettingsError } = await import('./usePayrollSettings');
    expect(describeSettingsError({ code: 'PGRST116', message: 'no rows' })).toMatch(/aguardando aprovação.*\(PGRST116 · no rows\)/);
    expect(describeSettingsError({ status: 401, message: 'JWT expired' })).toMatch(/sessão expirou/);
    expect(describeSettingsError(new Error('Failed to fetch'))).toMatch(/conexão.*Failed to fetch/);
  });
});
