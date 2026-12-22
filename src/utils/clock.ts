/** Fuso dos registros de ponto (Porto Velho e Manaus: UTC−4, sem horário de verão). */
export const PUNCH_TIME_ZONE = 'America/Manaus';

export interface ClockParts { hours: number; minutes: number; seconds: number }

/** Hora, minuto e segundo no fuso do ponto, seja qual for o fuso do aparelho. */
export function clockParts(now: Date, timeZone = PUNCH_TIME_ZONE): ClockParts {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);
  return { hours: get('hour'), minutes: get('minute'), seconds: get('second') };
}

/**
 * Ângulos dos ponteiros, em graus a partir do 12, no sentido horário.
 * O das horas anda aos poucos com os minutos, como num relógio de verdade.
 */
export function handAngles({ hours, minutes, seconds }: ClockParts) {
  return {
    hour: ((hours % 12) + minutes / 60) * 30,
    minute: (minutes + seconds / 60) * 6,
    second: seconds * 6,
  };
}

/** "terça-feira, 22 de dezembro" no fuso do ponto. */
export function longDate(now: Date, timeZone = PUNCH_TIME_ZONE): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(now);
}
