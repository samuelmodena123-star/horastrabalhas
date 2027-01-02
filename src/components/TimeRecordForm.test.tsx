import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TimeRecordForm } from './TimeRecordForm';
import type { TimeRecord } from '@/types/timeRecord';

// Segunda-feira fictícia; as três primeiras batidas foram salvas há horas (fora dos 15 minutos).
vi.mock('@/utils/punchRules', async importOriginal => ({
  ...(await importOriginal<typeof import('@/utils/punchRules')>()),
  getPunchToday: () => '2099-03-02',
  getPunchTime: () => '16:18',
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/hooks/usePayrollSettings', () => ({ usePayrollSettings: () => ({ punchEditToleranceMinutes: 15 }) }));
vi.mock('@/hooks/useHolidays', () => ({ useHolidays: () => ({ byDate: new Map() }) }));
vi.mock('@/hooks/useScheduleDays', () => ({ useScheduleDays: () => ({ forUser: () => undefined }) }));
vi.mock('./RecordHistory', () => ({ RecordHistory: () => null }));
vi.mock('./AdjustmentRequest', () => ({ AdjustmentRequest: () => <button type="button">Pedir ajuste deste dia</button> }));
afterEach(cleanup);

const old = '2000-01-01T12:00:00Z';
const partial = {
  id: 'r1', userId: 'u1', date: '2099-03-02', dayType: 'work', entry1: '08:20', exit1: '11:20', entry2: '12:56', exit2: '', totalMinutes: 180,
  punchRecordedAt: { entry1: old, exit1: old, entry2: old },
} as TimeRecord;
const renderForm = (record?: TimeRecord) => render(
  <TimeRecordForm selectedDate="2099-03-02" existingRecord={record} onSave={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />,
);

describe('TimeRecordForm', () => {
  it('com batidas protegidas e uma ainda livre: registra a próxima e também deixa pedir ajuste', () => {
    renderForm(partial);
    expect(screen.getByRole('button', { name: /Registrar agora · Saída 2/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pedir ajuste deste dia' })).toBeTruthy();
  });

  it('hoje, mesmo sem batida protegida, mostra o pedido de ajuste (para quem esqueceu de bater)', () => {
    renderForm();
    expect(screen.getByRole('button', { name: 'Pedir ajuste deste dia' })).toBeTruthy();
  });
});
