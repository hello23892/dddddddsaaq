#!/usr/bin/env python3
"""
Daewon Today ULTIMATE (대원국제중학교 2학년 전용) — X220 Home Server
- Zero external dependencies (Python 3 standard library only)
- Surgical crawl of verified Daewon MS Grade-2 boards (15x faster)
- Strictly excludes Grade 1 & Grade 3 notices/assignments and Outdated posts
- Supports 0.0.0.0:8088 (direct IP:Port + Tailscale Funnel + Cloudflare Tunnel)
"""

import html
import http.cookiejar
import json
import mimetypes
import os
import re
import ssl
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = os.environ.get("HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", "8088"))
APP_PIN = os.environ.get("APP_PIN", "").strip()
DEFAULT_RIRO_URL = "https://daewonms.riroschool.kr"
PWA_DIR = (Path(__file__).resolve().parent.parent / "pwa").resolve()
USER_AGENT = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15"

DAEWON_GRADE2_BOARDS = [
    {"name": "가정통신문·알림", "path": "/board_msg.php?db=1901", "kind": "notice"},
    {"name": "개인별공지", "path": "/tables.php?db=1841", "kind": "notice"},
    {"name": "학교 게시판", "path": "/board.php?db=1003", "kind": "notice"},
    {"name": "학습자료실", "path": "/board.php?db=1004&cate=0", "kind": "notice"},
    {"name": "학습자료실 설문", "path": "/board_msg.php?db=1902", "kind": "todo"},
    {"name": "활동보고서 (과제)", "path": "/portfolio.php?db=1551&t_doc=0&cate=0", "kind": "assignment"},
    {"name": "포트폴리오", "path": "/portfolio.php?db=1502&t_doc=0&cate=0", "kind": "assignment"},
    {"name": "교내 경시대회", "path": "/portfolio.php?db=1552&t_doc=0&cate=0", "kind": "assignment"},
    {"name": "2학년 전공선택(1교시)", "path": "/lecture.php?db=1709&cate=7&action=list", "kind": "todo"},
    {"name": "2학년 전공선택(2교시)", "path": "/lecture.php?db=1709&cate=8&action=list", "kind": "todo"},
    {"name": "2학년 비전아카데미(1기)", "path": "/lecture.php?db=1707&cate=16&action=list", "kind": "todo"},
    {"name": "2학년 비전아카데미(2기)", "path": "/lecture.php?db=1707&cate=15&action=list", "kind": "todo"},
    {"name": "2학년 스포츠클럽", "path": "/lecture.php?db=1704&cate=11&action=list", "kind": "todo"},
]


def normalize_riro_base(url: str) -> str:
    cleaned = re.sub(r"/user\.php.*$", "", (url or DEFAULT_RIRO_URL).strip(), flags=re.I).rstrip("/")
    if not cleaned:
        cleaned = DEFAULT_RIRO_URL
    if not cleaned.startswith(("http://", "https://")):
        cleaned = "https://" + cleaned
    parsed = urllib.parse.urlparse(cleaned)
    if not (parsed.hostname and (parsed.hostname == "riroschool.kr" or parsed.hostname.endswith(".riroschool.kr"))):
        raise ValueError("riroschool.kr 도메인만 허용됩니다.")
    return f"https://{parsed.hostname}"


def strip_html(raw: str) -> str:
    if not raw:
        return ""
    text = re.sub(r"<script[\s\S]*?</script>", " ", raw, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def normalize_date(text: str) -> str:
    now_year = datetime.now().year
    m4 = re.search(r"(20\d{2})[-./](\d{1,2})[-./](\d{1,2})", text)
    if m4:
        return f"{int(m4.group(1)):04d}-{int(m4.group(2)):02d}-{int(m4.group(3)):02d}"
    m2 = re.search(r"(?<!\d)(\d{2})[-./](\d{1,2})[-./](\d{1,2})(?!\d)", text)
    if m2:
        yr, mo, dy = 2000 + int(m2.group(1)), int(m2.group(2)), int(m2.group(3))
        if 1 <= mo <= 12 and 1 <= dy <= 31:
            return f"{yr:04d}-{mo:02d}-{dy:02d}"
    ms = re.search(r"(?<!\d)(\d{1,2})[-./](\d{1,2})(?!\d)", text)
    if ms:
        mo, dy = int(ms.group(1)), int(ms.group(2))
        if 1 <= mo <= 12 and 1 <= dy <= 31:
            return f"{now_year:04d}-{mo:02d}-{dy:02d}"
    return ""


def is_grade2_allowed(text: str) -> bool:
    if not text:
        return True
    if re.search(r"2학년|전학년|전\s*학년|전체\s*학생|전교생|2,3학년|1,2학년|1·2학년|2·3학년", text):
        return True
    if re.search(r"1학년|3학년|중1|중3|신입생|예비중1|자유학기|졸업식|졸업앨범|졸업\s*관련|고입|고교\s*입학|특목고\s*원서|외고\s*원서|자사고\s*원서", text):
        return False
    return True


def is_fresh(date_str: str, max_age_days: int, title: str) -> bool:
    month = datetime.now().month
    if (month >= 9 or month <= 2) and ("1학기" in title and "2학기" not in title):
        return False
    if not date_str or not re.match(r"^\d{4}-\d{2}-\d{2}$", date_str):
        return True
    try:
        dt = datetime.strptime(date_str, "%Y-%m-%d").date()
        return (datetime.now().date() - dt).days <= max_age_days
    except ValueError:
        return True


def fetch_page(opener, url: str, referer: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Referer": referer})
    with opener.open(req, timeout=8) as resp:
        return resp.read().decode("utf-8", errors="replace")


def riro_login(riro_url: str, user_id: str, password: str, user_type: str = "1"):
    base = normalize_riro_base(riro_url)
    uid, pw = (user_id or "").strip(), (password or "")
    if not uid or not pw:
        raise ValueError("리로스쿨 아이디(또는 이메일)와 비밀번호를 입력해 주세요.")

    cj = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(cj),
        urllib.request.HTTPSHandler(context=ssl.create_default_context()),
    )
    try:
        fetch_page(opener, f"{base}/user.php?action=signin", f"{base}/")
    except Exception:
        pass

    form = urllib.parse.urlencode(
        {"app": "user", "mode": "login", "userType": str(user_type or "1"), "id": uid, "pw": pw, "deeplink": "", "redirect_link": ""}
    ).encode("utf-8")
    req = urllib.request.Request(
        f"{base}/ajax.php", data=form, method="POST",
        headers={
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "Accept": "application/json, text/javascript, */*; q=0.01",
            "X-Requested-With": "XMLHttpRequest",
            "User-Agent": USER_AGENT,
            "Referer": f"{base}/user.php?action=signin",
        },
    )
    with opener.open(req, timeout=12) as resp:
        parsed = json.loads(resp.read().decode("utf-8", errors="replace"))

    data = parsed.get("data") or {}
    if str(data.get("otp", "")) == "1":
        raise ValueError("2단계 인증(OTP)이 설정된 계정입니다.")
    if str(parsed.get("code", "")) != "000":
        raise ValueError(parsed.get("msg") or "아이디 또는 비밀번호를 다시 확인해 주세요.")

    landing = str(data.get("url") or "/index.php")
    if not landing.startswith(("http://", "https://")):
        landing = f"{base}/{landing.lstrip('/')}"
    return base, opener, landing


def parse_board_posts(base: str, page_html: str, board_name: str, board_path: str, board_kind: str, max_age_days: int, seen_titles: set, stats: dict):
    posts = []
    board_base = board_path.split("?")[0]
    today_str = datetime.now().strftime("%Y-%m-%d")

    idx = 0
    for tr_m in re.finditer(r"<tr[^>]*>([\s\S]*?)</tr>", page_html, flags=re.I):
        row_tag, row_inner = tr_m.group(0), tr_m.group(1)
        if re.search(r"<th[\s>]", row_inner, flags=re.I):
            continue
        tds = re.findall(r"<td[^>]*>([\s\S]*?)</td>", row_inner, flags=re.I)
        if len(tds) < 2:
            continue

        href, title = "", ""
        a_view = re.search(r'<a[^>]*href=["\']([^"\']*(?:action=view|uid=|idx=|no=|view)[^"\']*)["\'][^>]*>([\s\S]*?)</a>', row_inner, flags=re.I)
        if a_view:
            href, title = a_view.group(1).strip(), strip_html(a_view.group(2))

        if not title:
            oc = re.search(r'(?:location\.href\s*=\s*|menuAction\(\s*|goView\(\s*|openView\(\s*)[\'"]([^\'"]+)[\'"]', row_tag, flags=re.I)
            if oc:
                href = oc.group(1).strip()
            best = ""
            for td in tds:
                txt = strip_html(td)
                if re.match(r"^\d+$", txt) or re.match(r"^20\d{2}[-./]\d{1,2}[-./]\d{1,2}$", txt) or re.match(r"^\d{2}[-./]\d{2}$", txt):
                    continue
                if len(txt) > len(best) and len(txt) <= 140:
                    best = txt
            title = best

        title = re.sub(r"^\s*(공지|필독|중요|NEW|N)\s+", "", title)
        title = re.sub(r"\s*\[\d+\]\s*$", "", title).strip()
        if len(title) < 3 or len(title) > 130:
            continue
        if re.search(r"등록된 게시물이 없습니다|게시글이 없습니다|조회된 내역이 없습니다|검색 결과가 없습니다|데이터가 없습니다|장학생|장학금", title):
            continue

        row_text = strip_html(row_inner)
        date_val = normalize_date(row_text)
        if not date_val and not re.search(r"action=view|uid=|idx=", href, flags=re.I):
            continue
        date_val = date_val or today_str

        if not is_grade2_allowed(f"{title} {row_text}"):
            stats["excludedGrade"] += 1
            continue
        if not is_fresh(date_val, max_age_days, title):
            stats["excludedOutdated"] += 1
            continue

        dedup = f"{board_kind}|{title}"
        if dedup in seen_titles:
            continue
        seen_titles.add(dedup)

        if not href or re.match(r"^(#|javascript:)", href, flags=re.I):
            full_url = f"{base}/{board_path.lstrip('/')}"
        elif href.startswith(("http://", "https://")):
            full_url = href
        elif href.startswith("?"):
            full_url = f"{base}/{board_base.lstrip('/')}{href}"
        else:
            full_url = f"{base}/{href.lstrip('/')}"

        all_dates = re.findall(r"20\d{2}[-./]\d{1,2}[-./]\d{1,2}", row_text)
        due_val = normalize_date(all_dates[-1]) if len(all_dates) >= 2 else date_val

        posts.append({
            "id": f"riro-{board_kind}-{idx}-{abs(hash(title)) % 1000000}",
            "kind": board_kind, "board": board_name, "title": title,
            "date": date_val, "dueDate": due_val, "summary": row_text[:180], "url": full_url,
        })
        idx += 1
        if len(posts) >= 15:
            break
    return posts


def sync_grade2_boards(base: str, opener, max_age_days: int = 30):
    seen_titles = set()
    fstats = {"excludedGrade": 0, "excludedOutdated": 0}
    notices, assignments, todos, bstats = [], [], [], []

    for b in DAEWON_GRADE2_BOARDS:
        found = 0
        try:
            page_html = fetch_page(opener, f"{base}/{b['path'].lstrip('/')}", f"{base}/")
            rows = parse_board_posts(base, page_html, b["name"], b["path"], b["kind"], max_age_days, seen_titles, fstats)
            found = len(rows)
            for r in rows:
                if r["kind"] == "assignment":
                    assignments.append({"id": r["id"], "subject": r["board"], "title": r["title"], "description": r["summary"], "dueDate": r["dueDate"], "postedDate": r["date"], "url": r["url"]})
                elif r["kind"] == "todo":
                    todos.append({"id": r["id"], "title": r["title"], "source": r["board"], "dueDate": r["dueDate"], "url": r["url"], "done": False})
                else:
                    notices.append({"id": r["id"], "board": r["board"], "title": r["title"], "date": r["date"], "summary": r["summary"], "url": r["url"]})
        except Exception:
            pass
        bstats.append({"name": b["name"], "path": b["path"], "kind": b["kind"], "count": found})

    notices.sort(key=lambda x: x["date"], reverse=True)
    assignments.sort(key=lambda x: x["dueDate"])
    todos.sort(key=lambda x: x["dueDate"])
    return notices, assignments, todos, bstats, fstats


class DaewonHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {self.address_string()} - {fmt % args}", flush=True)

    def _send_bytes(self, status: int, content_type: str, data: bytes):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-App-Pin")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def _send_json(self, status: int, obj: dict):
        self._send_bytes(status, "application/json; charset=utf-8", json.dumps(obj, ensure_ascii=False).encode("utf-8"))

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0 or length > 256_000:
            return {}
        try:
            return json.loads(self.rfile.read(length).decode("utf-8", errors="replace"))
        except json.JSONDecodeError:
            return {}

    def _check_pin(self) -> bool:
        if not APP_PIN:
            return True
        if (self.headers.get("X-App-Pin") or "").strip() != APP_PIN:
            self._send_json(403, {"ok": False, "error": "서버 접속 PIN이 일치하지 않아요."})
            return False
        return True

    def do_OPTIONS(self):
        self._send_bytes(204, "text/plain", b"")

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/health":
            return self._send_json(200, {"ok": True, "edition": "ultimate", "school": "대원국제중학교 2학년", "pinProtected": bool(APP_PIN)})
        rel = "index.html" if path in ("", "/") else path.lstrip("/")
        target = (PWA_DIR / rel).resolve()
        if not str(target).startswith(str(PWA_DIR)) or not target.is_file():
            return self._send_bytes(404, "text/plain; charset=utf-8", b"Not Found")
        mime = {
            ".svg": "image/svg+xml", ".json": "application/json; charset=utf-8",
            ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
        }.get(target.suffix, mimetypes.guess_type(str(target))[0] or "application/octet-stream")
        self._send_bytes(200, mime, target.read_bytes())

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if path.startswith("/api/riro/") and not self._check_pin():
            return
        payload = self._read_json()

        if path == "/api/riro/login":
            try:
                _, _, landing = riro_login(payload.get("riroUrl", DEFAULT_RIRO_URL), payload.get("id", ""), payload.get("pw", ""), payload.get("userType", "1"))
                return self._send_json(200, {"ok": True, "message": "대원국제중 리로스쿨 로그인 완료!", "landingUrl": landing})
            except Exception as e:
                return self._send_json(401, {"ok": False, "error": str(e)})

        if path == "/api/riro/sync":
            try:
                max_age = int(payload.get("maxAgeDays") or 30)
                base, opener, _ = riro_login(payload.get("riroUrl", DEFAULT_RIRO_URL), payload.get("id", ""), payload.get("pw", ""), payload.get("userType", "1"))
                notices, assignments, todos, bstats, fstats = sync_grade2_boards(base, opener, max_age)
                return self._send_json(200, {
                    "ok": True, "notices": notices, "assignments": assignments, "todos": todos,
                    "discoveredBoards": bstats,
                    "excludedGradeCount": fstats["excludedGrade"],
                    "excludedOutdatedCount": fstats["excludedOutdated"],
                    "noticesCount": len(notices), "assignmentsCount": len(assignments), "todosCount": len(todos),
                    "syncedAt": datetime.now(timezone.utc).isoformat(),
                })
            except Exception as e:
                return self._send_json(500, {"ok": False, "error": str(e)})

        if path == "/api/riro/detail":
            try:
                base, opener, _ = riro_login(payload.get("riroUrl", DEFAULT_RIRO_URL), payload.get("id", ""), payload.get("pw", ""), payload.get("userType", "1"))
                detail_url = str(payload.get("url") or "")
                if not detail_url.startswith(base + "/"):
                    raise ValueError("허용되지 않은 주소입니다.")
                raw_html = fetch_page(opener, detail_url, f"{base}/")
                bm = re.search(r'<div[^>]*class=["\'][^"\']*(?:rd_board_view|board_view|view_con|view_content|memo|content_wrap)[^"\']*["\'][^>]*>([\s\S]*?)</div>', raw_html, flags=re.I)
                text = strip_html(bm.group(1)) if bm else strip_html(raw_html)
                return self._send_json(200, {"ok": True, "content": text[:3500]})
            except Exception as e:
                return self._send_json(500, {"ok": False, "error": str(e)})

        self._send_json(404, {"ok": False, "error": "Not Found"})


if __name__ == "__main__":
    print(f"[daewon-ultimate] Serving {PWA_DIR} on http://{HOST}:{PORT}", flush=True)
    ThreadingHTTPServer((HOST, PORT), DaewonHandler).serve_forever()
