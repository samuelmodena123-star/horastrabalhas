import { describe, expect, it } from 'vitest';
import { nextReminder } from './reminders';
import type { DaySchedule } from './schedule';
import type { TimeRecord } from '@/types/timeRecord';

const day = (over: Partial<DaySchedule> = {}): DaySchedule => ({
  userId: 'u', date: '2026-07-06', works: true, entry1: '08:00', exit1: '12:00', entry2: '13:00', exit2: '17:00',
  expectedMinutes: 480, punches: 4, source: 'regra_geral', ...over,
});
const rec = (over: Partial<TimeRecord>): TimeRecord => ({ id: 'r', date: '2026-07-06', dayType: 'work', totalMinutes: 0, ...over });

describe('lembretes de batida', () => {
  it('lembra da próxima batida 5 minutos depois do previsto', () => {
    expect(nextReminder(day(), undefined, 7 * 60)).toMatchObject({ field: 'entry1', atMinutes: 8 * 60 + 5 });
    expect(nextReminder(day(), rec({ entry1: '08:00' }), 9 * 60)).toMatchObject({ field: 'exit1', atMinutes: 12 * 60 + 5 });
    expect(nextReminder(day(), rec({ entry1: '08:00', exit1: '12:00' }), 12 * 60)?.message).toBe('Não esqueça de registrar a volta do intervalo (previsto 13:00).');
  });

  it('não lembra quando não faz sentido', () => {
    expect(nextReminder(day({ works: false }), undefined, 7 * 60)).toBeNull();
    expect(nextReminder(day(), rec({ dayType: 'medical' }), 7 * 60)).toBeNull();
    expect(nextReminder(day(), rec({ entry1: '08:00', exit1: '12:00', entry2: '13:00', exit2: '17:00' }), 17 * 60)).toBeNull();
    expect(nextReminder(day(), undefined, 10 * 60)).toBeNull(); // entrada esquecida há mais de 1h
    expect(nextReminder(undefined, undefined, 7 * 60)).toBeNull();
  });

  it('plantão de 2 batidas só lembra entrada e saída', () => {
    const plantao = day({ punches: 2, entry1: '07:00', exit1: '19:00', entry2: null, exit2: null });
    expect(nextReminder(plantao, rec({ entry1: '07:00' }), 18 * 60)).toMatchObject({ field: 'exit1', atMinutes: 19 * 60 + 5 });
    expect(nextReminder(plantao, rec({ entry1: '07:00', exit1: '19:00' }), 19 * 60)).toBeNull();
  });
});
