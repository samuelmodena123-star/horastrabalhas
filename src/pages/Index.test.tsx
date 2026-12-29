import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPunchToday } from '@/utils/punchRules';
import { isSunday } from '@/utils/timeUtils';
import { TimeMirror } from '@/components/TimeMirror';
import Index from './Index';

const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], isAdmin: false, free: false, user: { id: 'u1', email: 'ana@example.com' } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: db.user, isAdmin: db.isAdmin, profile: { name: 'Ana', hour_tracking: !db.free } }) }));
vi.mock('@/hooks/usePayrollSettings', () => ({ usePayrollSettings: () => ({ revision: 0, punchEditToleranceMinutes: 15 }) }));
vi.mock('@/components/Header', () => ({ Header: () => null }));
vi.mock('@/integrations/supabase/client', () => {
  // Imita a API: no máximo 1000 linhas por resposta, com ou sem range.
  const query = (table: string) => {
    let from = 0;
    let to = 999;
    let inserted: Record<string, unknown> | undefined;
    const builder: Record<string, unknown> = {
      insert: (row: Record<string, unknown>) => {
        inserted = { id: `r${db.rows.length}`, punch_recorded_at: {}, ...row };
        db.rows.push(inserted);
        return builder;
      },
      range: (a: number, b: number) => { from = a; to = Math.min(b, a + 999); return builder; },
      then: (resolve: (value: unknown) => void) => setTimeout(() => resolve(inserted
        ? { data: inserted, error: null }
        : { data: table === 'time_records' ? db.rows.slice(from, to + 1) : [], count: table === 'time_records' ? db.rows.length : 0, error: null }), 5),
    };
    for (const name of ['select', 'order', 'eq', 'single', 'maybeSingle', 'lte', 'gte', 'in', 'or', 'limit']) builder[name] = () => builder;
    return builder;
  };
  // Sem escala cadastrada (rpc schedule_days vazio): vale a regra geral.
  const rpc = () => Promise.resolve({ data: [], error: null });
  return { supabase: { from: query, rpc } };
});

const wrap = (ui: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient()}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>
);
const renderIndex = () => render(wrap(<Index />));
const openRegister = async () => fireEvent.mouseDown(await screen.findByRole('tab', { name: /Registrar/ }), { button: 0 });
const setNow = (iso: string) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)); };

beforeEach(() => { db.rows = []; db.isAdmin = false; db.free = false; setNow('2026-12-17T14:00:00Z'); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('registro de ponto', () => {
  it('continua na aba Registrar, sem tela de carregamento, após salvar a batida', async () => {
    expect(isSunday(getPunchToday())).toBe(false);
    renderIndex();
    await openRegister();
    const loadings: boolean[] = [];
    const observer = new MutationObserver(() => loadings.push(!!screen.queryByText('Carregando...')));
    observer.observe(document.body, { childList: true, subtree: true });
    // Fora do act do React, para não agrupar os estados intermediários.
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    env.IS_REACT_ACT_ENVIRONMENT = false;
    (await screen.findByRole('button', { name: /Registrar agora · Entrada 1/ })).click();
    await vi.waitFor(() => { if (!screen.queryByText('Saída 1', { selector: 'strong' })) throw new Error('aguardando recarga'); });
    env.IS_REACT_ACT_ENVIRONMENT = true;
    observer.disconnect();
    expect(loadings).not.toContain(true);
    expect(screen.getByRole('tab', { selected: true }).textContent).toContain('Registrar');
  });

  it('carrega os registros além do limite de 1000 linhas da API', async () => {
    db.rows = Array.from({ length: 2000 }, (_, i) => ({ id: `o${i}`, user_id: 'outro', date: '2026-01-05', day_type: 'work', total_minutes: 0 }));
    db.rows.push({ id: 'novo', user_id: 'u1', date: '2026-12-17', day_type: 'work', entry1: '08:00', total_minutes: 0, punch_recorded_at: {} });
    renderIndex();
    await openRegister();
    expect(await screen.findByRole('button', { name: /Registrar agora · Saída 1/ })).toBeTruthy();
  });

  it('só o administrador escolhe feriado, férias ou atestado', async () => {
    renderIndex();
    await openRegister();
    // Para o colaborador o tipo do dia é só uma linha de informação, sem botões.
    expect(await screen.findByText('Dia Útil')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dia Útil' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Feriado trabalhado/ })).toBeNull();
    cleanup();
    db.isAdmin = true;
    renderIndex();
    await openRegister();
    await waitFor(() => expect(screen.getByRole('button', { name: /Feriado trabalhado/ })).toBeTruthy());
  });

  it('ponto livre: sem Registrar, Espelho, batida nem saldo no Início', async () => {
    db.free = true;
    renderIndex();
    expect(await screen.findByText('Ponto livre')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Registrar/ })).toBeNull();
    expect(screen.queryByRole('tab', { name: /Espelho/ })).toBeNull();
    expect(screen.queryByText('Saldo do período')).toBeNull();
    expect(screen.queryByText('Jornada de hoje')).toBeNull();
  });

  it('o espelho usa o dia de Manaus depois das 20h', () => {
    setNow('2026-12-18T01:00:00Z');
    render(wrap(<TimeMirror records={[]} initialPeriod={{ year: 2026, month: 11 }} />));
    expect(screen.getByText('hoje').parentElement?.textContent).toContain('17/12');
  });
});
