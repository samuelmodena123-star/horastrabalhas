import { describe, expect, it } from 'vitest';
import { passwordChecks, passwordErrorMessage, passwordLevel } from './passwordStrength';

describe('passwordLevel', () => {
  it('classifica pelo tamanho e pela variedade', () => {
    expect(passwordLevel('')).toBe('vazia');
    expect(passwordLevel('ab1')).toBe('curta');
    expect(passwordLevel('abcdefgh')).toBe('fraca');
    expect(passwordLevel('cafe2026')).toBe('media');
    expect(passwordLevel('Cafe-Forte-2026')).toBe('forte');
  });

  it('senha óbvia é fraca mesmo longa', () => {
    expect(passwordLevel('123456789')).toBe('fraca');
    expect(passwordLevel('aaaaaaaa')).toBe('fraca');
    expect(passwordLevel('Senha123')).toBe('fraca');
    expect(passwordLevel('senha123')).toBe('fraca');
  });

  it('senha com o próprio nome não passa na dica "nada óbvio"', () => {
    const notCommon = passwordChecks('Marina#2026', 'Marina Souza').find(c => c.id === 'notCommon');
    expect(notCommon?.ok).toBe(false);
    expect(passwordLevel('Marina#2026', 'Marina Souza')).toBe('fraca');
  });
});

describe('passwordErrorMessage', () => {
  it('traduz os erros de senha do servidor', () => {
    expect(passwordErrorMessage({ message: 'Password should be at least 6 characters.' })).toBe('A senha precisa ter pelo menos 6 caracteres.');
    expect(passwordErrorMessage({ code: 'weak_password', message: 'Password is known to be weak and easy to guess, please choose a different one.' })).toMatch(/vazado/);
    expect(passwordErrorMessage({ message: 'Invalid login credentials' })).toBeNull();
    expect(passwordErrorMessage(null)).toBeNull();
  });
});
