import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useScheduleDays } from '@/hooks/useScheduleDays';
import type { TimeRecord } from '@/types/timeRecord';
import { getPunchTime, getPunchToday } from '@/utils/punchRules';
import { nextReminder } from '@/utils/reminders';

const KEY = 'ponto-lembretes';
const SENT_KEY = 'ponto-lembretes-enviados';
const supported = typeof window !== 'undefined' && 'Notification' in window;

async function notify(message: string, tag: string) {
  const options = { body: message, tag, icon: '/favicon.png', badge: '/favicon.png' };
  // Pelo service worker funciona também no app instalado no celular; sem ele, notificação comum.
  const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => undefined);
  if (reg) await reg.showNotification('Ponto Fiscal', options);
  else new Notification('Ponto Fiscal', options);
}

/**
 * Lembretes de batida enquanto o app está aberto (mesmo em segundo plano).
 * Sem servidor de push, o celular não acorda o app fechado: por isso a tela explica isso.
 */
export function usePunchReminders(records: TimeRecord[]) {
  const { user, profile } = useAuth();
  // Ponto livre não bate ponto: nada de lembrete.
  const free = profile?.hour_tracking === false;
  const today = getPunchToday();
  const { forUser } = useScheduleDays(today, today);
  const [enabled, setEnabled] = useState(() => supported && localStorage.getItem(KEY) === '1' && Notification.permission === 'granted');
  // Muda a cada minuto, para recalcular o próximo lembrete (ex.: virou o dia).
  const [tick, setTick] = useState(0);

  const record = records.find(r => r.date === today && (!r.userId || r.userId === user?.id));
  const day = forUser(user?.id)?.(today);

  useEffect(() => {
    if (!enabled) return;
    const interval = window.setInterval(() => setTick(t => t + 1), 60_000);
    return () => window.clearInterval(interval);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || free) return;
    const [h, m] = getPunchTime().split(':').map(Number);
    const now = h * 60 + m;
    const reminder = nextReminder(day, record, now);
    if (!reminder) return;
    const tag = `${today}-${reminder.field}`;
    if (localStorage.getItem(SENT_KEY) === tag) return; // já lembrou desta batida
    const timer = window.setTimeout(() => {
      localStorage.setItem(SENT_KEY, tag);
      void notify(reminder.message, tag);
    }, Math.max(0, reminder.atMinutes - now) * 60_000);
    return () => window.clearTimeout(timer);
  }, [enabled, free, day, record, today, tick]);

  const enable = useCallback(async () => {
    if (!supported) return false;
    const permission = await Notification.requestPermission();
    const ok = permission === 'granted';
    localStorage.setItem(KEY, ok ? '1' : '0');
    setEnabled(ok);
    return ok;
  }, []);

  const disable = useCallback(() => {
    localStorage.setItem(KEY, '0');
    setEnabled(false);
  }, []);

  return { supported, enabled, enable, disable };
}
