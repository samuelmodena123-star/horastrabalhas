import { describe, expect, it } from 'vitest';
import { birthdayLabel, daysUntil, isValidBirthDate, whenLabel } from './birthdays';

describe('aniversários', () => {
  it('mostra só dia e mês', () => expect(birthdayLabel('2099-01-03')).toBe('03/01'));
  it('conta os dias até o aniversário, virando o ano', () => {
    expect(daysUntil('2099-12-29', '2099-12-29')).toBe(0);
    expect(daysUntil('2099-12-29', '2100-01-03')).toBe(5);
  });
  it('escreve quando é', () => {
    expect(whenLabel(0)).toBe('hoje');
    expect(whenLabel(1)).toBe('amanhã');
    expect(whenLabel(5)).toBe('em 5 dias');
  });
  it('recusa data no futuro ou antes de 1900', () => {
    expect(isValidBirthDate('1990-05-17', '2099-01-01')).toBe(true);
    expect(isValidBirthDate('2099-01-02', '2099-01-01')).toBe(false);
    expect(isValidBirthDate('1899-12-31', '2099-01-01')).toBe(false);
    expect(isValidBirthDate('', '2099-01-01')).toBe(false);
  });
});
