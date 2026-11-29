/**
 * Riroschool Sync Bridge (Zero-dependency Node.js)
 */

const http = require('http');

const PORT = Number(process.env.PORT || 4000);
const DEFAULT_RIRO_URL = (process.env.RIRO_URL || 'https://daewonms.riroschool.kr').replace(/\/+$/, '');

function normalizeBaseUrl(url) {
  const cleaned = String(url || DEFAULT_RIRO_URL)
    .trim()
    .replace(/\/user\.php.*$/i, '')
    .replace(/\/+$/, '');
  return cleaned.startsWith('http') ? cleaned : `https://${cleaned}`;
}

function stripHtml(raw = '') {
  return String(raw)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try { resolve(JSON.parse(body)); } catch { resolve({}); }
    });
  });
}

function extractCookies(headers) {
  const raw = headers.getSetCookie ? headers.getSetCookie() : [];
  return raw.map((c) => c.split(';')[0]).join('; ');
}

async function loginRiro({ riroUrl, id, pw, userType = '1' }) {
  const baseUrl = normalizeBaseUrl(riroUrl);
  if (!id?.trim() || !pw) throw new Error('리로스쿨 아이디(이메일)와 비밀번호를 입력해 주세요.');

  const form = new URLSearchParams({
    app: 'user', mode: 'login', userType: String(userType || '1'),
    id: id.trim(), pw, deeplink: '', redirect_link: '',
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
  if (!json) throw new Error(`리로스쿨 서버 응답 오류 (${res.status})`);
  if (json?.data?.otp == 1) throw new Error('2단계 인증(OTP)이 설정된 계정입니다.');
  if (String(json.code) !== '000') throw new Error(json.msg || '로그인 정보를 확인해 주세요.');

  return { cookie: extractCookies(res.headers), baseUrl, landingUrl: json?.data?.url || baseUrl };
}

const BOARDS = [
  { path: '/board_msg.php?db=1901', cat: '가정통신문·알림', kind: 'notice' },
  { path: '/tables.php?db=1841', cat: '개인별공지', kind: 'notice' },
  { path: '/board.php?db=1003', cat: '학교 게시판', kind: 'notice' },
  { path: '/portfolio.php?db=1551&t_doc=0&cate=0', cat: '활동보고서 (과제)', kind: 'assignment' },
  { path: '/portfolio.php?db=1502&t_doc=0&cate=0', cat: '포트폴리오', kind: 'assignment' },
];

async function crawlAllBoards(baseUrl, cookie) {
  const notices = [];
  const assignments = [];
  const todos = [];
  const seen = new Set();

  for (const b of BOARDS) {
    try {
      const res = await fetch(`${baseUrl}${b.path}`, { headers: { Cookie: cookie, Referer: `${baseUrl}/` } });
      const html = await res.text();
      const trs = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
      let idx = 0;
      for (const tr of trs) {
        if (/<th[\s>]/i.test(tr)) continue;
        const aMatch = tr.match(/<a[^>]*href=["']([^"']*(?:action=view|uid=|idx=|view)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i);
        if (!aMatch) continue;
        const href = aMatch[1].trim();
        const title = stripHtml(aMatch[2]);
        if (title.length < 3 || seen.has(title)) continue;
        seen.add(title);

        const text = stripHtml(tr);
        const dm = text.match(/20\d{2}[-./]\d{1,2}[-./]\d{1,2}/);
        const dateVal = dm ? dm[0].replace(/[./]/g, '-') : new Date().toISOString().slice(0, 10);
        const fullUrl = href.startsWith('http') ? href : `${baseUrl}/${href.replace(/^\/+/, '')}`;

        if (b.kind === 'assignment') {
          assignments.push({ id: `riro-a-${idx++}`, subject: b.cat, title, description: text.slice(0, 180), dueDate: dateVal, url: fullUrl });
        } else {
          notices.push({ id: `riro-n-${idx++}`, board: b.cat, title, date: dateVal, summary: text.slice(0, 180), url: fullUrl });
        }
      }
    } catch {}
  }
  return { notices, assignments, todos };
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const send = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };

  if (req.url === '/health') return send(200, { ok: true, defaultRiroUrl: DEFAULT_RIRO_URL });

  if (req.url === '/api/riro/login' && req.method === 'POST') {
    try {
      const { landingUrl } = await loginRiro(await readJsonBody(req));
      return send(200, { ok: true, message: '대원국제중 리로스쿨 로그인 완료!', landingUrl });
    } catch (e) { return send(401, { ok: false, error: e.message }); }
  }

  if (req.url === '/api/riro/sync' && req.method === 'POST') {
    try {
      const { cookie, baseUrl } = await loginRiro(await readJsonBody(req));
      const data = await crawlAllBoards(baseUrl, cookie);
      return send(200, { ok: true, ...data, syncedAt: new Date().toISOString() });
    } catch (e) { return send(500, { ok: false, error: e.message }); }
  }

  send(404, { error: 'Not Found' });
});

server.listen(PORT, '0.0.0.0', () => console.log(`[riro-bridge] Listening on http://0.0.0.0:${PORT}`));
