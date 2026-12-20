import { describe, expect, it } from 'vitest';
import { urlBase64ToBytes } from './push';
import { saturdaysBetween } from '@/hooks/useTeamSchedule';
import { describeRequest } from './scheduleRequests';
import { cell, BACKUP_TABLES } from './backup';
import type { ScheduleRequest } from '@/hooks/useScheduleRequests';

const base: ScheduleRequest = {
  id: '1', userId: 'f', kind: 'folga', date: '2027-01-07', swapWith: null, swapDate: null,
  reason: 'consulta', status: 'pendente', reviewNote: null, createdAt: '',
};

describe('comunicação de escala', () => {
  it('converte a chave pública do push (base64 de URL) em bytes', () => {
    expect(Array.from(urlBase64ToBytes('AQID_-8'))).toEqual([1, 2, 3, 255, 239]);
  });

  it('lista os sábados de um período', () => {
    expect(saturdaysBetween('2027-01-01', '2027-01-20')).toEqual(['2027-01-02', '2027-01-09', '2027-01-16']);
    expect(saturdaysBetween('2027-01-02', '2027-01-02')).toEqual(['2027-01-02']);
  });

  it('descreve pedidos de folga e de troca', () => {
    const nameOf = () => 'Gina';
    expect(describeRequest(base, nameOf)).toBe('Folga em 07/01/2027');
    expect(describeRequest({ ...base, kind: 'troca', swapWith: 'g', swapDate: '2027-01-09' }, nameOf)).toBe('Troca com Gina: 07/01/2027 ↔ 09/01/2027');
    expect(describeRequest({ ...base, kind: 'troca', swapWith: 'g' }, nameOf)).toBe('Troca com Gina: 07/01/2027');
  });

  it('cópia de segurança: valores viram células e as abas têm nomes válidos no Excel', () => {
    expect(cell(null)).toBeNull();
    expect(cell({ a: 1 })).toBe('{"a":1}');
    expect(cell(5)).toBe(5);
    // O Excel limita o nome da aba a 31 caracteres e proíbe alguns símbolos.
    BACKUP_TABLES.forEach(t => {
      expect(t.sheet.length).toBeLessThanOrEqual(31);
      expect(t.sheet).not.toMatch(/[\\/?*[\]:]/);
    });
  });
});
