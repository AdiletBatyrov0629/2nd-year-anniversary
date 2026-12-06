export const ANNIVERSARY_START = new Date('2024-12-07T03:11:00+06:00');

function resolveOffsetMinutes(): number {
  if (typeof location !== 'undefined') {
    const raw = new URLSearchParams(location.search).get('tz');
    if (raw !== null && raw.trim() !== '') {
      const normalized = raw.trim().replace(/^utc|^gmt/i, '');
      const hours = Number(normalized);
      if (Number.isFinite(hours) && hours >= -12 && hours <= 14) {
        return Math.round(hours * 60);
      }
    }
  }
  return -new Date().getTimezoneOffset();
}

export const activeOffsetMinutes = resolveOffsetMinutes();

function shiftedParts(date: Date, offsetMinutes: number) {
  const shifted = new Date(date.getTime() + offsetMinutes * 60_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

export function getAnniversaryTimeText(): string {
  const p = shiftedParts(ANNIVERSARY_START, activeOffsetMinutes);
  return String(p.hour).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0');
}

function pluralYear(n: number): string {
  const mod100 = n % 100;
  const mod10 = n % 10;
  if (mod100 >= 11 && mod100 <= 14) return 'лет';
  if (mod10 === 1) return 'год';
  if (mod10 >= 2 && mod10 <= 4) return 'года';
  return 'лет';
}

export function getAnniversaryElapsed(now = new Date()) {
  if (now.getTime() <= ANNIVERSARY_START.getTime()) {
    return { years: 0, months: 0, days: 0, text: '0 лет 0 мес. 0 дн.' };
  }
  const s = shiftedParts(ANNIVERSARY_START, activeOffsetMinutes);
  const n = shiftedParts(now, activeOffsetMinutes);

  let years = n.year - s.year;
  let months = n.month - s.month;
  let days = n.day - s.day;

  const nowSec = n.hour * 3600 + n.minute * 60 + n.second;
  const startSec = s.hour * 3600 + s.minute * 60 + s.second;
  if (nowSec < startSec) days -= 1;

  if (days < 0) {
    const prevMonthDays = new Date(Date.UTC(n.year, n.month, 0)).getUTCDate();
    days += prevMonthDays;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }
  if (years < 0) {
    years = months = days = 0;
  }

  return {
    years,
    months,
    days,
    text: `${years} ${pluralYear(years)} ${months} мес. ${days} дн.`,
  };
}
