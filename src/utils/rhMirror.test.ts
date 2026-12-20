import { describe, expect, it } from 'vitest';
import { compareWithRh, minutesFromPunches, normalizeRhMirror, rhMirrorFromDb, rhMirrorToDb } from './rhMirror';
import type { MirrorRow } from './mirrorUtils';

// Dados fictícios.
const period = { start: '2026-06-26', end: '2026-07-25' };

describe('leitura do espelho do RH', () => {
  it('aceita só datas e horários válidos e ordena os dias', () => {
    const m = normalizeRhMirror({
      period_start: '2026-06-26', period_end: '2026-07-25', closing_balance: -1529, opening_balance: 12.4,
      days: [
        { date: '2026-07-07', punches: ['8:00', '12:00', 'xx', '13:00', '17:30'], worked_minutes: null, note: 'ok' },
        { date: '2026-07-06', punches: ['08:00', '12:00'], worked_minutes: 240, note: '' },
        { date: '2026-07-06', punches: [], worked_minutes: 0, note: 'repetido' },
        { date: '07/08/2026', punches: [], worked_minutes: 0, note: '' },
      ],
    }, period);
    expect(m.days.map(d => d.date)).toEqual(['2026-07-06', '2026-07-07']);
    expect(m.days[1].punches).toEqual(['08:00', '12:00', '13:00', '17:30']);
    expect(m.closingBalance).toBe(-1529);
    expect(m.openingBalance).toBe(12);
    expect(m.normal).toBeNull();
  });

  it('usa o período aberto no app quando a IA não lê o período', () => {
    const m = normalizeRhMirror({ period_start: null, days: 'nada' }, period);
    expect([m.periodStart, m.periodEnd, m.days]).toEqual(['2026-06-26', '2026-07-25', []]);
    expect(normalizeRhMirror(null, period).days).toEqual([]);
  });

  it('soma as batidas em pares', () => {
    expect(minutesFromPunches(['08:00', '12:00', '13:00', '17:30'])).toBe(510);
    expect(minutesFromPunches(['22:00', '02:00'])).toBe(240);
    expect(minutesFromPunches(['08:00'])).toBe(0);
  });

  it('volta igual depois de salvar e ler do banco', () => {
    const m = normalizeRhMirror({ closing_balance: -60, days: [{ date: '2026-07-06', punches: ['08:00', '12:00'], worked_minutes: null, note: 'x' }] }, period);
    expect(rhMirrorFromDb(rhMirrorToDb(m, 'u'))).toEqual(m);
  });
});

describe('conferência com o app', () => {
  const row = (date: string, worked: number | null, isFuture = false): MirrorRow => ({
    date, weekday: 1, record: worked === null ? undefined : ({ totalMinutes: worked } as MirrorRow['record']),
    expected: 480, worked: worked ?? 0, balance: 0, isFuture, beforeStart: false,
  });
  const rh = normalizeRhMirror({
    days: [
      { date: '2026-07-06', punches: ['08:00', '12:00', '13:00', '17:03'], worked_minutes: null, note: '' },
      { date: '2026-07-07', punches: [], worked_minutes: 420, note: '' },
      { date: '2026-07-08', punches: [], worked_minutes: 480, note: '' },
    ],
  }, period);

  it('marca o que confere, o que diverge e o que falta de cada lado', () => {
    const rows = [row('2026-07-06', 480), row('2026-07-07', 480), row('2026-07-08', null), row('2026-07-09', 480), row('2026-07-10', null), row('2026-07-11', 480, true)];
    const result = compareWithRh(rows, rh);
    expect(result.map(r => [r.date, r.status, r.diff])).toEqual([
      ['2026-07-06', 'ok', -3],
      ['2026-07-07', 'diferente', 60],
      ['2026-07-08', 'so_rh', -480],
      ['2026-07-09', 'so_app', 480],
    ]);
  });
});
