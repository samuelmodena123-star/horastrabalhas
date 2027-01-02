import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Employee } from '@/hooks/useEmployees';
import { getPayrollPeriod, getPayrollPeriodForDate } from '@/utils/timeUtils';

vi.mock('@/hooks/useScheduleDays', () => ({ useScheduleDays: () => ({ forUser: () => undefined }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { RecordsManager } from './RecordsManager';

// Dados fictícios.
const ana: Employee = {
  user_id: 'a', name: 'Ana Exemplo', sector: 'analista_fiscal', active: true, isAdmin: false, saturdayCompensation: false,
  workScheduleId: null, trackingStart: null, bankOpeningMinutes: null, approvalStatus: 'aprovado', hourTracking: true,
};
const minutes = (text: string) => { const [h, m] = text.replace(/[+-]/, '').split(':').map(Number); return h * 60 + m; };

describe('RecordsManager: saldo do período', () => {
  beforeEach(() => {
    // Hoje = segundo dia do período: só pode cobrar no máximo dois dias de jornada.
    const p = getPayrollPeriodForDate('2027-03-15');
    const { start } = getPayrollPeriod(p.year, p.month);
    const d = new Date(start + 'T12:00:00'); d.setDate(d.getDate() + 1);
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(d);
  });
  afterEach(() => { vi.useRealTimers(); cleanup(); });

  it('não cobra os dias do período que ainda não chegaram', () => {
    render(<RecordsManager employees={[ana]} records={[]} onUpdate={vi.fn()} onDelete={vi.fn()} onReload={vi.fn()} />);
    const card = screen.getByText('Ana Exemplo').closest('button')!;
    const balance = card.textContent!.match(/[+-]\d{2,3}:\d{2}/)?.[0] ?? '00:00';
    expect(minutes(balance)).toBeLessThanOrEqual(2 * 9 * 60);
  });
});
