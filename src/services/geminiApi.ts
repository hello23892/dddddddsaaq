import {
  AcademicEvent,
  Assignment,
  DraftLength,
  DraftTone,
  MealInfo,
  TimetablePeriod,
  TodayClassStatus,
} from '../types';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function callGemini(
  apiKey: string,
  model: string,
  prompt: string,
  systemInstruction?: string
): Promise<string> {
  if (!apiKey?.trim()) {
    throw new Error('설정 탭에서 Gemini API 키를 먼저 입력해 주세요.');
  }

  const url = `${GEMINI_BASE}/${model}:generateContent`;
  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.65,
      maxOutputTokens: 2048,
    },
  };

  if (systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: systemInstruction }],
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey.trim(),
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data?.error?.message || `Gemini API 오류 (${res.status})`;
    throw new Error(msg);
  }

  const text = data?.candidates?.[0]?.content?.parts
    ?.map((p: { text?: string }) => p.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Gemini 응답이 비어 있습니다. 다시 시도해 주세요.');
  }
  return text;
}

export async function testGeminiConnection(
  apiKey: string,
  model: string = 'gemini-3.8-flash'
): Promise<string> {
  return callGemini(
    apiKey,
    model,
    '한국어로 딱 한 줄만 인사해줘. "연결 완료!"로 시작해줘.'
  );
}

const TONE_DESC: Record<DraftTone, string> = {
  report: '체계적인 탐구 보고서 형식 (서론-본론-결론 구조)',
  reflection: '진솔하고 자연스러운 고등학생 감상문/소감문 형식',
  summary: '핵심 개념 위주의 깔끔한 요약 정리 형식',
  free: '자연스럽고 논리적인 자유 서술 형식',
};

const LENGTH_DESC: Record<DraftLength, string> = {
  short: '공백 포함 약 300~400자 내외로 간결하게',
  medium: '공백 포함 약 600~800자 내외로 충실하게',
  long: '공백 포함 약 1,000~1,200자 내외로 깊이 있게',
};

export async function generateAssignmentDraft(params: {
  apiKey: string;
  model: string;
  assignment: Assignment;
  tone: DraftTone;
  length: DraftLength;
  personalNotes?: string;
}): Promise<string> {
  const { apiKey, model, assignment, tone, length, personalNotes } = params;

  const systemInstruction = [
    '당신은 한국 고등학생의 학교 과제 초안 작성을 돕는 학습 보조 AI입니다.',
    '최종 제출 전 학생 본인이 직접 읽고 수정·확인할 수 있도록 깔끔한 한국어 초안을 작성하세요.',
    '과도하게 번역투이거나 딱딱한 AI 말투를 피하고, 학생이 자연스럽게 제출할 수 있는 문체로 쓰세요.',
    '마크다운 기호(**, ## 등)는 리로스쿨 텍스트 입력창에 붙여넣기 불편하므로 사용하지 말고 일반 문단으로 작성하세요.',
  ].join('\n');

  const prompt = [
    `[과목] ${assignment.subject}`,
    `[과제 제목] ${assignment.title}`,
    `[과제 안내 및 요구사항]\n${assignment.description}`,
    `[작성 형식] ${TONE_DESC[tone]}`,
    `[희망 분량] ${LENGTH_DESC[length]}`,
    personalNotes?.trim()
      ? `[학생이 꼭 반영하고 싶은 생각/키워드]\n${personalNotes.trim()}`
      : '',
    '\n위 조건에 맞춰 바로 검토하고 수정할 수 있는 과제 초안 본문만 작성해 주세요.',
  ]
    .filter(Boolean)
    .join('\n\n');

  return callGemini(apiKey, model, prompt, systemInstruction);
}

export async function refineAssignmentDraft(params: {
  apiKey: string;
  model: string;
  currentDraft: string;
  instruction: string;
}): Promise<string> {
  const { apiKey, model, currentDraft, instruction } = params;
  const prompt = [
    '아래 과제 초안을 요청사항에 맞게 다듬어 주세요. 마크다운 기호 없이 본문만 출력하세요.',
    `[요청사항] ${instruction}`,
    `[현재 초안]\n${currentDraft}`,
  ].join('\n\n');

  return callGemini(apiKey, model, prompt);
}

export async function parseRiroNoticeToAssignment(params: {
  apiKey: string;
  model: string;
  rawNoticeText: string;
}): Promise<{ subject: string; title: string; description: string; dueDate: string }> {
  const todayStr = new Date().toISOString().slice(0, 10);
  const prompt = [
    `오늘 날짜는 ${todayStr}입니다.`,
    '아래 리로스쿨 공지/과제 안내 텍스트에서 과목, 과제 제목, 핵심 요구사항, 마감일(YYYY-MM-DD)을 추출해 JSON 객체만 출력하세요.',
    '설명이나 코드블록(```) 없이 순수 JSON만 반환하세요.',
    '형식: {"subject": "...", "title": "...", "description": "...", "dueDate": "YYYY-MM-DD"}',
    `\n[원문]\n${params.rawNoticeText}`,
  ].join('\n');

  const raw = await callGemini(params.apiKey, params.model, prompt);
  const cleaned = raw.replace(/```json|```/gi, '').trim();
  const parsed = JSON.parse(cleaned);
  return {
    subject: String(parsed.subject || '일반'),
    title: String(parsed.title || '리로스쿨 과제'),
    description: String(parsed.description || params.rawNoticeText),
    dueDate: String(parsed.dueDate || todayStr),
  };
}

export async function generateDailyBriefing(params: {
  apiKey: string;
  model: string;
  classStatus: TodayClassStatus;
  timetable: TimetablePeriod[];
  meals: MealInfo[];
  schedule: AcademicEvent[];
  pendingAssignments: Assignment[];
}): Promise<string> {
  const lunch = params.meals.find((m) => m.mealType === '중식') ?? params.meals[0];
  const prompt = [
    '토스(Toss) 앱처럼 담백하고 다정한 반말/존댓말(~해요체)로 오늘 하루 브리핑을 2문장 이내로 짧게 써줘.',
    `수업 여부: ${params.classStatus.headline} (${params.classStatus.subline})`,
    `시간표: ${params.timetable.map((t) => t.subject).join(', ') || '없음'}`,
    `급식: ${lunch ? lunch.dishes.slice(0, 4).join(', ') : '정보 없음'}`,
    `남은 과제: ${params.pendingAssignments.map((a) => `${a.subject}(${a.title}, 마감 ${a.dueDate})`).join('; ') || '없음'}`,
    `다가오는 학사일정: ${params.schedule.slice(0, 2).map((s) => `${s.date} ${s.title}`).join(', ') || '없음'}`,
  ].join('\n');

  return callGemini(params.apiKey, params.model, prompt);
}
