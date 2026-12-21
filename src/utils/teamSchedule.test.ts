import { describe, expect, it } from 'vitest';
import type { TeamDay } from '@/hooks/useTeamSchedule';
import { addDays, changesBetween, peopleWithSector, scheduledOn, vacationsBetween } from './teamSchedule';

// Dados fictícios.
const day = (userId: string, date: string, works: boolean, source: string, sector?: string): TeamDay =>
  ({ userId, name: userId.toUpperCase(), date, works, source, sector });

const days: TeamDay[] = [
  day('ana', '2027-01-09', true, 'escala', 'analista_fiscal'),
  day('bia', '2027-01-09', true, 'escala', 'assistente_administrativo'),
  day('caio', '2027-01-09', true, 'regra_geral', 'assistente_administrativo'),
  day('dani', '2027-01-09', false, 'escala', 'assistente_administrativo'),
  day('bia', '2027-01-05', false, 'ajuste', 'assistente_administrativo'),
  day('ana', '2027-01-12', true, 'ajuste', 'analista_fiscal'),
];

describe('escala da equipe compacta', () => {
  it('soma dias atravessando o mês', () => {
    expect(addDays('2027-01-30', 3)).toBe('2027-02-02');
  });

  it('conta só quem foi escalado de verdade (sem a regra geral)', () => {
    expect(scheduledOn(days, '2027-01-09', 'todos').map(d => d.userId)).toEqual(['ana', 'bia']);
  });

  it('filtra por função', () => {
    expect(scheduledOn(days, '2027-01-09', 'assistente_administrativo').map(d => d.userId)).toEqual(['bia']);
    expect(scheduledOn(days, '2027-01-09', 'analista_fiscal').map(d => d.userId)).toEqual(['ana']);
  });

  it('sem a 0027 (sem função) o filtro não esconde ninguém', () => {
    const old = days.map(d => ({ ...d, sector: undefined }));
    expect(scheduledOn(old, '2027-01-09', 'analista_fiscal')).toHaveLength(2);
    expect(peopleWithSector(old)).toEqual([]);
  });

  it('folgas e trocas só dentro do período', () => {
    expect(changesBetween(days, '2027-01-04', '2027-01-10', 'todos').map(d => d.userId)).toEqual(['bia']);
    expect(changesBetween(days, '2027-01-04', '2027-01-12', 'analista_fiscal').map(d => d.userId)).toEqual(['ana']);
  });

  it('uma pessoa por linha no filtro', () => {
    expect(peopleWithSector(days)).toHaveLength(4);
  });
});

describe('férias na escala da equipe', () => {
  const ferias = (date: string) => ({ userId: 'carla', name: 'Carla Teste', sector: 'analista_fiscal', date, works: false, source: 'ferias' });
  const team = [
    ...['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'].map(ferias),
    { userId: 'davi', name: 'Davi Teste', sector: 'analista_fiscal', date: '2027-01-05', works: false, source: 'ajuste' },
  ];

  it('uma linha por pessoa, com o primeiro e o último dia', () => {
    expect(vacationsBetween(team, '2027-01-04', '2027-01-10', 'todos'))
      .toEqual([{ userId: 'carla', name: 'Carla Teste', start: '2027-01-04', until: '2027-01-08' }]);
  });

  it('dias de férias não entram em "folgas e trocas"', () => {
    expect(changesBetween(team, '2027-01-04', '2027-01-10', 'todos').map(d => d.userId)).toEqual(['davi']);
  });

  it('respeita o período e o filtro de função', () => {
    expect(vacationsBetween(team, '2027-01-09', '2027-01-15', 'todos')).toEqual([]);
    expect(vacationsBetween(team, '2027-01-04', '2027-01-10', 'assistente_administrativo')).toEqual([]);
  });
});
