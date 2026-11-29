const KOREAN_DAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function toYYYYMMDD(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function toISODate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function formatKoreanDate(date: Date = new Date()): string {
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const day = KOREAN_DAYS[date.getDay()];
  return `${m}월 ${d}일 (${day})`;
}

export function formatYYYYMMDDToKorean(yyyymmdd: string): string {
  if (!yyyymmdd || yyyymmdd.length !== 8) return yyyymmdd;
  const y = Number(yyyymmdd.slice(0, 4));
  const m = Number(yyyymmdd.slice(4, 6));
  const d = Number(yyyymmdd.slice(6, 8));
  const dt = new Date(y, m - 1, d);
  return `${m}.${d} (${KOREAN_DAYS[dt.getDay()]})`;
}

export function getDDay(targetDateStr: string): { label: string; diff: number; isUrgent: boolean; isPast: boolean } {
  const clean = targetDateStr.replace(/-/g, '');
  if (clean.length !== 8) {
    return { label: '기한 미정', diff: 999, isUrgent: false, isPast: false };
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(
    Number(clean.slice(0, 4)),
    Number(clean.slice(4, 6)) - 1,
    Number(clean.slice(6, 8))
  );
  const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diff === 0) return { label: '오늘 마감', diff, isUrgent: true, isPast: false };
  if (diff < 0) return { label: `D+${Math.abs(diff)}`, diff, isUrgent: false, isPast: true };
  if (diff <= 2) return { label: `D-${diff}`, diff, isUrgent: true, isPast: false };
  return { label: `D-${diff}`, diff, isUrgent: false, isPast: false };
}

export function getPeriodTimeRange(period: number): string {
  const ranges: Record<number, string> = {
    1: '08:40 - 09:30',
    2: '09:40 - 10:30',
    3: '10:40 - 11:30',
    4: '11:40 - 12:30',
    5: '13:30 - 14:20',
    6: '14:30 - 15:20',
    7: '15:30 - 16:20',
    8: '16:30 - 17:20',
  };
  return ranges[period] ?? `${period}교시`;
}

export function getCurrentWeekDates(baseDate: Date = new Date()): Date[] {
  const day = baseDate.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = addDays(baseDate, diffToMon);
  return [0, 1, 2, 3, 4].map((offset) => addDays(monday, offset));
}

export function isWeekend(date: Date = new Date()): boolean {
  const d = date.getDay();
  return d === 0 || d === 6;
}
