import { supabase } from '@/integrations/supabase/client';
import { isPendingMigrationError } from '@/utils/dbErrors';

/**
 * Cópia de segurança: tudo o que o app guarda, numa planilha Excel com uma aba por tabela.
 * Serve para guardar fora do Lovable Cloud (no computador ou num drive da empresa) e para
 * consultar dados antigos sem depender do app.
 *
 * Arquivos (anexos de avisos, atestados antigos) não entram: só os dados.
 */
export const BACKUP_TABLES: { table: string; sheet: string }[] = [
  { table: 'profiles', sheet: 'Colaboradores' },
  { table: 'time_records', sheet: 'Pontos' },
  { table: 'time_record_history', sheet: 'Histórico do ponto' },
  { table: 'adjustment_requests', sheet: 'Pedidos de ajuste' },
  { table: 'hour_bank_adjustments', sheet: 'Acertos do banco' },
  { table: 'work_schedules', sheet: 'Modelos de escala' },
  { table: 'work_schedule_days', sheet: 'Dias dos modelos' },
  { table: 'schedule_weeks', sheet: 'Escala por semana' },
  { table: 'schedule_overrides', sheet: 'Ajustes de escala' },
  { table: 'schedule_requests', sheet: 'Pedidos de folga e troca' },
  { table: 'medical_certificates', sheet: 'Atestados' },
  { table: 'announcements', sheet: 'Avisos' },
  { table: 'announcement_reads', sheet: 'Leitura dos avisos' },
  { table: 'payroll_closings', sheet: 'Fechamentos' },
  { table: 'app_settings', sheet: 'Configurações' },
  { table: 'tasks', sheet: 'Tarefas' },
  { table: 'rewards', sheet: 'Premiações' },
  { table: 'rh_mirrors', sheet: 'Espelhos do RH' },
];

type Row = Record<string, unknown>;

/** Lê a tabela inteira, de 1000 em 1000 (o limite da API por resposta). */
async function readAll(table: string): Promise<Row[] | null> {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += 1000) {
    // A lista de tabelas é fixa (acima); o cliente tipado não conhece o nome em tempo de execução.
    // (o cast só serve ao TypeScript: o resultado é tratado como linhas genéricas)
    const { data, error } = await supabase.from(table as 'profiles').select('*').range(offset, offset + 999);
    if (error) {
      // Tabela de uma migração ainda não aplicada: a aba fica de fora.
      if (isPendingMigrationError(error)) return null;
      throw error;
    }
    rows.push(...(data as Row[]));
    if (!data || data.length < 1000) return rows;
  }
}

/** Valor de célula: objetos (ex.: JSON) viram texto. */
export function cell(v: unknown): string | number | boolean | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'object') return JSON.stringify(v);
  return v as string | number | boolean;
}

export async function exportBackup(onProgress?: (sheet: string) => void): Promise<{ sheets: number; rows: number }> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  let rows = 0;
  for (const { table, sheet } of BACKUP_TABLES) {
    onProgress?.(sheet);
    const data = await readAll(table);
    if (!data) continue;
    const ws = wb.addWorksheet(sheet);
    const columns = Array.from(new Set(data.flatMap(r => Object.keys(r))));
    ws.addRow(columns.length ? columns : ['(vazio)']);
    ws.getRow(1).font = { bold: true };
    data.forEach(r => ws.addRow(columns.map(c => cell(r[c]))));
    ws.columns.forEach(c => { c.width = 18; });
    rows += data.length;
  }
  const buffer = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `ponto-fiscal-copia-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { sheets: wb.worksheets.length, rows };
}
