import { describe, it, expect, vi } from 'vitest';
import ExcelJS from 'exceljs';
import { exportMirrorExcel } from './exportReports';

describe('exportMirrorExcel (exceljs)', () => {
  it('gera uma aba de resumo e uma por colaborador, com o espelho', async () => {
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob) => { blob = b; return 'blob:x'; });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const records = [{ id: '1', date: '2026-07-06', dayType: 'work' as const, entry1: '08:00', exit1: '12:00', entry2: '13:36', exit2: '18:00', totalMinutes: 504 }];
    await exportMirrorExcel(
      [{ name: 'Ana', sector: 'Fiscal', records }, { name: 'Ana', sector: 'Fiscal', records: [] }],
      { start: '2026-07-06', end: '2026-07-07', today: '2026-07-07' }, '07/07/2026', 'teste',
      [['Nome', 'Horas'], ['Ana', '08:24']],
    );

    expect(click).toHaveBeenCalled();
    const wb = new ExcelJS.Workbook();
    // O Blob do jsdom não tem arrayBuffer(): lê com FileReader.
    const data = await new Promise<ArrayBuffer>(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(blob!);
    });
    await wb.xlsx.load(data);
    expect(wb.worksheets.map(w => w.name)).toEqual(['Resumo', 'Ana', 'Ana 2']);
    const ana = wb.getWorksheet('Ana')!;
    const values = ana.getSheetValues().flat().filter(Boolean).map(String);
    expect(values).toContain('Espelho de Ponto');
    // Todo espelho exportado avisa que não é o ponto oficial.
    expect(values.some(v => v.includes('não é o ponto oficial'))).toBe(true);
    expect(values).toContain('Seg 06/07');
    expect(values).toContain('08:00');
  });
});
