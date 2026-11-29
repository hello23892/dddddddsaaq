import { Assignment, RiroUserType } from '../types';

export interface RiroLoginParams {
  riroSchoolUrl: string;
  id: string;
  pw: string;
  userType: RiroUserType;
  bridgeUrl?: string;
}

export interface RiroLoginResult {
  ok: boolean;
  message: string;
  landingUrl?: string;
  cookie?: string;
}

export interface RiroSyncResult {
  assignments: Assignment[];
  noticesCount: number;
  syncedAt: string;
}

function normalizeRiroBase(url: string): string {
  const trimmed = (url || 'https://daewonms.riroschool.kr').trim();
  const stripped = trimmed.replace(/\/user\.php.*$/i, '').replace(/\/+$/, '');
  return stripped.startsWith('http') ? stripped : `https://${stripped}`;
}

/**
 * Signs in to Riroschool (e.g. https://daewonms.riroschool.kr/ajax.php)
 * using the user's own credentials.
 * - On native iOS (React Native), connects directly without CORS issues.
 * - If bridgeUrl is provided (e.g. for web/PWA), routes through local riro-bridge.
 */
export async function loginRiroschool(params: RiroLoginParams): Promise<RiroLoginResult> {
  const baseUrl = normalizeRiroBase(params.riroSchoolUrl);
  const id = params.id.trim();
  const pw = params.pw;

  if (!id || !pw) {
    throw new Error('리로스쿨 아이디(또는 이메일)와 비밀번호를 입력해 주세요.');
  }

  // Optional bridge path (useful on web/PWA where browser CORS blocks direct POST)
  if (params.bridgeUrl?.trim()) {
    const bridge = params.bridgeUrl.trim().replace(/\/+$/, '');
    const res = await fetch(`${bridge}/api/riro/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        riroUrl: baseUrl,
        id,
        pw,
        userType: params.userType,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || data.msg || `브릿지 로그인 실패 (${res.status})`);
    }
    return {
      ok: true,
      message: data.message || '리로스쿨 로그인에 성공했어요.',
      landingUrl: data.landingUrl,
    };
  }

  // Direct Riroschool AJAX login (matches daewonms.riroschool.kr/user.php?action=signin)
  const form = new URLSearchParams({
    app: 'user',
    mode: 'login',
    userType: params.userType,
    id,
    pw,
    deeplink: '',
    redirect_link: '',
  });

  const res = await fetch(`${baseUrl}/ajax.php`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
      Referer: `${baseUrl}/user.php?action=signin`,
    },
    body: form.toString(),
  });

  const json = await res.json().catch(() => null);
  if (!json) {
    throw new Error(`리로스쿨 응답을 읽지 못했어요 (HTTP ${res.status}).`);
  }

  if (json?.data?.otp === 1 || json?.data?.otp === '1') {
    throw new Error(
      '계정에 2단계 인증(OTP)이 설정되어 있어요. 리로스쿨 웹에서 직접 로그인해 주세요.'
    );
  }

  if (String(json.code) !== '000') {
    throw new Error(json.msg || '아이디 또는 비밀번호를 다시 확인해 주세요.');
  }

  const setCookie = res.headers.get('set-cookie') || '';
  return {
    ok: true,
    message: '리로스쿨 로그인 완료!',
    landingUrl: json?.data?.url
      ? json.data.url.startsWith('http')
        ? json.data.url
        : `${baseUrl}/${json.data.url.replace(/^\/+/, '')}`
      : baseUrl,
    cookie: setCookie,
  };
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAssignmentsFromHtml(html: string, baseUrl: string): Assignment[] {
  const nowIso = new Date().toISOString();
  const defaultDue = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const results: Assignment[] = [];
  const seen = new Set<string>();

  // Extract board table rows containing links to portfolio / board items
  const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = rowRegex.exec(html)) !== null) {
    const rowHtml = match[1];
    const linkMatch = rowHtml.match(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;

    const href = linkMatch[1];
    const title = stripTags(linkMatch[2]);
    if (!title || title.length < 2 || seen.has(title)) continue;
    if (/로그인|회원가입|공지사항 더보기/i.test(title)) continue;

    seen.add(title);
    const textRow = stripTags(rowHtml);
    const dateMatch = textRow.match(/20\d{2}[-./]\d{1,2}[-./]\d{1,2}/);
    const dueDate = dateMatch ? dateMatch[0].replace(/[./]/g, '-') : defaultDue;

    const fullUrl = href.startsWith('http')
      ? href
      : `${baseUrl}/${href.replace(/^\/+/, '')}`;

    results.push({
      id: `riro-${idx++}-${title.slice(0, 18)}`,
      source: 'riroschool',
      subject: '리로스쿨',
      title,
      description: textRow.slice(0, 180) || '리로스쿨에서 동기화한 항목입니다.',
      dueDate,
      riroUrl: fullUrl,
      status: 'pending',
      updatedAt: nowIso,
    });
  }

  return results;
}

/**
 * Logs in with the user's saved Riroschool credentials and syncs assignments/notices.
 */
export async function syncRiroschool(params: RiroLoginParams): Promise<RiroSyncResult> {
  const baseUrl = normalizeRiroBase(params.riroSchoolUrl);
  const nowIso = new Date().toISOString();

  // Route through local riro-bridge when configured
  if (params.bridgeUrl?.trim()) {
    const bridge = params.bridgeUrl.trim().replace(/\/+$/, '');
    const res = await fetch(`${bridge}/api/riro/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        riroUrl: baseUrl,
        id: params.id.trim(),
        pw: params.pw,
        userType: params.userType,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `리로스쿨 동기화 실패 (${res.status})`);
    }
    const assignments: Assignment[] = (data.assignments ?? []).map(
      (item: Record<string, string>, idx: number) => ({
        id: item.id || `riro-sync-${Date.now()}-${idx}`,
        source: 'riroschool',
        subject: item.subject || '리로스쿨',
        title: item.title || '제목 없는 과제',
        description: item.description || '리로스쿨에서 불러온 과제입니다.',
        dueDate: item.dueDate || nowIso.slice(0, 10),
        riroUrl: item.url || baseUrl,
        status: 'pending',
        updatedAt: nowIso,
      })
    );
    return {
      assignments,
      noticesCount: Number(data.noticesCount ?? assignments.length),
      syncedAt: nowIso,
    };
  }

  // Direct mobile login + fetch (iOS React Native)
  const loginRes = await loginRiroschool(params);

  // Fetch main & portfolio pages using active session cookies
  const candidatePaths = ['/portfolio.php', '/msg.php', '/index.php'];
  let collected: Assignment[] = [];

  for (const path of candidatePaths) {
    try {
      const pageRes = await fetch(`${baseUrl}${path}`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          ...(loginRes.cookie ? { Cookie: loginRes.cookie } : {}),
          Referer: `${baseUrl}/`,
        },
      });
      const html = await pageRes.text();
      const found = parseAssignmentsFromHtml(html, baseUrl);
      if (found.length > 0) {
        collected = [...collected, ...found];
      }
      if (collected.length >= 10) break;
    } catch {
      // Try next board path
    }
  }

  return {
    assignments: collected,
    noticesCount: collected.length,
    syncedAt: nowIso,
  };
}
