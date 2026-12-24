// Zona fija para que el servidor y el navegador muestren la misma hora
const TIME_ZONE = 'America/La_Paz';

const dateFormat = new Intl.DateTimeFormat('es-BO', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const timeFormat = new Intl.DateTimeFormat('es-BO', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export const formatDate = (value: Date | string) => dateFormat.format(new Date(value));

export const formatDateTime = (value: Date | string) =>
  `${formatDate(value)} ${timeFormat.format(new Date(value))}`;

const UNITS = ['B', 'KB', 'MB', 'GB'];

export function formatBytes(bytes: number | null): string {
  let value = Math.max(0, bytes ?? 0);
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit > 1 && value < 100 ? 1 : 0;
  return `${value.toLocaleString('es', { maximumFractionDigits: digits })} ${UNITS[unit]}`;
}
