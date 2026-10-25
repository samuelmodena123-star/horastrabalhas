import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { TimeInput } from './TimeInput';
import { DayTypeSelector } from './DayTypeSelector';
import { DayType, TimeRecord } from '@/types/timeRecord';
import { formatDate, isSaturday, isSunday, calculateWorkedMinutes, formatMinutesToTime, getTodayDate } from '@/utils/timeUtils';
import { Calendar, Save, Trash2, AlertCircle, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface TimeRecordFormProps {
  selectedDate: string;
  existingRecord?: TimeRecord;
  onSave: (record: Omit<TimeRecord, 'id' | 'totalMinutes'>) => void;
  onUpdate: (id: string, updates: Partial<TimeRecord>) => void;
  onDelete: (id: string) => void;
  isAdmin?: boolean;
}

export function TimeRecordForm({ 
  selectedDate, 
  existingRecord, 
  onSave, 
  onUpdate, 
  onDelete,
  isAdmin = false,
}: TimeRecordFormProps) {
  const isSaturdayDay = isSaturday(selectedDate);
  const isSundayDay = isSunday(selectedDate);
  const isLocked = !!existingRecord && !isAdmin;
  
  const [dayType, setDayType] = useState<DayType>(
    existingRecord?.dayType || (isSaturdayDay ? 'saturday' : 'work')
  );
  const [entry1, setEntry1] = useState(existingRecord?.entry1 || '');
  const [exit1, setExit1] = useState(existingRecord?.exit1 || '');
  const [entry2, setEntry2] = useState(existingRecord?.entry2 || '');
  const [exit2, setExit2] = useState(existingRecord?.exit2 || '');
  const [observation, setObservation] = useState(existingRecord?.observation || '');

  useEffect(() => {
    if (existingRecord) {
      setDayType(existingRecord.dayType);
      setEntry1(existingRecord.entry1 || '');
      setExit1(existingRecord.exit1 || '');
      setEntry2(existingRecord.entry2 || '');
      setExit2(existingRecord.exit2 || '');
      setObservation(existingRecord.observation || '');
    } else {
      setDayType(isSaturdayDay ? 'saturday' : 'work');
      setEntry1('');
      setExit1('');
      setEntry2('');
      setExit2('');
      setObservation('');
    }
  }, [selectedDate, existingRecord, isSaturdayDay]);

  const workedMinutes = calculateWorkedMinutes({
    entry1, exit1, entry2, exit2, dayType
  });

  const needsTimeInputs = dayType === 'work' || dayType === 'saturday' || dayType === 'holiday_work';
  const showSecondPeriod = dayType === 'work' || (dayType === 'holiday_work' && !isSaturdayDay);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (isLocked) {
      toast.error('Registro já salvo. Apenas administradores podem editar.');
      return;
    }

    const record = {
      date: selectedDate,
      dayType,
      entry1: needsTimeInputs ? entry1 : undefined,
      exit1: needsTimeInputs ? exit1 : undefined,
      entry2: showSecondPeriod ? entry2 : undefined,
      exit2: showSecondPeriod ? exit2 : undefined,
      observation: observation || undefined,
    };

    if (existingRecord) {
      onUpdate(existingRecord.id, record);
      toast.success('Registro atualizado com sucesso!');
    } else {
      onSave(record);
      toast.success('Registro salvo com sucesso!');
    }
  };

  const handleDelete = () => {
    if (existingRecord) {
      if (!isAdmin) {
        toast.error('Apenas administradores podem excluir registros.');
        return;
      }
      onDelete(existingRecord.id);
      toast.success('Registro excluído!');
    }
  };

  if (isSundayDay && !isAdmin) {
    return (
      <Card className="shadow-card animate-fade-in">
        <CardContent className="py-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted mb-4">
            <Calendar className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold text-foreground mb-2">Domingo</h3>
          <p className="text-muted-foreground">Dia de descanso - sem registro de ponto.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-card animate-fade-in">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <Calendar className="h-5 w-5 text-primary" />
          </div>
          <div className="flex items-center gap-2">
            <span className="capitalize">{formatDate(selectedDate)}</span>
            {selectedDate === getTodayDate() && (
              <span className="text-xs font-normal px-2 py-1 rounded-full bg-success/10 text-success">
                Hoje
              </span>
            )}
            {isLocked && (
              <span className="text-xs font-normal px-2 py-1 rounded-full bg-destructive/10 text-destructive flex items-center gap-1">
                <Lock className="h-3 w-3" /> Bloqueado
              </span>
            )}
          </div>
        </CardTitle>
      </CardHeader>
      
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-3">
            <Label className="text-sm font-medium text-muted-foreground">Tipo do Dia</Label>
            <DayTypeSelector 
              value={dayType} 
              onChange={setDayType}
              isSaturday={isSaturdayDay}
              disabled={isLocked}
            />
          </div>

          {needsTimeInputs && (
            <div className="space-y-4">
              <div className={cn(
                "grid gap-4",
                showSecondPeriod ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2"
              )}>
                <TimeInput label="Entrada 1" value={entry1} onChange={setEntry1} required disabled={isLocked} />
                <TimeInput label="Saída 1" value={exit1} onChange={setExit1} required disabled={isLocked} />
                {showSecondPeriod && (
                  <>
                    <TimeInput label="Entrada 2" value={entry2} onChange={setEntry2} required disabled={isLocked} />
                    <TimeInput label="Saída 2" value={exit2} onChange={setExit2} required disabled={isLocked} />
                  </>
                )}
              </div>

              {workedMinutes > 0 && (
                <div className="p-4 rounded-lg bg-primary/5 border border-primary/20">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Horas trabalhadas:</span>
                    <span className="text-lg font-bold text-primary">
                      {formatMinutesToTime(workedMinutes)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {(dayType === 'holiday' || dayType === 'medical' || dayType === 'vacation' || dayType === 'compensation') && (
            <div className="p-4 rounded-lg bg-muted/50 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-medium text-foreground">
                  {dayType === 'holiday' && 'Feriado'}
                  {dayType === 'medical' && 'Atestado Médico'}
                  {dayType === 'vacation' && 'Férias'}
                  {dayType === 'compensation' && 'Compensação: folga usando seu saldo de horas'}
                </p>
                <p className="text-sm text-muted-foreground">
                  Não é necessário registrar horários para este tipo de dia.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-sm font-medium text-muted-foreground">
              Observação (opcional)
            </Label>
            <Textarea
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Adicione uma observação se necessário..."
              className="resize-none"
              rows={2}
              disabled={isLocked}
            />
          </div>

          <div className="flex gap-3 pt-2">
            {!isLocked ? (
              <Button type="submit" className="flex-1 h-11 gap-2">
                <Save className="h-4 w-4" />
                {existingRecord ? 'Atualizar' : 'Salvar'} Registro
              </Button>
            ) : (
              <div className="flex-1 h-11 flex items-center justify-center text-sm text-muted-foreground bg-muted rounded-md gap-2">
                <Lock className="h-4 w-4" />
                Registro bloqueado para edição
              </div>
            )}
            {existingRecord && isAdmin && (
              <Button 
                type="button" 
                variant="destructive" 
                onClick={handleDelete}
                className="h-11 gap-2"
              >
                <Trash2 className="h-4 w-4" />
                Excluir
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
