import { describe, expect, it } from 'vitest';
import { describeFunctionError } from './functionErrors';

describe('erros das funções do Lovable Cloud', () => {
  it('usa a mensagem da própria função quando ela existe', () => {
    expect(describeFunctionError('ler-espelho', 402, { error: 'Os créditos de IA do projeto acabaram.' })).toBe('Os créditos de IA do projeto acabaram.');
  });
  it('função não publicada', () => {
    expect(describeFunctionError('ler-espelho', 404, { code: 'NOT_FOUND', message: 'Requested function was not found' }))
      .toBe('A função ler-espelho não está publicada no Lovable Cloud (código 404).');
  });
  it('sessão vencida e tempo esgotado', () => {
    expect(describeFunctionError('ler-espelho', 401, { message: 'Invalid JWT' })).toMatch(/sessão expirou/);
    expect(describeFunctionError('ler-espelho', 546, null)).toMatch(/demorou demais/);
  });
  it('sem internet', () => {
    expect(describeFunctionError('ler-espelho', undefined, null, 'FunctionsFetchError')).toMatch(/Sem conexão/);
  });
  it('outro erro mostra o código e o detalhe', () => {
    expect(describeFunctionError('ler-espelho', 500, { message: 'boom' })).toBe('A função ler-espelho falhou (código 500): boom.');
  });
});
