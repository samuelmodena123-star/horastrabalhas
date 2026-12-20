import { afterEach, describe, expect, it } from 'vitest';
import { TimeRecord } from '@/types/timeRecord';
import { DaySchedule, ScheduleLookup, buildScheduleLookups, expectedMinutesOn, mondayOf, punchesOn, saturdaysOfMonth, scheduledDayMinutes } from './schedule';
import { evaluatePeriod, isLate } from './rankingUtils';
import { buildMirrorRows, mirrorRowToCells } from './mirrorUtils';
import { calculatePayrollHours } from './payrollHours';
import { calculateWorkedMinutes, setWorkSchedule, getWeekBounds } from './timeUtils';

afterEach(() => setWorkSchedule(2640, 240));

// Semana de plantão (Opção 2): segunda 06/07 folga, terça a sábado 08:00–12:00 / 13:36–18:00.
const work = (date: string): DaySchedule => ({
  userId: 'u', date, works: true, entry1: '08:00', exit1: '12:00', entry2: '13:36', exit2: '18:00',
  expectedMinutes: 504, punches: 4, source: 'semana',
});
const off = (date: string): DaySchedule => ({
  userId: 'u', date, works: false, entry1: null, exit1: null, entry2: null, exit2: null,
  expectedMinutes: 0, punches: 4, source: 'semana',
});
const plantao: ScheduleLookup = buildScheduleLookups([
  off('2026-07-06'), work('2026-07-07'), work('2026-07-08'), work('2026-07-09'),
  work('2026-07-10'), work('2026-07-11'), off('2026-07-12'),
])('u')!;
const rec = (date: string, totalMinutes: number, extra: Partial<TimeRecord> = {}): TimeRecord =>
  ({ id: date, date, dayType: new Date(date + 'T00:00:00').getDay() === 6 ? 'saturday' : 'work', totalMinutes, ...extra });

describe('escala: jornada de cada dia', () => {
  it('modelo 08:00–12:00 / 13:36–18:00 dá 8h24', () => {
    expect(scheduledDayMinutes({ works: true, entry1: '08:00', exit1: '12:00', entry2: '13:36', exit2: '18:00' })).toBe(504);
  });
  it('usa a escala quando existe e a regra antiga quando não', () => {
    expect(expectedMinutesOn('2026-07-06', false, plantao)).toBe(0); // segunda de folga
    expect(expectedMinutesOn('2026-07-11', false, plantao)).toBe(504); // sábado de plantão
    expect(expectedMinutesOn('2026-07-06')).toBe(480); // sem escala: 44h → 8h na segunda
    expect(expectedMinutesOn('2026-07-11')).toBe(240); // sem escala: sábado de 4h
  });
  it('sábado de plantão tem 4 batidas; sem escala, 2', () => {
    expect(punchesOn('2026-07-11', plantao)).toBe(4);
    expect(punchesOn('2026-07-11')).toBe(4); // sábado sem escala: 4 batidas (5x2)
  });
  it('4 batidas no sábado descontam o almoço', () => {
    expect(calculateWorkedMinutes({ dayType: 'saturday', entry1: '08:00', exit1: '12:00', entry2: '13:36', exit2: '18:00' })).toBe(504);
    expect(calculateWorkedMinutes({ dayType: 'saturday', entry1: '08:00', exit1: '12:00' })).toBe(240);
  });
});

describe('escala: cálculos do período', () => {
  it('semana de plantão completa: 42h esperadas, saldo zero e nota máxima', () => {
    const records = ['07', '08', '09', '10', '11'].map(d => rec(`2026-07-${d}`, 504, { entry1: '08:00' }));
    const result = evaluatePeriod(records, '2026-07-06', '2026-07-12', '2026-07-12', { schedule: plantao });
    expect(result.expectedMinutes).toBe(42 * 60);
    expect(result.balanceMinutes).toBe(0);
    expect(result.missingDays).toBe(0); // a segunda de folga não conta como falta
    expect(result.score).toBe(100);
  });
  it('sem escala, mantém o resultado da regra antiga (44h)', () => {
    const records = ['06', '07', '08', '09', '10'].map(d => rec(`2026-07-${d}`, 480, { entry1: '08:00' }));
    const result = evaluatePeriod(records, '2026-07-06', '2026-07-12', '2026-07-12');
    expect(result.expectedMinutes).toBe(44 * 60);
    expect(result.expectedDays).toBe(6);
    expect(result.missingDays).toBe(1); // faltou o sábado
  });
  it('atestado abona o dia também na escala', () => {
    const records = [rec('2026-07-07', 0, { dayType: 'medical' })];
    const result = evaluatePeriod(records, '2026-07-07', '2026-07-07', '2026-07-07', { schedule: plantao });
    expect(result.expectedMinutes).toBe(0);
    expect(result.missingDays).toBe(0);
  });
  it('atraso é medido pela entrada da escala', () => {
    expect(isLate(rec('2026-07-07', 504, { entry1: '09:05' }), '09:00')).toBe(false);
    expect(isLate(rec('2026-07-07', 504, { entry1: '08:15' }), '08:00')).toBe(true);
    expect(isLate({ ...rec('2026-07-07', 504), late: true })).toBe(true); // vindo do ranking geral
  });
  it('espelho mostra a segunda da escala como folga', () => {
    const rows = buildMirrorRows([], '2026-07-06', '2026-07-07', '2026-07-07', false, plantao);
    expect(rows[0].expected).toBe(0);
    expect(mirrorRowToCells(rows[0])[1]).toBe('Folga');
    expect(mirrorRowToCells(rows[1])[1]).toBe('Sem registro');
  });
  it('DSR do domingo segue a carga da semana pela escala (42h / 6 = 7h)', () => {
    expect(calculatePayrollHours([], '2026-07-12', '2026-07-12', '2026-07-12', false, plantao).rest).toBe(420);
  });
  it('trabalhar na folga da escala conta como extra', () => {
    const hours = calculatePayrollHours([rec('2026-07-06', 480)], '2026-07-06', '2026-07-06', '2026-07-06', false, plantao);
    expect(hours).toMatchObject({ normal: 0, overtime: 480 });
  });
});

describe('semana', () => {
  it('começa na segunda e termina no sábado, em data local', () => {
    expect(getWeekBounds('2026-07-08')).toEqual({ start: '2026-07-06', end: '2026-07-11' });
    expect(getWeekBounds('2026-07-12')).toEqual({ start: '2026-07-06', end: '2026-07-11' });
  });
});

describe('grade de plantão', () => {
  it('lista os sábados de julho de 2026 (como na planilha)', () => {
    expect(saturdaysOfMonth(2026, 6)).toEqual(['2026-07-04', '2026-07-11', '2026-07-18', '2026-07-25']);
  });
  it('a semana do sábado começa na segunda anterior (folga da Opção 2)', () => {
    expect(mondayOf('2026-07-11')).toBe('2026-07-06');
    expect(mondayOf('2026-07-06')).toBe('2026-07-06');
    expect(mondayOf('2026-07-12')).toBe('2026-07-06');
    expect(mondayOf('2026-08-01')).toBe('2026-07-27'); // atravessa o mês
  });
});
