import { useState, useEffect, useCallback } from 'react';
import { TimeRecord, DayType } from '@/types/timeRecord';
import { calculateWorkedMinutes, generateId, getWeekBounds } from '@/utils/timeUtils';

const STORAGE_KEY = 'time-records';

export function useTimeRecords() {
  const [records, setRecords] = useState<TimeRecord[]>([]);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        setRecords(JSON.parse(stored));
      } catch (e) {
        console.error('Failed to parse stored records:', e);
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }, [records]);

  const addRecord = useCallback((record: Omit<TimeRecord, 'id' | 'totalMinutes'>) => {
    const totalMinutes = calculateWorkedMinutes(record);
    const newRecord: TimeRecord = {
      ...record,
      id: generateId(),
      totalMinutes,
    };
    setRecords(prev => [...prev, newRecord]);
    return newRecord;
  }, []);

  const updateRecord = useCallback((id: string, updates: Partial<TimeRecord>) => {
    setRecords(prev => prev.map(record => {
      if (record.id !== id) return record;
      const updated = { ...record, ...updates };
      updated.totalMinutes = calculateWorkedMinutes(updated);
      return updated;
    }));
  }, []);

  const deleteRecord = useCallback((id: string) => {
    setRecords(prev => prev.filter(record => record.id !== id));
  }, []);

  const getRecordByDate = useCallback((date: string): TimeRecord | undefined => {
    return records.find(r => r.date === date);
  }, [records]);

  const getRecordsForWeek = useCallback((date: string): TimeRecord[] => {
    const { start, end } = getWeekBounds(date);
    return records.filter(r => r.date >= start && r.date <= end)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [records]);

  const getRecordsForMonth = useCallback((year: number, month: number): TimeRecord[] => {
    const startDate = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const endDate = new Date(year, month + 1, 0).toISOString().split('T')[0];
    return records.filter(r => r.date >= startDate && r.date <= endDate)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [records]);

  const getWeeklyTotal = useCallback((date: string): number => {
    const weekRecords = getRecordsForWeek(date);
    return weekRecords.reduce((sum, r) => sum + r.totalMinutes, 0);
  }, [getRecordsForWeek]);

  const getMonthlyTotal = useCallback((year: number, month: number): number => {
    const monthRecords = getRecordsForMonth(year, month);
    return monthRecords.reduce((sum, r) => sum + r.totalMinutes, 0);
  }, [getRecordsForMonth]);

  return {
    records,
    addRecord,
    updateRecord,
    deleteRecord,
    getRecordByDate,
    getRecordsForWeek,
    getRecordsForMonth,
    getWeeklyTotal,
    getMonthlyTotal,
  };
}
