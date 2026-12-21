import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, CalendarRange } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { getPayrollPeriod, getPayrollPeriodForDate } from '@/utils/timeUtils';

interface PayrollPeriodSelectorProps {
  year: number;
  month: number;
  onChange: (year: number, month: number) => void;
}

export function PayrollPeriodSelector({ year, month, onChange }: PayrollPeriodSelectorProps) {
  const refDate = new Date(year, month, 1);
  const { start, end } = getPayrollPeriod(year, month);

  const goPrev = () => {
    if (month === 0) onChange(year - 1, 11);
    else onChange(year, month - 1);
  };
  const goNext = () => {
    if (month === 11) onChange(year + 1, 0);
    else onChange(year, month + 1);
  };
  const goCurrent = () => {
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const current = getPayrollPeriodForDate(iso);
    onChange(current.year, current.month);
  };

  const fmtShort = (iso: string) =>
    format(new Date(iso + 'T00:00:00'), "dd 'de' MMM", { locale: ptBR });

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" aria-label="Período anterior" onClick={goPrev} className="h-9 w-9">
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <button
          onClick={goCurrent}
          className="text-lg font-semibold first-letter:uppercase hover:text-primary transition-colors"
        >
          {format(refDate, "MMMM 'de' yyyy", { locale: ptBR })}
        </button>
        <Button variant="ghost" size="icon" aria-label="Próximo período" onClick={goNext} className="h-9 w-9">
          <ChevronRight className="h-5 w-5" />
        </Button>
      </div>
      <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <CalendarRange className="h-3.5 w-3.5" />
        <span>Período: {fmtShort(start)} a {fmtShort(end)}</span>
      </div>
    </div>
  );
}
