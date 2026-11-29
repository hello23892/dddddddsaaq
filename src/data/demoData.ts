import { AcademicEvent, Assignment, MealInfo, SchoolInfo, TimetablePeriod } from '../types';
import { addDays, getPeriodTimeRange, toISODate, toYYYYMMDD } from '../utils/dateUtils';

export const DEMO_SCHOOL: SchoolInfo = {
  officeCode: 'B10',
  schoolCode: '7010057',
  schoolName: '한빛고등학교 (데모)',
  schoolLevel: '고등학교',
  address: '서울특별시 강남구',
};

export function getDemoTimetable(dayIndex?: number): TimetablePeriod[] {
  const weekly: Record<number, string[]> = {
    1: ['문학', '수학Ⅰ', '영어 독해', '물리학Ⅰ', '체육', '정보', '창체'],
    2: ['수학Ⅰ', '화학Ⅰ', '영어Ⅰ', '한국사', '문학', '음악', '자율활동'],
    3: ['영어Ⅰ', '문학', '물리학Ⅰ', '수학Ⅰ', '동아리', '동아리'],
    4: ['한국사', '수학Ⅰ', '화학Ⅰ', '정보', '영어 독해', '진로', '문학'],
    5: ['물리학Ⅰ', '영어Ⅰ', '수학Ⅰ', '체육', '한국사', '화학Ⅰ'],
  };
  const d = dayIndex ?? new Date().getDay();
  const list = weekly[d] ?? weekly[1];
  return list.map((subject, idx) => ({
    period: idx + 1,
    subject,
    timeRange: getPeriodTimeRange(idx + 1),
  }));
}

export function getDemoWeeklyTimetable(): Record<string, TimetablePeriod[]> {
  return {
    월: getDemoTimetable(1),
    화: getDemoTimetable(2),
    수: getDemoTimetable(3),
    목: getDemoTimetable(4),
    금: getDemoTimetable(5),
  };
}

export function getDemoMeals(date: Date = new Date()): MealInfo[] {
  const ymd = toYYYYMMDD(date);
  return [
    {
      mealType: '중식',
      date: ymd,
      dishes: [
        '차조기장밥',
        '차돌박이된장찌개',
        '매콤치즈닭갈비',
        '계란말이 & 케첩',
        '배추김치',
        '샤인머스캣 요거트',
      ],
      calories: '782.4 Kcal',
      allergies: ['우유', '대두', '밀', '닭고기', '난류'],
    },
    {
      mealType: '석식',
      date: ymd,
      dishes: [
        '돈코츠 라멘',
        '미니 치킨마요덮밥',
        '단무지무침',
        '깍두기',
        '사과주스',
      ],
      calories: '715.0 Kcal',
      allergies: ['난류', '대두', '밀', '돼지고기', '닭고기'],
    },
  ];
}

export function getDemoSchedule(baseDate: Date = new Date()): AcademicEvent[] {
  return [
    {
      id: 'demo-ev-1',
      date: toYYYYMMDD(addDays(baseDate, 2)),
      title: '수학 수행평가 (미적분 단원)',
      dayType: '수업일',
    },
    {
      id: 'demo-ev-2',
      date: toYYYYMMDD(addDays(baseDate, 5)),
      title: '교내 탐구 발표대회 제출 마감',
      dayType: '수업일',
    },
    {
      id: 'demo-ev-3',
      date: toYYYYMMDD(addDays(baseDate, 9)),
      title: '기말고사 시작 (1일차)',
      dayType: '수업일',
    },
    {
      id: 'demo-ev-4',
      date: toYYYYMMDD(addDays(baseDate, 14)),
      title: '재량휴업일 (학교장 지정)',
      dayType: '휴업일',
    },
    {
      id: 'demo-ev-5',
      date: toYYYYMMDD(addDays(baseDate, 21)),
      title: '겨울방학식',
      dayType: '수업일',
    },
  ];
}

export function getDemoAssignments(baseDate: Date = new Date()): Assignment[] {
  const nowIso = baseDate.toISOString();
  return [
    {
      id: 'riro-assign-1',
      source: 'riroschool',
      subject: '문학',
      title: '현대시 감상문 작성 및 리로스쿨 제출',
      description:
        '교과서 수록 현대시 중 1편을 선택하여 화자의 정서와 표현상 특징을 분석하고, 자신의 경험과 연결 지어 600자 내외의 감상문을 작성하세요. (리로스쿨 포트폴리오 제출)',
      dueDate: toISODate(addDays(baseDate, 1)),
      riroUrl: 'https://riroschool.kr',
      status: 'pending',
      updatedAt: nowIso,
    },
    {
      id: 'riro-assign-2',
      source: 'riroschool',
      subject: '정보',
      title: '생성형 AI의 윤리적 활용 탐구 보고서',
      description:
        '일상생활이나 학습에서 AI를 활용할 때 발생할 수 있는 윤리적 쟁점(저작권, 사실 검증, 개인정보)을 2가지 이상 선정하고 본인의 해결 방안을 서술하세요.',
      dueDate: toISODate(addDays(baseDate, 3)),
      riroUrl: 'https://riroschool.kr',
      status: 'pending',
      updatedAt: nowIso,
    },
    {
      id: 'riro-assign-3',
      source: 'riroschool',
      subject: '물리학Ⅰ',
      title: '일상 속 에너지 보존 법칙 사례 조사',
      description:
        '롤러코스터, 진자 운동, 회생 제동 중 하나를 골라 역학적 에너지 전환 과정을 알기 쉽게 요약 정리하세요.',
      dueDate: toISODate(addDays(baseDate, 6)),
      riroUrl: 'https://riroschool.kr',
      status: 'confirmed',
      aiDraft: '회생 제동 시스템은 전기차 감속 시 운동 에너지를 전기 에너지로 전환해 배터리에 저장하는 기술입니다...',
      finalContent: '회생 제동 시스템은 전기차 감속 시 운동 에너지를 전기 에너지로 전환해 배터리에 저장하는 기술입니다. 직접 조사한 수치를 추가해 정리했습니다.',
      confirmedAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}
