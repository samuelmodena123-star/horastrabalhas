import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TeamSchedule } from './TeamSchedule';

// Equipe fictícia. "Hoje" é segunda 04/01/2027: o próximo sábado é 09/01.
const row = (user_id: string, sector: string, date: string, works: boolean, source: string) =>
  ({ user_id, name: user_id, sector, date, works, source });
const team = [
  row('Ana', 'analista_fiscal', '2027-01-09', true, 'escala'),
  row('Bia', 'assistente_administrativo', '2027-01-09', true, 'escala'),
  row('Caio', 'assistente_administrativo', '2027-01-09', true, 'regra_geral'),
  row('Bia', 'assistente_administrativo', '2027-01-16', true, 'escala'),
  // Seis folgas na semana: só cinco aparecem antes do "ver todas".
  ...['05', '06', '07', '08', '09', '10'].map((d, i) =>
    row(`Pessoa ${i + 1}`, 'assistente_administrativo', `2027-01-${d}`, false, 'ajuste')),
];
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: async () => ({ data: team, error: null }) } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'Bia' } }) }));
vi.mock('@/utils/punchRules', () => ({ getPunchToday: () => '2027-01-04' }));

afterEach(cleanup);

const renderIt = () => render(<QueryClientProvider client={new QueryClient()}><TeamSchedule /></QueryClientProvider>);

describe('TeamSchedule', () => {
  it('abre o próximo sábado e conta só quem foi escalado', async () => {
    renderIt();
    expect(await screen.findByText('Sáb 09/01 · 2 escalados')).toBeTruthy();
    expect(screen.queryByText('Caio')).toBeNull(); // regra geral não conta
  });

  it('troca de sábado e filtra por função', async () => {
    renderIt();
    await screen.findByText('Sáb 09/01 · 2 escalados');
    fireEvent.click(screen.getByRole('button', { name: 'Analistas' }));
    expect(screen.getByText('Sáb 09/01 · 1 escalado')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '16/01' }));
    expect(screen.getByText('Sáb 16/01 · ninguém escalado')).toBeTruthy();
  });

  it('mostra até 5 folgas e o "ver todas"', async () => {
    renderIt();
    await screen.findByText('Folgas e trocas nos próximos 7 dias');
    expect(screen.queryByText(/Pessoa 6/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ver todas (6)' }));
    expect(screen.getByText(/Pessoa 6/)).toBeTruthy();
  });
});
