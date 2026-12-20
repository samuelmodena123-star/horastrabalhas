import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { calculatePayrollHours } from '@/utils/payrollHours';
import { TimeRecord } from '@/types/timeRecord';
import { formatMinutesToTime } from '@/utils/timeUtils';
import { ScheduleLookup } from '@/utils/schedule';
import { RankingResult, GRADE_LABELS, getRankingInsights } from '@/utils/rankingUtils';
import {
  buildMirrorRows, mirrorTotals, mirrorRowToCells, MIRROR_HEADER, fmtBalance, fmtDateBR,
} from '@/utils/mirrorUtils';

export interface MirrorPerson {
  name: string;
  sector: string;
  records: TimeRecord[];
  compensation?: boolean;
  /** Escala do colaborador; sem ela, vale a regra antiga de 44h. */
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
  let y = 27;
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
  const finalY = (doc as any).lastAutoTable.finalY + 18;
  if (finalY < doc.internal.pageSize.getHeight() - 10) {
    doc.line(14, finalY, 90, finalY); doc.text('Assinatura do colaborador', 14, finalY + 4);
    doc.line(110, finalY, 190, finalY); doc.text('Assinatura do responsável', 110, finalY + 4);
  }
}

export function exportMirrorPdf(people: MirrorPerson[], ctx: Ctx, closing: string, fileName: string, summary?: string[][]) {
  const doc = new jsPDF({ orientation: summary ? 'landscape' : 'portrait' });
  if (summary) {
    doc.setFontSize(14);
    doc.text('Relatório geral de colaboradores', 14, 15);
    doc.setFontSize(9);
    doc.text(`Período: ${fmtDateBR(ctx.start)} a ${fmtDateBR(ctx.end)} · Fechamento: ${closing}`, 14, 21);
    autoTable(doc, {
      startY: 26, head: [summary[0]], body: summary.slice(1),
      styles: { fontSize: 7, cellPadding: 1.2 }, headStyles: { fillColor: [245, 245, 245], textColor: [60, 60, 60], fontStyle: 'bold' }, theme: 'plain', alternateRowStyles: { fillColor: [250, 250, 250] }, bodyStyles: { textColor: [40, 40, 40] },
    });
  }
  people.forEach((p, i) => {
    if (summary || i > 0) doc.addPage();
    addPersonToPdf(doc, p, ctx, closing);
  });
  doc.save(`${fileName}.pdf`);
}

export function exportMirrorExcel(people: MirrorPerson[], ctx: Ctx, closing: string, fileName: string, summary?: string[][]) {
  const wb = XLSX.utils.book_new();
  if (summary) {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Relatório geral de colaboradores'],
      [`Período: ${fmtDateBR(ctx.start)} a ${fmtDateBR(ctx.end)} · Fechamento: ${closing}`],
      [],
      ...summary,
    ]);
    ws['!cols'] = summary[0].map(() => ({ wch: 16 }));
    XLSX.utils.book_append_sheet(wb, ws, 'Resumo');
  }
  const used = new Set<string>();
  people.forEach(p => {
    const rows = buildMirrorRows(p.records, ctx.start, ctx.end, ctx.today, p.compensation, p.schedule);
    const aoa = [
      ['Espelho de Ponto'],
      [`Período: ${fmtDateBR(ctx.start)} a ${fmtDateBR(ctx.end)} · Fechamento: ${closing}`],
      ...summaryLines(p, ctx).map(l => [l]),
      [],
      MIRROR_HEADER,
      ...rows.map(mirrorRowToCells),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 12 }, { wch: 14 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 8 }, { wch: 8 }, { wch: 50 }];
    let name = safe(p.name) || 'Colaborador';
    let n = 2;
    while (used.has(name)) name = safe(`${p.name} ${n++}`);
    used.add(name);
    XLSX.utils.book_append_sheet(wb, ws, name);
  });
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}
