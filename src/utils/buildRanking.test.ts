import { describe, it, expect } from 'vitest';
import { buildRanking, RankingDayRow } from './rankingUtils';

const day = (user: string, date: string, extra: Partial<RankingDayRow> = {}): RankingDayRow => ({
  user_id: user, name: user.toUpperCase(), sector: 'analista_fiscal', saturday_compensation: false,
  date, expected_minutes: 504, day_type: 'work', total_minutes: 504, late: false, justified: false, reward_points: 0, ...extra,
});
const week = ['2026-07-06', '2026-07-07', '2026-07-08', '2026-07-09', '2026-07-10'];

describe('buildRanking (dados da função ranking_period)', () => {
  it('quem cumpre a escala fica à frente de quem atrasa e falta', () => {
    const rows = [
      ...week.map(d => day('ana', d)),
      ...week.map((d, i) => day('bia', d, i === 0 ? { day_type: null, total_minutes: 0 } : { late: true })),
    ];
    const ranking = buildRanking(rows, week[0], week[4], '2026-07-31');
    expect(ranking.map(r => r.user_id)).toEqual(['ana', 'bia']);
    expect(ranking[0].result.expectedMinutes).toBe(5 * 504);
    expect(ranking[1].result.missingDays).toBe(1);
    expect(ranking[1].result.lateDays).toBe(4);
  });

  it('dia de folga pela escala (0 previsto) não conta como falta', () => {
    const rows = [...week.map(d => day('ana', d)), day('ana', '2026-07-11', { expected_minutes: 0, day_type: null, total_minutes: 0 })];
    const [ana] = buildRanking(rows, week[0], '2026-07-11', '2026-07-31');
    expect(ana.result.missingDays).toBe(0);
  });

  it('atraso justificado não pesa', () => {
    const rows = week.map(d => day('ana', d, { late: true, justified: true }));
    const [ana] = buildRanking(rows, week[0], week[4], '2026-07-31');
    expect(ana.result.lateDays).toBe(0);
    expect(ana.result.justifiedDays).toBe(5);
  });
});
