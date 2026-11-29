export type SchoolLevel = '초등학교' | '중학교' | '고등학교' | '특수학교' | string;

export interface SchoolInfo {
  officeCode: string; // ATPT_OFCDC_SC_CODE (예: B10)
  schoolCode: string; // SD_SCHUL_CODE (예: 7010057)
  schoolName: string; // SCHUL_NM (예: 서울고등학교)
  schoolLevel: SchoolLevel; // SCHUL_KND_SC_NM
  address: string; // ORG_RDNMA
}

export interface TimetablePeriod {
  period: number; // 1 ~ 8
  subject: string;
  timeRange: string; // e.g., "08:40 - 09:30"
  teacher?: string;
  room?: string;
}

export interface MealInfo {
  mealType: '조식' | '중식' | '석식';
  date: string; // YYYYMMDD
  dishes: string[]; // cleaned menu items
  calories: string; // e.g., "742.5 Kcal"
  allergies: string[]; // extracted allergy codes if any
}

export interface AcademicEvent {
  id: string;
  date: string; // YYYYMMDD
  title: string;
  dayType: '공휴일' | '휴업일' | '수업일';
  grades?: string;
}

export type AssignmentStatus = 'pending' | 'drafted' | 'confirmed';

export type DraftTone = 'report' | 'reflection' | 'summary' | 'free';
export type DraftLength = 'short' | 'medium' | 'long';

export interface Assignment {
  id: string;
  source: 'riroschool' | 'manual';
  subject: string;
  title: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  riroUrl?: string;
  status: AssignmentStatus;
  aiDraft?: string;
  finalContent?: string;
  confirmedAt?: string;
  updatedAt: string;
}

export type GeminiModelId =
  | 'gemini-3.8-flash'
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon';

export type RiroUserType = '1' | '2' | '3'; // 1: 학생, 2: 학부모, 3: 교사

export interface AppSettings {
  school: SchoolInfo | null;
  grade: number;
  classNum: number;
  neisApiKey: string;
  geminiApiKey: string;
  geminiModel: GeminiModelId;
  riroSchoolUrl: string; // e.g., https://daewonms.riroschool.kr
  riroBridgeUrl: string; // optional bridge for web/PWA CORS
  riroUserType: RiroUserType;
  riroStudentId: string;
  riroPassword: string;
  riroConnected: boolean;
  riroLastSyncedAt?: string;
  demoMode: boolean;
}

export interface TodayClassStatus {
  hasClass: boolean;
  headline: string;
  subline: string;
  badgeText: string;
  reason: 'regular' | 'weekend' | 'holiday' | 'no_timetable';
}
