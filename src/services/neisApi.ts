import {
  AcademicEvent,
  MealInfo,
  SchoolInfo,
  TimetablePeriod,
  TodayClassStatus,
} from '../types';
import { addDays, getPeriodTimeRange, isWeekend, toYYYYMMDD } from '../utils/dateUtils';

const NEIS_BASE = 'https://open.neis.go.kr/hub';

const ALLERGY_MAP: Record<string, string> = {
  '1': '난류',
  '2': '우유',
  '3': '메밀',
  '4': '땅콩',
  '5': '대두',
  '6': '밀',
  '7': '고등어',
  '8': '게',
  '9': '새우',
  '10': '돼지고기',
  '11': '복숭아',
  '12': '토마토',
  '13': '아황산류',
  '14': '호두',
  '15': '닭고기',
  '16': '쇠고기',
  '17': '오징어',
  '18': '조개류',
};

function buildUrl(endpoint: string, params: Record<string, string>, apiKey?: string): string {
  const qs = new URLSearchParams({
    Type: 'json',
    pIndex: '1',
    pSize: '50',
    ...params,
  });
  if (apiKey?.trim()) {
    qs.set('KEY', apiKey.trim());
  }
  return `${NEIS_BASE}/${endpoint}?${qs.toString()}`;
}

async function fetchNeisRows<T>(
  endpoint: string,
  params: Record<string, string>,
  apiKey?: string
): Promise<T[]> {
  const url = buildUrl(endpoint, params, apiKey);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`NEIS 응답 오류 (${res.status})`);
  }
  const data = await res.json();
  const block = data?.[endpoint];
  if (!Array.isArray(block) || block.length < 2) {
    return [];
  }
  return (block[1]?.row ?? []) as T[];
}

export async function searchSchools(query: string, apiKey?: string): Promise<SchoolInfo[]> {
  if (!query.trim()) return [];
  const rows = await fetchNeisRows<Record<string, string>>(
    'schoolInfo',
    { SCHUL_NM: query.trim() },
    apiKey
  );
  return rows.map((r) => ({
    officeCode: r.ATPT_OFCDC_SC_CODE,
    schoolCode: r.SD_SCHUL_CODE,
    schoolName: r.SCHUL_NM,
    schoolLevel: r.SCHUL_KND_SC_NM,
    address: r.ORG_RDNMA || r.LCTN_SC_NM || '',
  }));
}

export async function fetchTodayMeals(
  school: SchoolInfo,
  date: Date = new Date(),
  apiKey?: string
): Promise<MealInfo[]> {
  const ymd = toYYYYMMDD(date);
  const rows = await fetchNeisRows<Record<string, string>>(
    'mealServiceDietInfo',
    {
      ATPT_OFCDC_SC_CODE: school.officeCode,
      SD_SCHUL_CODE: school.schoolCode,
      MLSV_YMD: ymd,
    },
    apiKey
  );

  return rows.map((r) => {
    const rawDish = r.DDISH_NM ?? '';
    const allergySet = new Set<string>();
    const dishes = rawDish
      .split(/<br\s*\/?>/i)
      .map((line) => {
        const matches = line.match(/\(([0-9.]+)\)/);
        if (matches?.[1]) {
          matches[1].split('.').forEach((code) => {
            if (ALLERGY_MAP[code]) allergySet.add(ALLERGY_MAP[code]);
          });
        }
        return line.replace(/\([0-9.\s]+\)/g, '').replace(/\*/g, '').trim();
      })
      .filter(Boolean);

    const mealName = r.MMEAL_SC_NM;
    const mealType: MealInfo['mealType'] =
      mealName === '조식' || mealName === '석식' ? mealName : '중식';

    return {
      mealType,
      date: ymd,
      dishes,
      calories: r.CAL_INFO || '',
      allergies: Array.from(allergySet),
    };
  });
}

export async function fetchAcademicSchedule(
  school: SchoolInfo,
  fromDate: Date = new Date(),
  daysAhead: number = 45,
  apiKey?: string
): Promise<AcademicEvent[]> {
  const rows = await fetchNeisRows<Record<string, string>>(
    'SchoolSchedule',
    {
      ATPT_OFCDC_SC_CODE: school.officeCode,
      SD_SCHUL_CODE: school.schoolCode,
      AA_FROM_YMD: toYYYYMMDD(fromDate),
      AA_TO_YMD: toYYYYMMDD(addDays(fromDate, daysAhead)),
    },
    apiKey
  );

  return rows
    .filter((r) => r.EVENT_NM && r.EVENT_NM !== '토요휴업일')
    .map((r, idx) => {
      const sbtr = r.SBTR_DD_SC_NM || '';
      const dayType: AcademicEvent['dayType'] = sbtr.includes('공휴일')
        ? '공휴일'
        : sbtr.includes('휴업')
        ? '휴업일'
        : '수업일';
      return {
        id: `${r.AA_YMD}-${idx}`,
        date: r.AA_YMD,
        title: r.EVENT_NM,
        dayType,
      };
    });
}

function getTimetableEndpoint(level: string): string {
  if (level.includes('초등')) return 'elsTimetable';
  if (level.includes('중학')) return 'misTimetable';
  return 'hisTimetable';
}

export async function fetchDayTimetable(
  school: SchoolInfo,
  grade: number,
  classNum: number,
  date: Date = new Date(),
  apiKey?: string
): Promise<TimetablePeriod[]> {
  const endpoint = getTimetableEndpoint(school.schoolLevel);
  const rows = await fetchNeisRows<Record<string, string>>(
    endpoint,
    {
      ATPT_OFCDC_SC_CODE: school.officeCode,
      SD_SCHUL_CODE: school.schoolCode,
      ALL_TI_YMD: toYYYYMMDD(date),
      GRADE: String(grade),
      CLASS_NM: String(classNum),
    },
    apiKey
  );

  const unique = new Map<number, TimetablePeriod>();
  for (const r of rows) {
    const period = Number(r.PERIO);
    if (!Number.isNaN(period) && r.ITRT_CNTNT) {
      unique.set(period, {
        period,
        subject: r.ITRT_CNTNT.replace(/^[-*]\s*/, '').trim(),
        timeRange: getPeriodTimeRange(period),
      });
    }
  }
  return Array.from(unique.values()).sort((a, b) => a.period - b.period);
}

export function evaluateTodayClassStatus(
  today: Date,
  timetable: TimetablePeriod[],
  schedule: AcademicEvent[]
): TodayClassStatus {
  const ymd = toYYYYMMDD(today);
  const todayEvents = schedule.filter((ev) => ev.date === ymd);
  const offEvent = todayEvents.find(
    (ev) => ev.dayType === '공휴일' || ev.dayType === '휴업일' || ev.title.includes('방학')
  );

  if (offEvent) {
    return {
      hasClass: false,
      headline: '오늘은 수업이 없어요',
      subline: `${offEvent.title} (${offEvent.dayType}) 일정이 있어요`,
      badgeText: offEvent.dayType,
      reason: 'holiday',
    };
  }

  if (isWeekend(today)) {
    const dayLabel = today.getDay() === 0 ? '일요일' : '토요일';
    return {
      hasClass: false,
      headline: '오늘은 수업이 없어요',
      subline: `${dayLabel}이에요. 밀린 리로스쿨 과제만 가볍게 확인해 보세요`,
      badgeText: '주말',
      reason: 'weekend',
    };
  }

  if (timetable.length > 0) {
    const lastPeriod = timetable[timetable.length - 1];
    const firstSubject = timetable[0]?.subject ?? '';
    return {
      hasClass: true,
      headline: `오늘 ${lastPeriod.period}교시까지 수업이 있어요`,
      subline: `1교시는 ${firstSubject} · 총 ${timetable.length}개 과목이 예정돼 있어요`,
      badgeText: '수업일',
      reason: 'regular',
    };
  }

  return {
    hasClass: true,
    headline: '오늘은 등교일이에요',
    subline: '등록된 NEIS 시간표가 없어 학사일정 기준으로 표시했어요',
    badgeText: '수업일',
    reason: 'no_timetable',
  };
}
