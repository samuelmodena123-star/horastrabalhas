import { describe, expect, it } from 'vitest';
import { canCorrectPunch, checkNewPunchesAreNow, getPunchToday, PUNCH_NOT_NOW_MESSAGE, punchFields, validatePunchSequence } from './punchRules';
import { TimeRecord } from '@/types/timeRecord';
import { calculateWorkedMinutes, getExpectedMinutesForDay, setWorkSchedule } from './timeUtils';
const record: TimeRecord = { id: '1', date: '2026-12-17', dayType: 'work', entry1: '08:00', totalMinutes: 0, punchRecordedAt: { entry1: '2026-12-17T12:00:00Z' } };
describe('progressive punches', () => {
  it('uses the number of punches from the schedule', () => { expect(punchFields('work', 4)).toHaveLength(4); expect(punchFields('saturday', 2)).toEqual(['entry1', 'exit1']); expect(punchFields('saturday', 4)).toHaveLength(4); expect(punchFields('medical', 4)).toEqual([]); });
  it('accepts the first punch without requiring the rest', () => expect(validatePunchSequence({ entry1: '08:00' }, punchFields('work', 4))).toBeUndefined());
  it('rejects skipped and out-of-order punches', () => { expect(validatePunchSequence({ exit1: '12:00' }, punchFields('work', 4))).toBeTruthy(); expect(validatePunchSequence({ entry1: '12:00', exit1: '08:00' }, punchFields('work', 4))).toBeTruthy(); });
  it('allows correction before the configured deadline and blocks at the deadline', () => { expect(canCorrectPunch(record, 'entry1', 15, Date.parse('2026-12-17T12:14:59Z'))).toBe(true); expect(canCorrectPunch(record, 'entry1', 15, Date.parse('2026-12-17T12:15:00Z'))).toBe(false); });
  it('zero disables correction and legacy punches without timestamps remain locked', () => { expect(canCorrectPunch(record, 'entry1', 0, Date.parse('2026-12-17T12:01:00Z'))).toBe(false); expect(canCorrectPunch({ ...record, punchRecordedAt: {} }, 'entry1', 15)).toBe(false); });
  it('uses the save timestamp rather than the entered hour for tolerance', () => expect(canCorrectPunch({ ...record, entry1: '01:00' }, 'entry1', 15, Date.parse('2026-12-17T12:10:00Z'))).toBe(true));
  it('shows partial negative and complete positive balances against the scale', () => { setWorkSchedule(2640, 240); const expected = getExpectedMinutesForDay('work'); expect(calculateWorkedMinutes({ dayType: 'work', entry1: '08:00', exit1: '12:00' }) - expected).toBe(-240); expect(calculateWorkedMinutes({ dayType: 'work', entry1: '08:00', exit1: '12:00', entry2: '13:00', exit2: '18:00' }) - expected).toBe(60); });
  it('keeps UTC midnight within the employee UTC-4 day', () => expect(getPunchToday(new Date('2026-12-18T01:07:00Z'))).toBe('2026-12-17'));
});

describe('batida nova com a hora de agora (0036)', () => {
  // 14:00Z = 10:00 em Porto Velho (UTC−4).
  const now = new Date('2027-01-05T14:00:00Z');
  const fields = ['entry1', 'exit1'] as const;
  it('aceita a hora atual e a folga de 5 minutos', () => {
    expect(checkNewPunchesAreNow({ entry1: '10:00' }, undefined, fields, now)).toBeUndefined();
    expect(checkNewPunchesAreNow({ entry1: '09:55' }, undefined, fields, now)).toBeUndefined();
    expect(checkNewPunchesAreNow({ entry1: '10:05' }, undefined, fields, now)).toBeUndefined();
  });
  it('recusa horário digitado longe de agora', () => {
    expect(checkNewPunchesAreNow({ entry1: '08:00' }, undefined, fields, now)).toBe(PUNCH_NOT_NOW_MESSAGE);
    expect(checkNewPunchesAreNow({ entry1: '10:06' }, undefined, fields, now)).toBe(PUNCH_NOT_NOW_MESSAGE);
  });
  it('não confere de novo as batidas que já estavam salvas', () => {
    expect(checkNewPunchesAreNow({ entry1: '08:00', exit1: '10:01' }, { entry1: '08:00' }, fields, now)).toBeUndefined();
  });
});
