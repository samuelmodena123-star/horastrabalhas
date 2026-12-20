import { describe, expect, it } from 'vitest';
import { describeChange, HistoryEntry, whoChanged } from './recordHistory';

const base: HistoryEntry = { id: 1, action: 'alterado', changedBy: 'adm', changedAt: '2026-07-06T15:00:00Z', oldValues: null, newValues: null };

describe('histórico do ponto', () => {
  it('descreve só o que mudou, em português', () => {
    const lines = describeChange({ ...base, oldValues: { exit1: '12:00:00', total_minutes: 240 }, newValues: { exit1: '12:30:00', total_minutes: 270 } });
    expect(lines).toEqual(['Saída 1: 12:00 → 12:30', 'Total: 04:00 → 04:30']);
  });

  it('na criação mostra só o que foi preenchido', () => {
    const lines = describeChange({ ...base, action: 'criado', newValues: { day_type: 'work', entry1: '08:00:00', exit1: null, total_minutes: 0, observation: null } });
    expect(lines).toEqual(['Tipo do dia: Dia Útil', 'Entrada 1: 08:00']);
  });

  it('mostra quem fez a alteração', () => {
    expect(whoChanged(base, 'colab')).toBe('Gestão');
    expect(whoChanged({ ...base, changedBy: 'colab' }, 'colab')).toBe('Colaborador');
    expect(whoChanged({ ...base, changedBy: null }, 'colab')).toBe('Sistema');
    expect(describeChange({ ...base, action: 'apagado' })).toEqual(['Registro do dia apagado']);
  });
});
