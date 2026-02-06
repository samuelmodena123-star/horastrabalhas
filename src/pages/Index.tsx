import { useState } from 'react';
import { Header } from '@/components/Header';
import { DatePicker } from '@/components/DatePicker';
import { TimeRecordForm } from '@/components/TimeRecordForm';
import { WeeklyProgress } from '@/components/WeeklyProgress';
import { RecordsList } from '@/components/RecordsList';
import { MonthSelector } from '@/components/MonthSelector';
import { MonthlySummary } from '@/components/MonthlySummary';
import { useTimeRecords } from '@/hooks/useTimeRecords';
import { getTodayDate } from '@/utils/timeUtils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ListChecks } from 'lucide-react';

const Index = () => {
  const today = getTodayDate();
  const [selectedDate, setSelectedDate] = useState(today);
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const {
    addRecord,
    updateRecord,
    deleteRecord,
    getRecordByDate,
    getRecordsForMonth,
    getWeeklyTotal,
    getMonthlyTotal,
  } = useTimeRecords();

  const existingRecord = getRecordByDate(selectedDate);
  const weeklyTotal = getWeeklyTotal(selectedDate);
  const monthRecords = getRecordsForMonth(viewMonth.year, viewMonth.month);
  const monthlyTotal = getMonthlyTotal(viewMonth.year, viewMonth.month);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="container max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* Weekly Progress */}
        <WeeklyProgress currentMinutes={weeklyTotal} />

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Left Column - Form */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-muted-foreground mb-2">
                Selecionar Data
              </label>
              <DatePicker date={selectedDate} onSelect={setSelectedDate} />
            </div>

            <TimeRecordForm
              selectedDate={selectedDate}
              existingRecord={existingRecord}
              onSave={addRecord}
              onUpdate={updateRecord}
              onDelete={deleteRecord}
            />
          </div>

          {/* Right Column - Records List */}
          <div className="space-y-4">
            <Card className="shadow-card">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-accent/10">
                      <ListChecks className="h-5 w-5 text-accent" />
                    </div>
                    <span>Registros do Mês</span>
                  </CardTitle>
                </div>
                <MonthSelector
                  year={viewMonth.year}
                  month={viewMonth.month}
                  onChange={(year, month) => setViewMonth({ year, month })}
                />
              </CardHeader>
              <CardContent>
                <MonthlySummary records={monthRecords} totalMinutes={monthlyTotal} />
                <div className="mt-6">
                  <RecordsList
                    records={monthRecords}
                    onSelectDate={setSelectedDate}
                    selectedDate={selectedDate}
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Index;
