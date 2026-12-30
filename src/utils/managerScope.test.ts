import { describe, expect, it } from 'vitest';
import { GENERAL_SCOPE, inScope, isGeneralScope, scopeLabel, scopeOf } from './managerScope';

const labels = { analista_fiscal: 'Analista Fiscal', assistente_administrativo: 'Assistente Administrativo', estagiario: 'Estagiário' };

describe('abrangência da gestão', () => {
  it('listas vazias são o quadro geral', () => {
    expect(isGeneralScope(GENERAL_SCOPE)).toBe(true);
    expect(scopeLabel(GENERAL_SCOPE, labels)).toBe('Quadro geral');
  });

  it('descreve equipes e pessoas avulsas', () => {
    expect(scopeLabel({ sectors: ['analista_fiscal'], users: [] }, labels)).toBe('Analista Fiscal');
    expect(scopeLabel({ sectors: ['analista_fiscal', 'assistente_administrativo'], users: [] }, labels)).toBe('Analista Fiscal e Assistente Administrativo');
    expect(scopeLabel({ sectors: ['analista_fiscal', 'assistente_administrativo', 'estagiario'], users: ['u1'] }, labels))
      .toBe('Analista Fiscal, Assistente Administrativo e Estagiário + 1 pessoa');
    expect(scopeLabel({ sectors: [], users: ['u1', 'u2'] }, labels)).toBe('2 pessoas');
  });

  it('quem está na equipe: pela função ou escolhido avulso', () => {
    const s = { sectors: ['analista_fiscal'], users: ['u9'] };
    expect(inScope(s, { user_id: 'u1', sector: 'analista_fiscal' })).toBe(true);
    expect(inScope(s, { user_id: 'u9', sector: 'assistente_administrativo' })).toBe(true);
    expect(inScope(s, { user_id: 'u2', sector: 'assistente_administrativo' })).toBe(false);
  });

  it('lê o perfil da 0035 e, sem ela, a função única da 0034', () => {
    expect(scopeOf({ manages_sectors: ['analista_fiscal'], manages_users: ['u1'] })).toEqual({ sectors: ['analista_fiscal'], users: ['u1'] });
    expect(scopeOf({ manages_sector: 'analista_fiscal' })).toEqual({ sectors: ['analista_fiscal'], users: [] });
    expect(scopeOf({ manages_sector: null })).toEqual(GENERAL_SCOPE);
    expect(scopeOf(null)).toEqual(GENERAL_SCOPE);
  });
});
