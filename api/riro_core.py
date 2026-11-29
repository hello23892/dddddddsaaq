"""
Shared Riroschool core logic for Vercel Python Serverless Functions.
Zero external dependencies (Python 3 standard library only).
Supports ALL grades (1학년, 2학년, 3학년) on Daewon Int'l Middle School
while strictly filtering out Outdated notices/assignments.
"""

import html
import http.cookiejar
import json
import re
import ssl
import urllib.parse
import urllib.request
from datetime import datetime

DEFAULT_RIRO_URL = "https://daewonms.riroschool.kr"
USER_AGENT = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15"

# Comprehensive Daewon MS boards across ALL grades (1, 2, 3)
DAEWON_BOARDS = [
    {"name": "가정통신문·알림", "path": "/board_msg.php?db=1901", "kind": "notice"},
    {"name": "개인별공지", "path": "/tables.php?db=1841", "kind": "notice"},
    {"name": "학교 게시판", "path": "/board.php?db=1003", "kind": "notice"},
    {"name": "학습자료실", "path": "/board.php?db=1004&cate=0", "kind": "notice"},
    {"name": "학습자료실 설문", "path": "/board_msg.php?db=1902", "kind": "todo"},
    {"name": "활동보고서 (과제)", "path": "/portfolio.php?db=1551&t_doc=0&cate=0", "kind": "assignment"},
    {"name": "포트폴리오", "path": "/portfolio.php?db=1502&t_doc=0&cate=0", "kind": "assignment"},
    {"name": "교내 경시대회", "path": "/portfolio.php?db=1552&t_doc=0&cate=0", "kind": "assignment"},
    {"name": "전공선택(2학년)", "path": "/lecture.php?db=1709&cate=7&action=list", "kind": "todo"},
    {"name": "전공선택(3학년)", "path": "/lecture.php?db=1709&cate=5&action=list", "kind": "todo"},
    {"name": "자유학기제(1학년)", "path": "/lecture.php?db=1705&cate=10&action=list", "kind": "todo"},
    {"name": "스포츠클럽(전체)", "path": "/lecture.php?db=1704", "kind": "todo"},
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


def is_fresh(date_str: str, max_age_days: int, title: str) -> bool:
    """Exclude outdated notices & old 1st-semester posts during 2nd semester."""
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
        raise ValueError("2단계 인증(OTP)이 설정된 계정입니다. 리로스쿨 웹에서 직접 로그인해 주세요.")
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


def sync_all_boards(base: str, opener, max_age_days: int = 30):
    seen_titles = set()
    fstats = {"excludedOutdated": 0}
    notices, assignments, todos, bstats = [], [], [], []

    for b in DAEWON_BOARDS:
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


def send_json(handler, status: int, obj: dict):
    body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Access-Control-Allow-Origin", "*")
    handler.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    handler.send_header("Access-Control-Allow-Headers", "Content-Type")
    handler.end_headers()
    handler.wfile.write(body)


def read_json(handler) -> dict:
    length = int(handler.headers.get("Content-Length", "0") or "0")
    if length <= 0 or length > 256_000:
        return {}
    try:
        return json.loads(handler.rfile.read(length).decode("utf-8", errors="replace"))
    except json.JSONDecodeError:
        return {}
