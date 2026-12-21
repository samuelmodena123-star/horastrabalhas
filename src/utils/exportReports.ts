import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { calculatePayrollHours } from '@/utils/payrollHours';
import { TimeRecord } from '@/types/timeRecord';
import { formatMinutesToTime } from '@/utils/timeUtils';
import { ScheduleLookup } from '@/utils/schedule';
import { RankingResult, GRADE_LABELS, getRankingInsights } from '@/utils/rankingUtils';
import {
  buildMirrorRows, mirrorTotals, mirrorRowToCells, MIRROR_HEADER, fmtBalance, fmtDateBR,
} from '@/utils/mirrorUtils';
import { INTERNAL_CONTROL_NOTICE } from '@/utils/internalControl';

export interface MirrorPerson {
  name: string;
  sector: string;
  records: TimeRecord[];
  compensation?: boolean;
  /** Escala do colaborador; sem ela, vale a regra geral (jornada vigente). */
  schedule?: ScheduleLookup;
  ranking?: RankingResult;
  tasks?: { open: number; done: number; points: number; rewardPoints?: number };
}

interface Ctx { start: string; end: string; today: string }

const safe = (s: string) => s.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);

function summaryLines(p: MirrorPerson, ctx: Ctx): string[] {
  const t = mirrorTotals(buildMirrorRows(p.records, ctx.start, ctx.end, ctx.today, p.compensation, p.schedule));
  const h = calculatePayrollHours(p.records, ctx.start, ctx.end, ctx.today, p.compensation, p.schedule);
  const lines = [
    `Colaborador: ${p.name}   Setor: ${p.sector}${p.compensation ? '   (Compensa sábado)' : ''}`,
    `Trabalhado: ${formatMinutesToTime(t.worked)}   Esperado: ${formatMinutesToTime(t.expected)}   Saldo: ${fmtBalance(t.balance)}`,
  ];
  lines.push(`Normais: ${formatMinutesToTime(h.normal)}   DSR previsto: ${formatMinutesToTime(h.rest)}   Extras: ${formatMinutesToTime(h.overtime)}`);
  lines.push(`Feriado trabalhado (adicional 100%): ${formatMinutesToTime(h.holiday100)}`);
  if (p.ranking) {
    lines.push(`Ranking: ${p.ranking.grade} (${GRADE_LABELS[p.ranking.grade]}) · ${p.ranking.score} pts · ${p.ranking.lateDays} atraso(s) · ${p.ranking.missingDays} dia(s) sem registro`);
  }
  if (p.tasks) {
    lines.push(`Tarefas: ${p.tasks.open} em aberto · ${p.tasks.done} concluída(s) · ${p.tasks.points} pts${p.tasks.rewardPoints ? ` · Premiações: ${p.tasks.rewardPoints} pts` : ''}`);
  }
  return lines;
}

function addPersonToPdf(doc: jsPDF, p: MirrorPerson, ctx: Ctx, closing: string) {
  doc.setFontSize(14);
  doc.text('Espelho de Ponto', 14, 15);
  doc.setFontSize(9);
  doc.text(`Período: ${fmtDateBR(ctx.start)} a ${fmtDateBR(ctx.end)} · Fechamento: ${closing}`, 14, 21);
  noticeLine(doc, 26);
  let y = 32;
  summaryLines(p, ctx).forEach(l => { doc.text(l, 14, y); y += 5; });
  if (p.ranking) {
    getRankingInsights(p.ranking).forEach(i => { doc.text(`• ${i.text}`, 14, y); y += 5; });
  }
  const rows = buildMirrorRows(p.records, ctx.start, ctx.end, ctx.today, p.compensation, p.schedule);
  autoTable(doc, {
    startY: y + 2,
    head: [MIRROR_HEADER],
    body: rows.map(mirrorRowToCells),
    styles: { fontSize: 7, cellPadding: 1.2 },
    headStyles: { fillColor: [245, 245, 245], textColor: [60, 60, 60], fontStyle: 'bold' }, theme: 'plain', alternateRowStyles: { fillColor: [250, 250, 250] }, bodyStyles: { textColor: [40, 40, 40] },
    columnStyles: { 8: { cellWidth: 55 } },
  });
  // O jspdf-autotable grava a posição final da tabela no próprio documento.
  const finalY = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
  if (finalY < doc.internal.pageSize.getHeight() - 10) {
    doc.line(14, finalY, 90, finalY); doc.text('Assinatura do colaborador', 14, finalY + 4);
    doc.line(110, finalY, 190, finalY); doc.text('Assinatura do responsável', 110, finalY + 4);
  }
}

/** Aviso de controle interno, em cinza e itálico, logo abaixo do cabeçalho. */
function noticeLine(doc: jsPDF, y: number) {
  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(110, 110, 110);
  doc.text(INTERNAL_CONTROL_NOTICE, 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(9);
}

export function exportMirrorPdf(people: MirrorPerson[], ctx: Ctx, closing: string, fileName: string, summary?: string[][]) {
  const doc = new jsPDF({ orientation: summary ? 'landscape' : 'portrait' });
  if (summary) {
    doc.setFontSize(14);
    doc.text('Relatório geral de colaboradores', 14, 15);
    doc.setFontSize(9);
    doc.text(`Período: ${fmtDateBR(ctx.start)} a ${fmtDateBR(ctx.end)} · Fechamento: ${closing}`, 14, 21);
    noticeLine(doc, 26);
    autoTable(doc, {
      startY: 30, head: [summary[0]], body: summary.slice(1),
      styles: { fontSize: 7, cellPadding: 1.2 }, headStyles: { fillColor: [245, 245, 245], textColor: [60, 60, 60], fontStyle: 'bold' }, theme: 'plain', alternateRowStyles: { fillColor: [250, 250, 250] }, bodyStyles: { textColor: [40, 40, 40] },
    });
  }
  people.forEach((p, i) => {
    if (summary || i > 0) doc.addPage();
    addPersonToPdf(doc, p, ctx, closing);
  });
  doc.save(`${fileName}.pdf`);
}

/** Baixa um arquivo gerado no navegador. */
function download(data: BlobPart, type: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function addSheet(wb: ExcelJS.Workbook, name: string, rows: (string | number)[][], widths: number[]) {
  const ws = wb.addWorksheet(name);
  ws.addRows(rows);
  ws.columns = widths.map(width => ({ width }));
}

export async function exportMirrorExcel(people: MirrorPerson[], ctx: Ctx, closing: string, fileName: string, summary?: string[][]) {
  const wb = new ExcelJS.Workbook();
  if (summary) {
    addSheet(wb, 'Resumo', [
      ['Relatório geral de colaboradores'],
      [`Período: ${fmtDateBR(ctx.start)} a ${fmtDateBR(ctx.end)} · Fechamento: ${closing}`],
      [INTERNAL_CONTROL_NOTICE],
      [],
      ...summary,
    ], summary[0].map(() => 16));
  }
  const used = new Set<string>();
  people.forEach(p => {
    const rows = buildMirrorRows(p.records, ctx.start, ctx.end, ctx.today, p.compensation, p.schedule);
    let name = safe(p.name) || 'Colaborador';
    let n = 2;
    while (used.has(name)) name = safe(`${p.name} ${n++}`);
    used.add(name);
    addSheet(wb, name, [
      ['Espelho de Ponto'],
      [`Período: ${fmtDateBR(ctx.start)} a ${fmtDateBR(ctx.end)} · Fechamento: ${closing}`],
      [INTERNAL_CONTROL_NOTICE],
      ...summaryLines(p, ctx).map(l => [l]),
      [],
      MIRROR_HEADER,
      ...rows.map(mirrorRowToCells),
    ], [12, 14, 9, 9, 9, 9, 8, 8, 50]);
  });
  const buffer = await wb.xlsx.writeBuffer();
  download(buffer, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `${fileName}.xlsx`);
}
