import { TimeRecord } from '@/types/timeRecord';
import { formatMinutesToTime } from '@/utils/timeUtils';
import { countHolidayAndMedicalDays } from '@/utils/holidays';

interface MonthlySummaryProps {
  records: TimeRecord[];
  totalMinutes: number;
  /** Feriados automáticos do período em que a pessoa trabalharia (vêm da escala). */
  holidayDates?: string[];
}

export function MonthlySummary({ records, totalMinutes, holidayDates }: MonthlySummaryProps) {
  const workDays = records.filter(r => r.dayType === 'work' || r.dayType === 'saturday' || r.dayType === 'holiday_work').length;
  // Antes contava só o que foi lançado à mão; feriado automático da escala ficava de fora.
  const holidayAndMedical = countHolidayAndMedicalDays(records, holidayDates);

  const averageMinutes = workDays > 0 ? Math.round(totalMinutes / workDays) : 0;

  // Uma faixa só, dividida por linhas finas, em vez de 4 cartões com ícone:
  // o número é o que importa, e assim ele lê como uma linha de espelho de ponto.
  const items = [
    { label: 'Total', value: formatMinutesToTime(totalMinutes) },
    { label: 'Dias trabalhados', value: String(workDays) },
    { label: 'Média diária', value: formatMinutesToTime(averageMinutes) },
    { label: 'Feriados e atestados', value: String(holidayAndMedical) },
  ];

  return (
    <dl className="grid grid-cols-2 divide-border rounded-lg border md:grid-cols-4 md:divide-x [&>div:nth-child(-n+2)]:border-b md:[&>div:nth-child(-n+2)]:border-b-0 [&>div:nth-child(odd)]:border-r md:[&>div:nth-child(odd)]:border-r-0">
      {items.map(item => (
        <div key={item.label} className="min-w-0 px-4 py-3">
          <dt className="label-caps leading-tight">{item.label}</dt>
          <dd className="num mt-1 text-xl font-semibold text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
