import { describe, expect, it } from 'vitest';
import { todayStatus } from './todayStatus';
import type { DaySchedule } from './schedule';
import type { TimeRecord } from '@/types/timeRecord';

const day = (over: Partial<DaySchedule> = {}): DaySchedule => ({
  userId: 'u', date: '2026-07-06', works: true, entry1: '08:00', exit1: '12:00', entry2: '13:00', exit2: '17:00',
  expectedMinutes: 480, punches: 4, source: 'regra_geral', ...over,
});
const rec = (over: Partial<TimeRecord>): TimeRecord => ({ id: 'r', date: '2026-07-06', dayType: 'work', totalMinutes: 0, ...over });

describe('situação de hoje', () => {
  it('antes de bater: aguardando, atrasado e sem entrada', () => {
    expect(todayStatus(day(), undefined, '08:05')).toBe('aguardando');
    expect(todayStatus(day(), undefined, '08:11')).toBe('atrasado');
    expect(todayStatus(day(), undefined, '17:00')).toBe('sem_entrada');
    expect(todayStatus(day({ works: false }), undefined, '10:00')).toBe('folga');
    expect(todayStatus(day({ source: 'antes_do_inicio', works: false }), undefined, '10:00')).toBe('antes_do_inicio');
  });

  it('acompanha as batidas do dia', () => {
    expect(todayStatus(day(), rec({ entry1: '08:00' }), '10:00')).toBe('trabalhando');
    expect(todayStatus(day(), rec({ entry1: '08:00', exit1: '12:00' }), '12:30')).toBe('intervalo');
    expect(todayStatus(day(), rec({ entry1: '08:00', exit1: '12:00', entry2: '13:00' }), '15:00')).toBe('trabalhando');
    expect(todayStatus(day(), rec({ entry1: '08:00', exit1: '12:00', entry2: '13:00', exit2: '17:00' }), '17:05')).toBe('encerrou');
  });

  it('plantão de 2 batidas encerra na primeira saída; atestado é ausência', () => {
    const plantao = day({ punches: 2, entry1: '07:00', exit1: '19:00', entry2: null, exit2: null });
    expect(todayStatus(plantao, rec({ entry1: '07:00', exit1: '19:00' }), '19:10')).toBe('encerrou');
    expect(todayStatus(plantao, undefined, '19:00')).toBe('sem_entrada');
    expect(todayStatus(day(), rec({ dayType: 'medical' }), '10:00')).toBe('ausencia');
  });
});
